"""The record's answers to a fixed set of questions, as cards: what becs, the co-host, may state as fact (scripts/cards.py).

A card is one fact: what it is, its value, the link to its source, and when the store last had an answer from that source.
An answer has the writers' fact sheet's shape, {"story", "facts", "people"}, so the writers' checker reads it as it reads a
sheet. A fact the record holds no link for is not a card: nothing can vouch for it. A bill with no page of its own (most
before the 118th Congress) links its dataset's address, as the fact sheet does for a vote with no file of its own."""
import datetime
import functools
import re

from .writers import _plain, fact_sheet, written_date

VOTES_SHOWN = 20  # a member's newest answers, unless asked for more or fewer
MATCHES_SHOWN = 10  # bills a search returns, unless asked for more or fewer
SEARCH_CHARACTERS = 100  # as the site's search: matching every bill title costs more the longer the text


def bill(con, bill_id):
    """Returns a bill's cards: its number, title, chamber, sponsor, where it stands, what it does, and each roll call on it.

    Raises LookupError for an id the record holds no bill for."""
    row = con.execute("""
        SELECT b.identifier, coalesce(b.title, b.short_title), bd.name, b.introduced, p.id, p.name, s.step_name, b.status_text,
               b.law_number, b.summary, coalesce(b.url, src.url), b.source_id,
               (SELECT count(*) FROM bill_cosponsor c WHERE c.bill_id = b.id AND c.withdrawn IS NULL)
        FROM bill b
        JOIN bill_status s ON s.bill_id = b.id
        LEFT JOIN source src ON src.id = b.source_id
        LEFT JOIN body bd ON bd.id = b.body_id
        LEFT JOIN person p ON p.id = b.sponsor_id
        WHERE b.id = %s""", (bill_id,)).fetchone()
    if row is None:
        raise LookupError(f"no bill {bill_id!r} in the record")
    (identifier, title, chamber, introduced, sponsor_id, sponsor, step, status, law_number, summary, page, source_id,
     cosponsors) = row
    latest = con.execute("""SELECT date, description FROM bill_action WHERE bill_id = %s
                            ORDER BY date DESC NULLS LAST, action_time DESC NULLS LAST, action_key LIMIT 1""", (bill_id,)).fetchone()
    stamp = _stamps(con)
    on_page = lambda key, label, value, ref=None: _card(key, label, value, page, stamp(source_id), ref)
    cards = [
        on_page("bill", "The bill", identifier),
        on_page("title", "The bill's title", title),
        on_page("chamber", "The chamber it began in", chamber),
        on_page("introduced", "The day it was introduced", _written(introduced)),
        on_page("sponsor", "Its sponsor", sponsor, ("member", sponsor_id)),
        on_page("step", "How far it has got", step),
        on_page("status", "Where it stands, in its record's words", status),
        on_page("law_number", "The public law it became", law_number),
        on_page("summary", "What it does, in the latest official summary on its record", _plain(summary) if summary else None),
        on_page("cosponsors", "Cosponsors who have not withdrawn", cosponsors),
        on_page("latest_action", "The latest step in its history, in its record's words", latest and latest[1]),
        on_page("latest_action_date", "The day of that step", latest and _written(latest[0])),
    ]
    for vote_id, question, result, date, link, vote_source in con.execute("""
            SELECT ve.id, ve.question, ve.result, ve.date, coalesce(ve.url, s.url), ve.source_id
            FROM vote_event ve LEFT JOIN source s ON s.id = ve.source_id
            WHERE ve.bill_id = %s ORDER BY ve.date, ve.time NULLS LAST, ve.id""", (bill_id,)):
        cards.append(_card(f"roll_call_{vote_id}", f"The result of roll call {vote_id} on the bill: {question}, {_written(date)}",
                           result, link, stamp(vote_source), ("roll_call", vote_id)))
    return _answer("bill", bill_id, cards)


def roll_call(con, vote_id):
    """Returns a roll call's cards: the writers' fact sheet for it, each fact with when its source last answered.

    Raises LookupError for an id the record holds no roll call for."""
    sheet = fact_sheet(con, vote_id)
    vote_source, bill_source, bill_page = con.execute("""
        SELECT ve.source_id, b.source_id, b.url FROM vote_event ve LEFT JOIN bill b ON b.id = ve.bill_id
        WHERE ve.id = %s""", (vote_id,)).fetchone()
    stamp = _stamps(con)
    # A fact linked to the bill's page comes from the bill's source; every other fact on the sheet links the vote.
    cards = [{**fact, "as_of": stamp(bill_source if fact["source"] == bill_page else vote_source)} for fact in sheet["facts"]]
    return _answer("roll_call", vote_id, cards, sheet["people"])


def member(con, person_id):
    """Returns a member's cards: their name, and the office, place, party and dates of the latest term they have taken up.

    A term they were elected to and have not begun comes from the election results file, which has no public link, so
    it gives no card. Raises LookupError for an id the record holds no person for."""
    row = con.execute("""
        SELECT p.name, t.office, j.name, t.party, t.start_date, t.end_date, s.url, t.source_id, t.body_id
        FROM person p
        LEFT JOIN LATERAL (SELECT * FROM term WHERE person_id = p.id AND status <> 'elect'
                           ORDER BY start_date DESC NULLS LAST, id DESC LIMIT 1) t ON true
        LEFT JOIN jurisdiction j ON j.id = t.jurisdiction_id
        LEFT JOIN source s ON s.id = t.source_id
        WHERE p.id = %s""", (person_id,)).fetchone()
    if row is None:
        raise LookupError(f"no member {person_id!r} in the record")
    name, office, place, party, start, end, link, source_id, body_id = row
    service = con.execute("SELECT serving_since, next_election FROM member_service WHERE person_id = %s AND body_id = %s",
                          (person_id, body_id)).fetchone() or (None, None)
    stamp = _stamps(con)
    in_term = lambda key, label, value: _card(key, label, value, link, stamp(source_id))
    return _answer("member", person_id, [
        in_term("name", "The member's name", name),
        in_term("office", "Their office, in the latest term they have taken up", office),
        in_term("place", "The place they represent, in that term", place),
        in_term("party", "Their party, in that term, as the legislator files spell it", party),
        in_term("term_start", "The day that term began", _written(start)),
        in_term("term_end", "The day that term ends or ended", _written(end)),
        in_term("serving_since", "The start of their unbroken service in this chamber", _written(service[0])),
        in_term("next_election", "The year of their next election", service[1]),
    ])


def votes(con, person_id, limit=VOTES_SHOWN, bill=None):
    """Returns a member's answers on roll calls, newest first: up to `limit`, and only on `bill` when one is given.

    Raises LookupError for an id the record holds no person for."""
    found = con.execute("SELECT name FROM person WHERE id = %s", (person_id,)).fetchone()
    if found is None:
        raise LookupError(f"no member {person_id!r} in the record")
    stamp = _stamps(con)
    rows = con.execute("""
        SELECT ve.id, vp.option, ve.question, ve.date, b.identifier, coalesce(ve.url, s.url), ve.source_id
        FROM vote_position vp
        JOIN vote_event ve ON ve.id = vp.vote_event_id
        LEFT JOIN bill b ON b.id = ve.bill_id
        LEFT JOIN source s ON s.id = ve.source_id
        WHERE vp.person_id = %(person)s AND (%(bill)s::text IS NULL OR ve.bill_id = %(bill)s)
        ORDER BY ve.date DESC NULLS LAST, ve.time DESC NULLS LAST, ve.roll_number DESC NULLS LAST, ve.id
        LIMIT %(limit)s""", {"person": person_id, "bill": bill, "limit": limit}).fetchall()
    return _answer("votes", person_id, [
        _card(f"answer_{vote_id}", f"{found[0]}'s answer on roll call {vote_id}: {question}, {_written(date)}" + (f", on {on}" if on else ""),
              answer, link, stamp(source_id), ("roll_call", vote_id))
        for vote_id, answer, question, date, on, link, source_id in rows])


def topic(con, topic_id):
    """Returns a topic's cards: its one dated fact, with the link an editor gave for it, and each bill in it.

    Raises LookupError for an id no topic has."""
    found = con.execute("SELECT name, key_date, key_date_label, key_date_source FROM topic WHERE id = %s", (topic_id,)).fetchone()
    if found is None:
        raise LookupError(f"no topic {topic_id!r}")
    name, key_date, label, link = found
    stamp = _stamps(con)
    # The dated fact is an editor's, linked to its own page; the store logs no load of it, so it has no date.
    cards = [_card("key_date", label, _written(key_date), link, None)]
    cards += [_card(f"bill_{bill_id}", "A bill in the topic", f"{identifier}: {title}", page, stamp(source_id), ("bill", bill_id))
              for bill_id, identifier, title, page, source_id in con.execute("""
                  SELECT b.id, b.identifier, coalesce(b.title, b.short_title), coalesce(b.url, s.url), b.source_id
                  FROM topic_bill tb JOIN bill b ON b.id = tb.bill_id LEFT JOIN source s ON s.id = b.source_id
                  WHERE tb.topic_id = %s ORDER BY tb.added_at, b.id""", (topic_id,))]
    return _answer("topic", topic_id, cards, name=name)


def search(con, words, limit=MATCHES_SHOWN):
    """Returns the bills whose number or title matches the words, as the site's search finds them: a matching number first,
    then the newest Congress. No match returns no cards.

    Raises ValueError for words that are only spaces, which would match every bill."""
    text = words.strip()[:SEARCH_CHARACTERS].strip()
    if not text:
        raise ValueError("a search needs words")
    number = re.sub(r"[^a-z0-9]", "", text.lower())
    like = "%" + re.sub(r"([\\%_])", r"\\\1", text) + "%"
    stamp = _stamps(con)
    rows = con.execute("""
        SELECT b.id, b.identifier, coalesce(b.title, b.short_title), coalesce(b.url, s.url), b.source_id
        FROM bill b LEFT JOIN source s ON s.id = b.source_id
        WHERE regexp_replace(lower(b.identifier), '[^a-z0-9]', '', 'g') = %(number)s OR b.title ILIKE %(like)s OR b.short_title ILIKE %(like)s
        ORDER BY regexp_replace(lower(b.identifier), '[^a-z0-9]', '', 'g') = %(number)s DESC, b.session::int DESC, b.id
        LIMIT %(limit)s""", {"number": number, "like": like, "limit": limit}).fetchall()
    return _answer("search", words, [
        _card(f"match_{bill_id}", "A bill whose number or title matches the words", f"{identifier}: {title}", page, stamp(source_id),
              ("bill", bill_id))
        for bill_id, identifier, title, page, source_id in rows])


FORMS = {"bill": bill, "roll_call": roll_call, "member": member, "votes": votes, "topic": topic, "search": search}


def ask(con, form, key, **options):
    """Returns the record's answer to one question: a form in FORMS, the id it is about (for a search, the words), and that
    form's options (`limit`; for votes, `bill`)."""
    return FORMS[form](con, key, **options)


def _stamps(con):
    """Returns a function giving when the store last had an answer from a source, cached for one answer."""
    return functools.cache(lambda source_id: _answered(con, source_id))


def _answered(con, source_id):
    """Returns when the store last had an answer (200 or 304) from a source, as UTC text like '2026-12-10T22:52:59Z'; None
    for a source it logs no answer from, such as the roster files the build reads from disk."""
    stamp = con.execute("SELECT max(requested_at) FROM fetch_log WHERE source_id = %s AND status IN (200, 304)", (source_id,)).fetchone()[0]
    return stamp.astimezone(datetime.UTC).strftime("%Y-%m-%dT%H:%M:%SZ") if stamp else None


def _card(key, label, value, source, as_of, ref=None):
    """Returns one card; `ref` is (form, key): the question that says more about what the card names."""
    card = {"id": key, "label": label, "value": value, "source": source, "as_of": as_of}
    return card | {"ref": {"form": ref[0], "key": ref[1]}} if ref and ref[1] else card


def _answer(kind, key, cards, people=(), **story):
    """Returns an answer: what it is about, the cards that hold a value and a link, and the members' answers on a roll call."""
    return {"story": {"kind": kind, "id": key, **story}, "facts": [card for card in cards if card["value"] is not None and card["source"]],
            "people": list(people)}


def _written(iso):
    """Returns a stored date as prose writes it; a date the source gives only in part (a year) as it is; None as None."""
    return written_date(iso) if iso and len(iso) == 10 else iso
