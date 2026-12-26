"""State-based armed conflicts, the parties on each side, and this year's events, from UCDP's downloads page (CC BY 4.0).
Data: https://ucdp.uu.se/downloads/  ·  licence: https://creativecommons.org/licenses/by/4.0/  ·  codes: UCDP/PRIO Armed Conflict Dataset Codebook v26.1"""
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


def load(con, archive_dir, base_url=UCDP):
    """Fetch UCDP's downloads page and the conflict, dyadic and candidate events files it lists, and load the ones that changed.

    The yearly files load together, since the parties belong to the conflict-years; the candidate files load together, oldest
    release first. An event no listed file holds any longer stays as its last release gave it.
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
    if not all(is_loaded(con, got.id) for got in yearly):
        _conflicts(con, _zipped_csv(yearly[0].path), _zipped_csv(yearly[1].path))
        for got in yearly:
            mark_loaded(con, got.id)
    if not all(is_loaded(con, got.id) for _, got in candidate):
        _events(con, [(release, got.path) for release, got in candidate])
        for _, got in candidate:
            mark_loaded(con, got.id)
    count = lambda table: con.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
    return {"conflicts": count("armed_conflict"), "conflict_years": count("armed_conflict_year"),
            "parties": count("conflict_party"), "events": count("conflict_event")}
