"""Roll calls the chambers' own files cannot give (the House before 2003, the Senate before 1989), from Voteview's
per-Congress CSV files, which name every voter by ICPSR id back to the 1st Congress. Data: https://voteview.com/data
· columns: https://voteview.com/articles/data_help_rollcalls and https://voteview.com/articles/data_help_votes.
Voteview states no licence and asks to be cited as CITATION says."""
import csv
import time
from collections import Counter, defaultdict

from psycopg.types.json import Jsonb

from ..db import add_source, person_for, upsert
from ..fetch import fetch

SOURCE = "voteview"
VOTEVIEW = "https://voteview.com"
CITATION = ("Lewis, Jeffrey B., Keith Poole, Howard Rosenthal, Adam Boche, Aaron Rudkin, and Luke Sonnet (2026). "
            "Voteview: Congressional Roll-Call Votes Database. https://voteview.com/")
CHAMBERS = {"house": ("H", "House", "us-house"), "senate": ("S", "Senate", "us-senate")}
# Voteview's cast codes, in its own words. A paired or announced member (2 to 5) declared a side but did not vote, and the
# chambers' own tallies count them as not voting. 0, not a member when the vote was taken, gives no position.
CAST = {"1": "Yea", "2": "Paired Yea", "3": "Announced Yea", "4": "Announced Nay", "5": "Paired Nay", "6": "Nay",
        "7": "Present", "8": "Present", "9": "Not Voting"}
TOTAL = {"Yea": "yea", "Nay": "nay", "Present": "present", "Not Voting": "not_voting", "Paired Yea": "not_voting",
         "Announced Yea": "not_voting", "Announced Nay": "not_voting", "Paired Nay": "not_voting"}


def _read(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def _people(con, members, voters):
    """Returns {ICPSR id: our person id, or None when neither id finds anyone} for every ICPSR id in `voters`. Raises
    ValueError naming each voter whose ICPSR id and Voteview's Bioguide id for them lead to two different people."""
    bioguide = {m["icpsr"]: m["bioguide_id"] or None for m in members}
    found, problems = {}, []
    for icpsr in sorted(voters, key=int):
        ours = person_for(con, "icpsr", icpsr)
        theirs = person_for(con, "bioguide", bioguide.get(icpsr)) if bioguide.get(icpsr) else None
        if ours and theirs and ours != theirs:
            problems.append(f"icpsr {icpsr} is {ours}, but Voteview's Bioguide id for it, {bioguide[icpsr]}, is {theirs}")
        found[icpsr] = ours or theirs
    if problems:
        raise ValueError("; ".join(problems))
    return found


def _whole(text):
    """Returns the whole number `text` holds, whether written "3" or "3.0". Raises ValueError for anything else."""
    number = float(text)
    if not number.is_integer():
        raise ValueError(f"{text!r} is not a whole number")
    return int(number)


def _event(row, congress, letter, body, url):
    """Returns the vote_event row for one roll call in Voteview's roll-call file, without its totals."""
    official = row["session"] and row["clerk_rollnumber"]  # from 1989 Voteview has the chamber's own number and session
    session, roll = (_whole(row["session"]), _whole(row["clerk_rollnumber"])) if official else (None, None)
    return {
        "id": f"us-{congress}-{session}-{letter}-{roll}" if official
              else f"us-{congress}-{letter}-v{row['rollnumber']}",
        "body_id": body, "congress": congress, "session": session,
        "roll_number": roll, "date": row["date"],
        "question": row["vote_question"] or None,
        "motion": row["vote_desc"] or row["dtl_desc"] or None,
        "threshold": row["majority_requirement"] or None, "result": row["vote_result"] or None,
        "url": url, "source_id": SOURCE}


def load(con, archive_dir, congress, chamber, base_url=VOTEVIEW, until=None, clock=time.monotonic):
    """Fetch one Congress's members, roll calls and votes for one chamber, and store every roll call not yet stored.

    chamber: "house" or "senate".
    until: a time on `clock` after which no further roll call is stored; the ones stored so far are kept. None: no limit.
    Returns {"roll calls": Voteview roll calls stored for that Congress and chamber}.
    A voter who matches no person is kept in vote_listed_voter as Voteview lists them. Where Voteview's own yea and nay
    counts differ from the rows, they are kept in stated_totals.
    Raises ValueError, before writing, naming any voter whose two ids lead to different people; and naming a roll call that
    gives a person twice or a cast code Voteview does not document. The President's position, which the vote files also
    give, is not a member's vote and is left out.
    """
    add_source(con, SOURCE, "Voteview: Congressional Roll-Call Votes Database", f"{VOTEVIEW}/data", f"no licence stated; cite as: {CITATION}")
    letter, name, body = CHAMBERS[chamber]
    url = lambda kind: f"{base_url}/static/data/out/{kind}/{letter}{congress:03d}_{kind}.csv"
    # Every download first: fetch commits, and nothing should be written before the identity check.
    members, rollcalls, votes = [_read(fetch(con, SOURCE, url(kind), archive_dir).path) for kind in ("members", "rollcalls", "votes")]
    # The vote files also give the President's position on some roll calls, under an id the members file lists as President's.
    presidents = {m["icpsr"] for m in members if m["chamber"] == "President"}
    cast = defaultdict(list)
    for v in votes:
        if v["cast_code"] != "0" and v["icpsr"] not in presidents:
            cast[v["rollnumber"]].append((v["icpsr"], v["cast_code"]))
    chamber_members = {m["icpsr"]: m for m in members if m["chamber"] == name}
    people = _people(con, chamber_members.values(), {icpsr for rows in cast.values() for icpsr, _ in rows})
    stored = lambda: {r[0] for r in con.execute(
        "SELECT id FROM vote_event WHERE source_id = %s AND congress = %s AND body_id = %s", (SOURCE, congress, body))}

    held = stored()
    for row in rollcalls:
        event = _event(row, congress, letter.lower(), body, url("rollcalls"))
        if event["id"] in held:
            continue
        if until is not None and clock() >= until:
            break
        options, listed = [], []
        for icpsr, code in cast[row["rollnumber"]]:
            if code not in CAST:
                raise ValueError(f"{event['id']}: cast code {code!r} for icpsr {icpsr} is not one Voteview documents")
            if people[icpsr]:
                options.append((people[icpsr], CAST[code]))
            else:
                member = chamber_members.get(icpsr, {})
                listed.append({"scheme": "icpsr", "value": icpsr, "name": member.get("bioname") or None, "party": None,
                               "state": member.get("state_abbrev") or None, "option": CAST[code]})
        if len({pid for pid, _ in options}) != len(options):  # a member who changed party has a second ICPSR id; one vote each
            raise ValueError(f"{event['id']}: a person is named twice")
        counted = Counter(TOTAL[option] for option in [o for _, o in options] + [v["option"] for v in listed])
        event.update({column: counted[column] for column in ("yea", "nay", "present", "not_voting")})
        stated = {"yea": int(row["yea_count"]), "nay": int(row["nay_count"])}
        event["stated_totals"] = Jsonb(stated) if (counted["yea"], counted["nay"]) != (stated["yea"], stated["nay"]) else None
        upsert(con, "vote_event", event, ("id",))
        for pid, option in options:
            upsert(con, "vote_position", {"vote_event_id": event["id"], "person_id": pid, "option": option}, ("vote_event_id", "person_id"))
        for voter in listed:
            upsert(con, "vote_listed_voter", {"vote_event_id": event["id"], **voter}, ("vote_event_id", "scheme", "value"))
        con.commit()
    return {"roll calls": len(stored())}
