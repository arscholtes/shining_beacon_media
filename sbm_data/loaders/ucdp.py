"""State-based armed conflicts, the parties on each side, and this year's events, from UCDP's downloads page (CC BY 4.0), with each state's flag from flag-icons (MIT).
Data: https://ucdp.uu.se/downloads/  ·  licence: https://creativecommons.org/licenses/by/4.0/  ·  codes: UCDP/PRIO Armed Conflict Dataset Codebook v26.1  ·  flags: https://github.com/lipis/flag-icons"""
import csv
import html
import re
import zipfile

from .. import db
from ..db import add_source, insert_missing, upsert
from ..fetch import fetch, is_loaded, mark_loaded

SOURCE = "ucdp"
UCDP = "https://ucdp.uu.se"
PAGE = "/downloads/"
# The same page by its file name (same ETag), since the archive keeps a URL ending in / as a file where the zips need a folder.
PAGE_FILE = "/downloads/index.html"
NAME = "Uppsala Conflict Data Program (UCDP)"
LICENCE = "CC BY 4.0"
DATASETS = (("armedconflict", r"ucdpprio/ucdp-prio-acd-\d+-csv\.zip"),
            ("dyadic", r"dyadic/ucdp-dyadic-\d+-csv\.zip"),
            ("candidate", r"candidateged/GEDEvent_v[\d_]+\.csv"))
CONFLICT = ("location", "incompatibility", "territory_name", "start_date", "start_prec", "gwno_loc", "region")  # the same in every year of a conflict
YEAR = ("intensity_level", "cumulative_intensity", "type_of_conflict", "start_date2", "start_prec2", "ep_end", "ep_end_date", "ep_end_prec", "version")
SIDES = (("A", "side_a", "side_a_id", "primary"), ("B", "side_b", "side_b_id", "primary"),
         ("A", "side_a_2nd", "gwno_a_2nd", "secondary"), ("B", "side_b_2nd", "gwno_b_2nd", "secondary"))
# Several states in one cell are split before each "Government of"; an armed group's own name may hold a comma, and the
# dyadic file names one armed group per row, so a group's name is never split.
GOVERNMENTS = re.compile(r", (?=Government of )")
EVENT_TEXT = ("code_status", "type_of_violence", "conflict_name", "dyad_name", "side_a", "side_b", "date_prec", "country",
              "country_id", "region", "adm_1", "adm_2", "where_description", "where_prec", "source_article")
EVENT_IDS = {"conflict_id": "conflict_new_id", "dyad_id": "dyad_new_id", "side_a_id": "side_a_new_id", "side_b_id": "side_b_new_id"}
EVENT_COUNTS = ("deaths_a", "deaths_b", "deaths_civilians", "deaths_unknown", "best", "low", "high", "number_of_sources")
MIDNIGHT = " 00:00:00.000"  # UCDP writes every event date at midnight, so only the day is kept
FLAG_SOURCE = ("flag-icons", "flag-icons 7.10.0", "https://github.com/lipis/flag-icons", "MIT", "Copyright (c) 2013 Panayiotis Lipiridis")
# The flag file the website serves (/flags/<flag>.svg) for each state code in UCDP's dyadic file 26.1, which numbers states by the
# Gleditsch–Ward list. Flag files are named as flag-icons 7.10.0's country.json names them (ISO 3166-1 alpha-2): matched to UCDP's
# name for the state, by hand where the two names differ. None is a state that no longer exists. A state UCDP numbers across a
# change of name, as "Russia (Soviet Union)", has today's flag.
FLAGS = {
    2: "us",  # United States of America
    20: "ca",  # Canada
    31: "bs",  # Bahamas
    40: "cu",  # Cuba
    41: "ht",  # Haiti
    42: "do",  # Dominican Republic
    51: "jm",  # Jamaica
    52: "tt",  # Trinidad and Tobago
    55: "gd",  # Grenada
    70: "mx",  # Mexico
    80: "bz",  # Belize
    90: "gt",  # Guatemala
    91: "hn",  # Honduras
    92: "sv",  # El Salvador
    93: "ni",  # Nicaragua
    94: "cr",  # Costa Rica
    95: "pa",  # Panama
    100: "co",  # Colombia
    101: "ve",  # Venezuela
    115: "sr",  # Suriname
    130: "ec",  # Ecuador
    135: "pe",  # Peru
    140: "br",  # Brazil
    145: "bo",  # Bolivia
    150: "py",  # Paraguay
    155: "cl",  # Chile
    160: "ar",  # Argentina
    165: "uy",  # Uruguay
    200: "gb",  # United Kingdom
    205: "ie",  # Ireland
    210: "nl",  # Netherlands
    211: "be",  # Belgium
    212: "lu",  # Luxembourg
    220: "fr",  # France
    225: "ch",  # Switzerland
    230: "es",  # Spain
    235: "pt",  # Portugal
    260: "de",  # Germany
    290: "pl",  # Poland
    305: "at",  # Austria
    310: "hu",  # Hungary
    315: None,  # Czechoslovakia
    316: "cz",  # Czech Republic
    317: "sk",  # Slovakia
    325: "it",  # Italy
    339: "al",  # Albania
    341: "me",  # Montenegro
    343: "mk",  # North Macedonia
    344: "hr",  # Croatia
    345: "rs",  # Serbia (Yugoslavia)
    346: "ba",  # Bosnia-Herzegovina
    349: "si",  # Slovenia
    350: "gr",  # Greece
    352: "cy",  # Cyprus
    355: "bg",  # Bulgaria
    359: "md",  # Moldova
    360: "ro",  # Romania
    365: "ru",  # Russia (Soviet Union)
    366: "ee",  # Estonia
    367: "lv",  # Latvia
    368: "lt",  # Lithuania
    369: "ua",  # Ukraine
    371: "am",  # Armenia
    372: "ge",  # Georgia
    373: "az",  # Azerbaijan
    375: "fi",  # Finland
    380: "se",  # Sweden
    385: "no",  # Norway
    390: "dk",  # Denmark
    395: "is",  # Iceland
    404: "gw",  # Guinea-Bissau
    420: "gm",  # Gambia
    432: "ml",  # Mali
    433: "sn",  # Senegal
    434: "bj",  # Benin
    435: "mr",  # Mauritania
    436: "ne",  # Niger
    437: "ci",  # Ivory Coast
    438: "gn",  # Guinea
    439: "bf",  # Burkina Faso
    450: "lr",  # Liberia
    451: "sl",  # Sierra Leone
    452: "gh",  # Ghana
    461: "tg",  # Togo
    471: "cm",  # Cameroon
    475: "ng",  # Nigeria
    481: "ga",  # Gabon
    482: "cf",  # Central African Republic
    483: "td",  # Chad
    484: "cg",  # Congo
    490: "cd",  # DR Congo (Zaire)
    500: "ug",  # Uganda
    501: "ke",  # Kenya
    510: "tz",  # Tanzania
    516: "bi",  # Burundi
    517: "rw",  # Rwanda
    520: "so",  # Somalia
    522: "dj",  # Djibouti
    530: "et",  # Ethiopia
    531: "er",  # Eritrea
    540: "ao",  # Angola
    541: "mz",  # Mozambique
    551: "zm",  # Zambia
    552: "zw",  # Zimbabwe (Rhodesia)
    553: "mw",  # Malawi
    560: "za",  # South Africa
    565: "na",  # Namibia
    570: "ls",  # Lesotho
    571: "bw",  # Botswana
    580: "mg",  # Madagascar
    581: "km",  # Comoros
    600: "ma",  # Morocco
    615: "dz",  # Algeria
    616: "tn",  # Tunisia
    620: "ly",  # Libya
    625: "sd",  # Sudan
    626: "ss",  # South Sudan
    630: "ir",  # Iran
    640: "tr",  # Turkey
    645: "iq",  # Iraq
    651: "eg",  # Egypt
    652: "sy",  # Syria
    660: "lb",  # Lebanon
    663: "jo",  # Jordan
    666: "il",  # Israel
    670: "sa",  # Saudi Arabia
    678: "ye",  # Yemen (North Yemen)
    680: None,  # South Yemen
    690: "kw",  # Kuwait
    692: "bh",  # Bahrain
    694: "qa",  # Qatar
    696: "ae",  # United Arab Emirates
    698: "om",  # Oman
    700: "af",  # Afghanistan
    701: "tm",  # Turkmenistan
    702: "tj",  # Tajikistan
    703: "kg",  # Kyrgyzstan
    704: "uz",  # Uzbekistan
    705: "kz",  # Kazakhstan
    710: "cn",  # China
    712: "mn",  # Mongolia
    713: "tw",  # Taiwan
    731: "kp",  # North Korea
    732: "kr",  # South Korea
    740: "jp",  # Japan
    750: "in",  # India
    751: None,  # Hyderabad
    760: "bt",  # Bhutan
    770: "pk",  # Pakistan
    771: "bd",  # Bangladesh
    775: "mm",  # Myanmar (Burma)
    780: "lk",  # Sri Lanka
    790: "np",  # Nepal
    800: "th",  # Thailand
    811: "kh",  # Cambodia (Kampuchea)
    812: "la",  # Laos
    816: "vn",  # Vietnam (North Vietnam)
    817: None,  # South Vietnam
    820: "my",  # Malaysia
    830: "sg",  # Singapore
    840: "ph",  # Philippines
    850: "id",  # Indonesia
    900: "au",  # Australia
    910: "pg",  # Papua New Guinea
    920: "nz",  # New Zealand
    972: "to",  # Tonga
}


def _text(fragment):
    """Returns an HTML fragment's text: tags out, entities read, runs of spaces made one."""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", fragment))).strip()


def _datasets(page, base_url):
    """Returns [(heading, citation lines, file URLs)] for the three datasets, in DATASETS order, from the downloads page.
    Raises ValueError naming a dataset the page does not hold, or one with no heading, no citation or no file."""
    entries = page.split('<div class="dataset-entry">')[1:]
    found = []
    for key, link in DATASETS:
        entry = next((e for e in entries if f'id="{key}"' in e), None)
        heading = entry and re.search(r"(?s)<h3>(.*?)</h3>", entry)
        box = entry and re.search(r'(?s)<div class="cite-box">(.*?)</div>', entry)
        lines = [_text(p).removeprefix("• ") for p in re.findall(r"(?s)<p>(.*?)</p>", box.group(1))] if box else []
        files = sorted(set(re.findall(rf'href="{re.escape(UCDP)}/downloads/({link})"', entry or "")))
        if not (heading and lines and files):
            raise ValueError(f"UCDP's downloads page has no {key} dataset with a heading, a citation and a file to download")
        found.append((_text(heading.group(1)), lines, [f"{base_url}/downloads/{f}" for f in files]))
    return found


def _release(url):
    """Returns (release name, order) for a candidate events file: v26_0_11, and a key that sorts files in the order UCDP released them.
    Raises ValueError for a file name this loader does not know."""
    found = re.search(r"GEDEvent_(v(\d+)_(0|01_\d+)_(\d+))\.csv$", url)
    if not found:
        raise ValueError(f"UCDP's candidate events file {url} is not named as this loader expects")
    name, year, span, month = found.groups()
    return name, (int(year), int(month), span != "0")


def _zipped_csv(path):
    """Returns the rows of the one CSV inside a UCDP zip. Raises ValueError when it holds no CSV or more than one."""
    with zipfile.ZipFile(path) as z:
        inside = [n for n in z.namelist() if n.endswith(".csv")]
        if len(inside) != 1:
            raise ValueError(f"{path.name} holds {len(inside)} CSV files, not one")
        return list(csv.DictReader(z.read(inside[0]).decode("utf-8").splitlines()))


def _names(row, names, counted_by):
    """Returns the party names in one cell of a dyadic row. Raises ValueError naming the dyad when the names and the ids or codes
    that count them differ in number."""
    count = len([c for c in row[counted_by].split(",") if c.strip()])
    cell = row[names].strip()
    found = [n.strip() for n in GOVERNMENTS.split(cell)] if count > 1 else ([cell] if cell else [])
    if len(found) != count:
        raise ValueError(f"UCDP's dyad {row['dyad_id']} in {row['year']} names {len(found)} parties in {names} but gives {count} in {counted_by}")
    return found


def _parties(rows):
    """Returns {(conflict id, year): {(side, name): role}} from the dyadic file's rows.
    Raises ValueError naming a party one conflict-year gives two roles on one side."""
    held = {}
    for row in rows:
        year = held.setdefault((row["conflict_id"], int(row["year"])), {})
        for side, names, counted_by, role in SIDES:
            for name in _names(row, names, counted_by):
                if year.get((side, name), role) != role:
                    raise ValueError(f"UCDP's dyadic file has {name} as both primary and secondary on side {side} of conflict {row['conflict_id']} in {row['year']}")
                year[(side, name)] = role
    return held


def _conflicts(con, conflict_rows, dyad_rows):
    """Makes armed_conflict, armed_conflict_year and conflict_party hold exactly what the two yearly files say.
    Raises ValueError naming a conflict whose years give two values for something a conflict has one of."""
    conflicts = {}
    for row in conflict_rows:
        values = {c: row[c] or None for c in CONFLICT}
        held = conflicts.setdefault(row["conflict_id"], values)
        for c in CONFLICT:
            if held[c] != values[c]:
                raise ValueError(f"UCDP's conflict file gives conflict {row['conflict_id']} two values of {c}: {held[c]!r} and {values[c]!r}")
    years = {(row["conflict_id"], int(row["year"])): row for row in conflict_rows}
    parties = _parties(dyad_rows)
    for cid, values in conflicts.items():
        upsert(con, "armed_conflict", {"id": cid, **values, "source_id": SOURCE}, ("id",))
    for (cid, year), row in years.items():
        upsert(con, "armed_conflict_year", {"conflict_id": cid, "year": year, **{c: row[c] or None for c in YEAR}, "source_id": SOURCE},
               ("conflict_id", "year"))
    wanted = set()
    for (cid, year), held in parties.items():
        for (side, name), role in held.items():
            upsert(con, "conflict_party", {"conflict_id": cid, "year": year, "side": side, "name": name, "role": role, "source_id": SOURCE},
                   ("conflict_id", "year", "side", "name"))
            wanted.add((cid, year, side, name))
    # What a newer release no longer lists goes, parties before the years and conflicts they belong to.
    db.remove(con, "conflict_party", ("conflict_id", "year", "side", "name"),
              [k for k in con.execute("SELECT conflict_id, year, side, name FROM conflict_party").fetchall() if k not in wanted])
    db.remove(con, "armed_conflict_year", ("conflict_id", "year"),
              [k for k in con.execute("SELECT conflict_id, year FROM armed_conflict_year").fetchall() if k not in years])
    db.remove(con, "armed_conflict", ("id",), [k for k in con.execute("SELECT id FROM armed_conflict").fetchall() if k[0] not in conflicts])


def _event(row, release):
    """Returns one conflict_event row from a candidate events row. Raises ValueError naming an event whose date carries a time."""
    for d in ("date_start", "date_end"):
        if not row[d].endswith(MIDNIGHT):
            raise ValueError(f"UCDP's candidate event {row['id']} has a time in {d}: {row[d]!r}")
    return {"id": row["id"], "release": release,
            **{c: row[c] or None for c in EVENT_TEXT},
            **{ours: row[theirs] or None for ours, theirs in EVENT_IDS.items()},
            "date_start": row["date_start"].removesuffix(MIDNIGHT), "date_end": row["date_end"].removesuffix(MIDNIGHT),
            "latitude": float(row["latitude"]) if row["latitude"] else None, "longitude": float(row["longitude"]) if row["longitude"] else None,
            **{c: int(row[c]) if row[c] else None for c in EVENT_COUNTS},
            "source_id": SOURCE}


def _events(con, files):
    """Stores every event in the candidate files, given oldest release first, as its newest release gives it."""
    newest = {}
    for release, path in files:
        with open(path, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                newest[row["id"]] = _event(row, release)
    for row in newest.values():
        upsert(con, "conflict_event", row, ("id",))


def _numbers(cell):
    """Returns the state codes in one cell of a dyadic row, in the order UCDP lists them."""
    return [int(c) for c in cell.split(",") if c.strip()]


def _codes(con, dyad_rows):
    """Returns {name: state code} from UCDP's own pairings: a primary government list, whose codes come in the order of its names;
    each stored event's country; then, until nothing changes, the one code a supporting list has left once every other state it
    names has a code. Raises ValueError naming a name given two codes, a government list whose names and codes differ in number,
    or a supporting list without the code of a state it names."""
    seen = {}

    def pair(name, code, where):
        held = seen.setdefault(name, (code, where))
        if held[0] != code:
            low, high = sorted((held[0], code))
            raise ValueError(f"UCDP gives {name} two state codes, {low} and {high}: in {held[1]} and in {where}")

    supporting = []
    for row in dyad_rows:
        where = f"dyad {row['dyad_id']} in {row['year']}"
        for side, names, counted_by, role in SIDES:
            found = _names(row, names, counted_by)
            if role == "secondary":
                supporting.append((where, side, found, set(_numbers(row[counted_by]))))
                continue
            codes = _numbers(row[f"gwno_{side.lower()}"])
            if codes and len(codes) != len(found):
                raise ValueError(f"UCDP's {where} names {len(found)} parties in {names} but gives {len(codes)} codes in gwno_{side.lower()}")
            for name, code in zip(found, codes):
                pair(name, code, where)
    for country, code in con.execute("SELECT DISTINCT country, country_id FROM conflict_event WHERE country_id IS NOT NULL ORDER BY country"):
        pair(f"Government of {country}", int(code), f"its events in {country}")
    codes = {name: code for name, (code, _) in seen.items()}
    settled = True
    while settled:
        settled = False
        for where, side, names, listed in supporting:
            left = [n for n in names if n not in codes]
            spare = listed - {codes[n] for n in names if n in codes}
            if len(left) == 1 and len(spare) == 1:
                codes[left[0]] = spare.pop()
                settled = True
    for where, side, names, listed in supporting:
        for name in names:
            if name in codes and codes[name] not in listed:
                raise ValueError(f"UCDP's {where} names {name} on side {side}, whose state code is {codes[name]}, "
                                 f"but lists the codes {', '.join(map(str, sorted(listed)))}")
    return codes


def _states(con, dyad_rows):
    """Gives every stored party its state code and flag, or neither when it is an armed group or a state UCDP's files do not yet settle.
    Raises ValueError naming a state code FLAGS does not hold."""
    codes = _codes(con, dyad_rows)
    for cid, year, side, name, role in con.execute("SELECT conflict_id, year, side, name, role FROM conflict_party").fetchall():
        code = codes.get(name)
        if code is not None and code not in FLAGS:
            raise ValueError(f"UCDP's state code {code}, for {name}, has no entry in this loader's flag table")
        upsert(con, "conflict_party", {"conflict_id": cid, "year": year, "side": side, "name": name, "role": role,
                                       "state_code": code, "flag": FLAGS.get(code), "source_id": SOURCE},
               ("conflict_id", "year", "side", "name"))


def load(con, archive_dir, base_url=UCDP):
    """Fetch UCDP's downloads page and the conflict, dyadic and candidate events files it lists, and load the ones that changed.

    The yearly files load together, since the parties belong to the conflict-years; the candidate files load together, oldest
    release first. An event no listed file holds any longer stays as its last release gave it.
    Every run then settles each party's state code and flag again.
    Returns {"conflicts", "conflict_years", "parties", "events"}: how many rows the store holds after the run.
    Raises ValueError naming what the page or a file says that this loader cannot store whole.
    """
    # The row has to exist before fetch logs a request against it; its citation comes from the page.
    insert_missing(con, "source", {"id": SOURCE, "name": NAME, "url": f"{UCDP}{PAGE}", "license": LICENCE}, ("id",))
    page = fetch(con, SOURCE, f"{base_url}{PAGE_FILE}", archive_dir)
    datasets = _datasets(page.path.read_text(encoding="utf-8"), base_url)
    citation = "\n\n".join("\n".join([heading, *lines]) for heading, lines, _ in datasets)
    # Every download first: fetch commits, and the loads below must each be one transaction.
    (conflict_zip,), (dyad_zip,), event_urls = (files for _, _, files in datasets)
    yearly = [fetch(con, SOURCE, url, archive_dir) for url in (conflict_zip, dyad_zip)]
    ordered = sorted(event_urls, key=lambda url: _release(url)[1])
    candidate = [(_release(url)[0], fetch(con, SOURCE, url, archive_dir)) for url in ordered]
    add_source(con, SOURCE, NAME, f"{UCDP}{PAGE}", LICENCE, citation)
    add_source(con, *FLAG_SOURCE)
    dyad_rows = _zipped_csv(yearly[1].path)
    if not all(is_loaded(con, got.id) for got in yearly):
        _conflicts(con, _zipped_csv(yearly[0].path), dyad_rows)
        for got in yearly:
            mark_loaded(con, got.id)
    if not all(is_loaded(con, got.id) for _, got in candidate):
        _events(con, [(release, got.path) for release, got in candidate])
        for _, got in candidate:
            mark_loaded(con, got.id)
    # The codes rest on this loader's flag table as well as on UCDP's files, so they are settled on every run; upsert
    # writes only what differs, so an unchanged run still writes nothing.
    _states(con, dyad_rows)
    count = lambda table: con.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
    return {"conflicts": count("armed_conflict"), "conflict_years": count("armed_conflict_year"),
            "parties": count("conflict_party"), "events": count("conflict_event")}
