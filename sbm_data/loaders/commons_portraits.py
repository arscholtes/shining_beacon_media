"""Portraits on Wikimedia Commons, found through Wikidata's image property (P18): for members of Congress by Bioguide id
(P1157), and for presidents and justices with no Bioguide id by the office they held (P39) and the day it began (P580).
Linked where Commons serves them. Wikidata's data is CC0; each file keeps its own licence, read with its author
from the Commons API (https://www.mediawiki.org/wiki/Extension:CommonsMetadata). Linking and credit terms:
https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia/technical"""
import json
import time
from html.parser import HTMLParser
from urllib.parse import quote, unquote, urlencode, urlsplit

from .. import db
from ..db import add_source, person_for, upsert
from ..fetch import fetch, mark_loaded

SOURCE = "wikimedia-commons"
WIKIDATA = "wikidata"
WIKIDATA_URL = "https://query.wikidata.org"
COMMONS_URL = "https://commons.wikimedia.org"
# Our (body, office) for each office whose holders are matched on Wikidata, and the Wikidata item for that office.
OFFICES = {("us-president", "President"): "Q11696", ("scotus", "Chief Justice"): "Q11147", ("scotus", "Associate Justice"): "Q11144"}
# Two kinds of row in one answer: (Bioguide id, image) pairs, and (office, item, start, image) for every holder of those
# offices, with or without an image, so a day that two items share is seen.
QUERY = ("SELECT ?b ?office ?item ?start ?img WHERE { { ?p wdt:P1157 ?b ; wdt:P18 ?img } UNION { VALUES ?office { "
         + " ".join(f"wd:{q}" for q in OFFICES.values())
         + " } ?item p:P39 ?held . ?held ps:P39 ?office ; pq:P580 ?start . OPTIONAL { ?item wdt:P18 ?img } } }")
FIELDS = "LicenseShortName|LicenseUrl|Artist|AttributionRequired"
WIDTH = 450
KEY = ("person_id", "source_id", "file")


class _Text(HTMLParser):
    """Collects the text of an HTML fragment."""

    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def _text(fragment):
    """Returns the plain text of an HTML fragment with its spaces collapsed, or None for an empty one."""
    if not fragment:
        return None
    parser = _Text()
    parser.feed(fragment)
    parser.close()
    return " ".join("".join(parser.parts).split()) or None


def _file(image):
    """Returns a Commons file name from Wikidata's link to it, .../Special:FilePath/<%-encoded name>."""
    return unquote(image.rsplit("/", 1)[1])


def _office_holders(con, rows):
    """Returns ({person id: Wikidata item} for the people with no Bioguide id whose terms in an office in OFFICES start on
    the day one item's does, and how many such people match no item). Raises ValueError naming anyone who matches two."""
    holders = {}
    for row in rows:
        key = (row["office"]["value"].rsplit("/", 1)[1], row["start"]["value"][:10])
        holders.setdefault(key, set()).add(row["item"]["value"].rsplit("/", 1)[1])
    terms = con.execute("""SELECT t.person_id, t.body_id, t.office, t.start_date FROM term t
                           WHERE t.body_id = ANY(%s) AND NOT EXISTS (SELECT 1 FROM person_identifier i
                                                                     WHERE i.person_id = t.person_id AND i.scheme = 'bioguide')""",
                        (sorted({body for body, _ in OFFICES}),)).fetchall()
    items = {}
    for person, body, office, start in terms:
        found = items.setdefault(person, set())
        if (body, office) in OFFICES:
            found |= holders.get((OFFICES[(body, office)], start), set())
    twice = sorted(person for person, found in items.items() if len(found) > 1)
    if twice:
        raise ValueError(f"terms that match more than one Wikidata item by office and start day: {', '.join(twice)}")
    matched = {person: found.pop() for person, found in items.items() if found}
    return matched, len(items) - len(matched)


def _images(con, archive_dir, wikidata_url):
    """Returns ({file name: {person ids}}, Bioguide ids we hold no person for, office holders matched to no item,
    the query's fetch id)."""
    url = f"{wikidata_url}/sparql?{urlencode({'format': 'json', 'query': QUERY})}"
    got = fetch(con, WIKIDATA, url, archive_dir)
    rows = json.loads(got.path.read_text())["results"]["bindings"]
    files, unmatched = {}, set()
    for row in rows:
        if "b" not in row:
            continue
        bioguide = row["b"]["value"]
        person = person_for(con, "bioguide", bioguide)
        if not person:
            unmatched.add(bioguide)
            continue
        files.setdefault(_file(row["img"]["value"]), set()).add(person)
    matched, office_unmatched = _office_holders(con, [row for row in rows if "office" in row])
    for row in rows:
        item = row.get("item", {}).get("value", "").rsplit("/", 1)[-1]
        if "img" in row and item in matched.values():
            files.setdefault(_file(row["img"]["value"]), set()).update(p for p, i in matched.items() if i == item)
    return files, unmatched, office_unmatched, got.id


def _pages(con, archive_dir, commons_url, names, batch, pause):
    """Returns ({file name: (imageinfo, fetch id)} for the files Commons still holds, [every fetch id]), asking `batch` at a time."""
    names = sorted(names)
    pages, fetched = {}, []
    for start in range(0, len(names), batch):
        if start:
            time.sleep(pause)
        asked = names[start:start + batch]
        params = {"action": "query", "format": "json", "formatversion": "2", "prop": "imageinfo", "iiprop": "url|extmetadata",
                  "iiextmetadatafilter": FIELDS, "titles": "|".join(f"File:{n}" for n in asked)}
        got = fetch(con, SOURCE, f"{commons_url}/w/api.php?{urlencode(params)}", archive_dir)
        fetched.append(got.id)
        answer = json.loads(got.path.read_text())["query"]
        renamed = {n["to"]: n["from"] for n in answer.get("normalized", [])}
        for page in answer["pages"]:
            name = renamed.get(page["title"], page["title"]).removeprefix("File:")
            if name in asked and "imageinfo" in page:
                pages[name] = (page["imageinfo"][0], got.id)
    return pages, fetched


def _portrait(con, person, name, info, fetch_id):
    """Write one person's portrait from one Commons file; returns its key."""
    meta = info["extmetadata"]
    value = lambda field: meta[field]["value"] if field in meta else None
    required = value("AttributionRequired")
    # A file's page is open to editing, so its licence link is kept only when it is a web address a page can link.
    link = value("LicenseUrl")
    link = link if link and urlsplit(link).scheme in ("http", "https") else None
    upsert(con, "portrait", {
        "person_id": person, "source_id": SOURCE, "file": name,
        "url": f"{COMMONS_URL}/w/index.php?title=Special:Redirect/file/{quote(name, safe='')}&width={WIDTH}",
        "page_url": info["descriptionurl"], "license": value("LicenseShortName"), "license_url": link,
        "author": _text(value("Artist")), "attribution_required": None if required is None else required == "true",
        "fetch_id": fetch_id,
    }, KEY)
    return (person, SOURCE, name)


def load(con, archive_dir, wikidata_url=WIKIDATA_URL, commons_url=COMMONS_URL, batch=20, pause=1.0):
    """Link each member's Wikidata image with the licence and author Commons gives it, and remove images no longer given.

    Returns {"images": portraits now held, "unmatched": Bioguide ids Wikidata gives an image for and we hold no person for,
    "office_unmatched": presidents and justices with no Bioguide id whose terms match no Wikidata item}. Unmatched ids
    are counted rather than raised: Wikidata covers everyone in the Biographical Directory, the Continental Congress
    included, and our roster starts in 1789. Raises ValueError naming anyone whose terms match two items.
    """
    add_source(con, WIKIDATA, "Wikidata: the image (P18) of each person with a Bioguide id (P1157), and of each holder of the presidency and the Supreme Court's seats",
               "https://www.wikidata.org/wiki/Property:P18", "CC0")
    add_source(con, SOURCE, "Wikimedia Commons: portrait files, with each file's licence and author", f"{COMMONS_URL}/",
               "each file's own, kept with its portrait")
    # Every download first: fetch commits, and the writes below are one transaction.
    files, unmatched, office_unmatched, query_id = _images(con, archive_dir, wikidata_url)
    pages, fetched = _pages(con, archive_dir, commons_url, files, batch, pause)
    read = [_portrait(con, person, name, info, fetch_id)
            for name, (info, fetch_id) in pages.items() for person in files[name]]
    db.remove(con, "portrait", KEY, db.unread(con, "portrait", KEY, read, "source_id = %s", (SOURCE,)))
    for fetch_id in (query_id, *fetched):
        mark_loaded(con, fetch_id)
    return {"images": len(read), "unmatched": len(unmatched), "office_unmatched": office_unmatched}
