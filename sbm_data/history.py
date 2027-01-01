"""Bills and roll calls for past Congresses, newest first, a slice of time at a time, through the collectors' own loaders.
Bills: GovInfo bill status, from the 108th Congress (2003). Roll calls: the Clerk of the House, with Bioguide ids from
2003, and the Senate, from the 101st Congress (1989), all public domain; then Voteview for the House before 2003 and the
Senate before 1989, back to the 1st Congress (no licence stated; cited as sbm_data/loaders/voteview.py says)."""
import json
import time
import urllib.error
import xml.etree.ElementTree as ET
from datetime import date, timedelta
from pathlib import Path

from .fetch import refusal
from .loaders import govinfo_bills, roll_calls, voteview

BILLS_FROM = 108  # GovInfo's bill status files start with the 108th Congress (2003)
HOUSE_FROM = 108  # the Clerk's vote files name voters by Bioguide id from 2003; before that by surname, party and state only
SENATE_FROM = 101  # the Senate's vote files, which name each senator by Senate id, start with the 101st Congress (1989)
OLDEST = 1  # Voteview covers both chambers back to the 1st Congress (1789)
QUIET_LIMIT = timedelta(days=1)  # how long a source may refuse or ignore every request before this job fails
# How long a House or Senate session is still asked again after it ends: the outgoing Congress sits until noon on Jan. 3,
# after that night's run first loads its last session, and a vote file can be published days after the vote.
RECHECK = timedelta(days=7)
SOURCES = {"bills": govinfo_bills.SOURCE, "house": roll_calls.HOUSE, "senate": roll_calls.SENATE,
           "voteview house": voteview.SOURCE, "voteview senate": voteview.SOURCE}
# A file the loaders cannot read fails only its own part: a voter or sponsor we hold no person for, totals that disagree
# with the rows (both ValueError), or XML that does not parse.
UNREADABLE = (ValueError, ET.ParseError)


def parts(newest, oldest):
    """Returns (name, Congress, session, kind) for each part from `newest` down to `oldest`, in the order they load: every
    part from GovInfo's and the chambers' own files, then Voteview's, each newest first.
    kind is "bills", "house", "senate", "voteview house" or "voteview senate"; session is None for bills and Voteview."""
    found = []
    for congress in range(newest, oldest - 1, -1):
        if congress >= BILLS_FROM:
            found.append((f"{congress} bills", congress, None, "bills"))
        for session in (1, 2):
            if congress >= HOUSE_FROM:
                found.append((f"{congress}-{session} House", congress, session, "house"))
            if congress >= SENATE_FROM:
                found.append((f"{congress}-{session} Senate", congress, session, "senate"))
    for congress in range(newest, oldest - 1, -1):
        if congress < HOUSE_FROM:
            found.append((f"{congress} House, Voteview", congress, None, "voteview house"))
        if congress < SENATE_FROM:
            found.append((f"{congress} Senate, Voteview", congress, None, "voteview senate"))
    return found


def _record(path):
    """Returns the record of parts done and failed, empty when there is none yet."""
    path = Path(path)
    return json.loads(path.read_text()) if path.exists() else {"done": [], "failed": {}}


def _save(path, record):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(record, indent=1))


def _not_there(error):
    """Returns whether an HTTP error says the file is not there, rather than that the server is busy or failing."""
    return 400 <= error.code < 500 and error.code != 429


def run(con, archive, newest, oldest, until, record_path, clock=time.monotonic, govinfo_url=govinfo_bills.GOVINFO,
        house_url=roll_calls.HOUSE_URL, senate_url=roll_calls.SENATE_URL, voteview_url=voteview.VOTEVIEW, delay=1.0, senate_delay=roll_calls.SENATE_DELAY,
        today=None):
    """Loads the parts of Congresses `newest` down to `oldest` until `clock()` reaches `until`.

    Returns {"stopped": "done" or "out of time", "loaded": parts finished in this run, "failed": every part failing now,
    "new": the parts in "failed" that were not already failing with the same error when the run began, leaving out parts
    whose source refused a request or did not answer it}.
    delay: seconds between requests to the Clerk; senate_delay: the same for the Senate.
    today: None is today. A done House or Senate part is not asked again once its session ended RECHECK before today.
    A part whose source refused a request or did not answer it fails with a fixed line, and the next run tries it again.
    Raises RuntimeError once a source has refused or not answered every request for longer than QUIET_LIMIT, and the
    error of a request the server could not serve.
    """
    record = _record(record_path)
    # A held roll call does not change, so a done House or Senate session that ended over RECHECK ago is not asked again, and a failure
    # a later re-check of it found is dropped. GovInfo and Voteview do revise a past Congress's files, so those are asked.
    sitting = roll_calls.sitting((today or date.today()) - RECHECK)
    finished = {name for name, congress, session, kind in parts(newest, oldest)
                if kind in ("house", "senate") and name in record["done"] and (congress, session) < sitting}
    if finished & record["failed"].keys():
        record["failed"] = {n: e for n, e in record["failed"].items() if n not in finished}
        _save(record_path, record)
    before = dict(record["failed"])
    loaded = []
    refused_now = set()  # parts a source refused or did not answer this run: never new, since only QUIET_LIMIT fails the job
    ended = lambda stopped: {"stopped": stopped, "loaded": loaded, "failed": record["failed"],
                             "new": {n: e for n, e in record["failed"].items() if before.get(n) != e and n not in refused_now}}
    for name, congress, session, kind in parts(newest, oldest):
        if name in finished:
            continue
        if clock() >= until:
            return ended("out of time")
        refused = {}
        try:
            if kind == "bills":
                govinfo_bills.load(con, archive, congress, base_url=govinfo_url)
            elif kind.startswith("voteview"):
                voteview.load(con, archive, congress, kind.split()[1], base_url=voteview_url, until=until, clock=clock)
            else:
                refused = roll_calls.load(con, archive, congress, session, house_url, senate_url, delay, chambers=(kind,), until=until,
                                          clock=clock, senate_delay=senate_delay, quiet_limit=QUIET_LIMIT)["refused"]
            con.commit()
        except urllib.error.URLError as error:
            con.rollback()
            if isinstance(error, urllib.error.HTTPError) and _not_there(error):
                record["failed"][name] = f"{error.code} {error.reason}: {error.url}"
            else:
                record["failed"][name] = refusal(con, SOURCES[kind], error, QUIET_LIMIT)
                refused_now.add(name)
            _save(record_path, record)
            continue
        except UNREADABLE as error:
            con.rollback()
            record["failed"][name] = str(error)
            _save(record_path, record)
            continue
        if refused:
            record["failed"][name] = refused[kind]
            refused_now.add(name)
            _save(record_path, record)
            continue
        if clock() >= until:
            return ended("out of time")
        record["failed"].pop(name, None)
        if name not in record["done"]:
            record["done"].append(name)
        _save(record_path, record)
        loaded.append(name)
    return ended("done")


def status(con, record_path, newest, oldest):
    """Returns, for Congresses `newest` down to `oldest`: (Congress, bills, House roll calls, Senate roll calls) for each,
    the parts done, the parts failing with their errors, and how many parts there are."""
    record = _record(record_path)
    names = [p[0] for p in parts(newest, oldest)]
    count = lambda sql, *args: con.execute(sql, args).fetchone()[0]
    votes = "SELECT count(*) FROM vote_event WHERE congress = %s AND body_id = %s"
    rows = [(c, count("SELECT count(*) FROM bill WHERE session = %s", str(c)), count(votes, c, "us-house"), count(votes, c, "us-senate"))
            for c in range(newest, oldest - 1, -1)]
    return {"congresses": rows, "done": [n for n in record["done"] if n in names],
            "failed": {n: e for n, e in record["failed"].items() if n in names}, "parts": len(names)}


def report(state):
    """Returns the status as lines of text: a table by Congress, the failures, and how many parts are done."""
    lines = ["Congress  Years      Bills  House  Senate"]
    for congress, bills, house, senate in state["congresses"]:
        start = 1789 + 2 * (congress - 1)
        lines.append(f"{congress:>8}  {start}–{start + 2}  {bills:>5,}  {house:>5,}  {senate:>6,}")
    if state["failed"]:
        lines.append("Failed:")
        lines += [f"  {name}: {error}" for name, error in state["failed"].items()]
    lines.append(f"{len(state['done'])} of {state['parts']} parts done, {len(state['failed'])} failed")
    return "\n".join(lines)
