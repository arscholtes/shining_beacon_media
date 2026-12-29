"""What Shining Beacon's own people write: proposals awaiting review, approved stated positions, corrections, and notes
on odd parts of the record for a person to close. Nothing a tool or an agent proposes is published until a named reviewer
approves it."""
import re
from datetime import date, datetime, time

from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb

from .db import add_source
from .fetch import fetch
from .writers import check, fact_sheet

SOURCE = "editorial-sources"
POSITIONS = ("yea", "nay", "leaning_yea", "leaning_nay", "undecided")
SCOPES = ("passage", "cloture", "amendment", "nomination")
SAVED_COPY = "(SELECT max(f.id) FROM public_record.fetch_log f WHERE f.url = ve.url AND f.status = 200)"  # our copy of a vote's file
# Each rule finds one kind of oddity the loaders keep as published, and selects (key, source_url, source_fetch_id, proposed)
# for one note. The key never changes for the same oddity, so finding it again notes nothing new.
ODDITIES = {
    "totals_differ": f"""SELECT 'totals_differ:' || ve.id, ve.url, {SAVED_COPY},
        jsonb_build_object('what', 'The file''s own totals differ from its member rows. Both are kept: the rows in the totals columns, the file''s in stated_totals.',
                           'vote_event_id', ve.id, 'stated_totals', ve.stated_totals)
        FROM public_record.vote_event ve WHERE ve.stated_totals IS NOT NULL AND ve.source_id <> 'voteview'""",
    # One Voteview file holds a whole Congress and chamber, so its differing counts are one note.
    "voteview_counts_differ": """SELECT 'voteview_counts_differ:' || ve.congress || ':' || ve.body_id, min(ve.url), NULL::bigint,
        jsonb_build_object('what', 'Voteview''s own yea and nay counts differ from its member rows on these roll calls. Both are kept.',
                           'congress', ve.congress, 'body_id', ve.body_id, 'vote_event_ids', jsonb_agg(ve.id ORDER BY ve.id))
        FROM public_record.vote_event ve WHERE ve.stated_totals IS NOT NULL AND ve.source_id = 'voteview'
        GROUP BY ve.congress, ve.body_id""",
    "listed_voter": """SELECT 'listed_voter:' || lv.scheme || ':' || lv.value, NULL, NULL::bigint,
        jsonb_build_object('what', 'A source lists a voter we hold no person for. They are kept as listed.',
                           'scheme', lv.scheme, 'value', lv.value, 'name', min(lv.name), 'state', min(lv.state),
                           'vote_event_ids', jsonb_agg(lv.vote_event_id ORDER BY lv.vote_event_id))
        FROM public_record.vote_listed_voter lv GROUP BY lv.scheme, lv.value""",
    "source_note": f"""SELECT 'source_note:' || ve.id, ve.url, {SAVED_COPY},
        jsonb_build_object('what', 'The source says this about its own data. The vote is kept with the note.',
                           'vote_event_id', ve.id, 'note', ve.source_note)
        FROM public_record.vote_event ve WHERE ve.source_note IS NOT NULL""",
    "portrait_no_license": """SELECT 'portrait_no_license:' || pt.person_id || ':' || pt.file, pt.page_url, pt.fetch_id,
        jsonb_build_object('what', 'The source gives no licence for this portrait, so no page shows it. It is kept as published.',
                           'person_id', pt.person_id, 'source_id', pt.source_id, 'file', pt.file)
        FROM public_record.portrait pt WHERE pt.license IS NULL""",
    "floor_log_time": """SELECT 'floor_log_time:' || a.body_id || ':' || a.source_action_id, a.url,
        (SELECT max(f.id) FROM public_record.fetch_log f WHERE f.source_id = a.source_id AND f.status = 200),
        jsonb_build_object('what', 'The floor log gives this line a time we cannot read exactly. It is kept as written, with no time, and does not count toward whether the chamber is sitting.',
                           'body_id', a.body_id, 'source_action_id', a.source_action_id, 'line', a.description)
        FROM public_record.floor_action a WHERE a.source_id = 'senate-floor-log' AND a.acted_at IS NULL""",
}


def propose_position(con, archive_dir, proposed, source_url, created_by):
    """Put a stated position in the review queue and save a copy of the page it cites.

    proposed: person_id, bill_id, position, stated_at (ISO date), quote, scope, source_kind.
    Returns the review item's id. Raises ValueError when the proposal is incomplete.
    """
    if not source_url:
        raise ValueError("a stated position needs a source link")
    if proposed["position"] not in POSITIONS or proposed["scope"] not in SCOPES:
        raise ValueError(f"position must be one of {POSITIONS} and scope one of {SCOPES}")
    date.fromisoformat(proposed["stated_at"])
    for table, key in (("person", "person_id"), ("bill", "bill_id")):
        if not con.execute(f"SELECT 1 FROM {table} WHERE id = %s", (proposed[key],)).fetchone():
            raise ValueError(f"no {table} with id {proposed[key]}")
    add_source(con, SOURCE, "Saved copies of pages our stated positions cite", None, "kept as a record; not republished")
    copy = fetch(con, SOURCE, source_url, archive_dir)
    item = con.execute("""INSERT INTO review_item (kind, source_url, source_fetch_id, proposed, created_by)
                          VALUES ('stated_position', %s, %s, %s, %s) RETURNING id""",
                       (source_url, copy.id, Jsonb(proposed), created_by)).fetchone()[0]
    con.commit()
    return item


def _decide(con, item_id, status, reviewer, note=None, kind=None):
    if not reviewer:
        raise ValueError("a decision needs a named reviewer")
    row = con.execute("SELECT status, source_url, source_fetch_id, proposed, kind FROM review_item WHERE id = %s FOR UPDATE", (item_id,)).fetchone()
    if kind and row[4] != kind:
        raise ValueError(f"review item {item_id} is a {row[4]}, not a {kind}")
    if row[0] != "pending":
        raise ValueError(f"review item {item_id} is already {row[0]}")
    con.execute("UPDATE review_item SET status = %s, decided_by = %s, decided_at = now(), decision_note = %s WHERE id = %s",
                (status, reviewer, note, item_id))
    return row[:4]


def approve(con, item_id, reviewer):
    """Approve a queued stated position. Returns the id of the stated_position it becomes."""
    _, source_url, source_fetch_id, p = _decide(con, item_id, "approved", reviewer, kind="stated_position")
    position = con.execute(
        """INSERT INTO stated_position (person_id, bill_id, position, stated_at, quote, scope, source_kind,
                                        source_url, source_fetch_id, review_item_id)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
        (p["person_id"], p["bill_id"], p["position"], p["stated_at"], p.get("quote"), p["scope"], p.get("source_kind"),
         source_url, source_fetch_id, item_id)).fetchone()[0]
    con.commit()
    return position


def reject(con, item_id, reviewer, note):
    """Reject a queued proposal, with the reason."""
    _decide(con, item_id, "rejected", reviewer, note)
    con.commit()


def note_oddities(con):
    """Put every oddity the store now shows, and the queue does not yet hold, in the review queue. Returns {kind: new notes}."""
    found = {}
    for kind, select in ODDITIES.items():
        new = con.execute(f"""INSERT INTO editorial.review_item (key, source_url, source_fetch_id, proposed, kind, created_by)
                              SELECT k, u, f, p, 'source_oddity', 'collector' FROM ({select}) AS found (k, u, f, p)
                              ON CONFLICT (key) DO NOTHING""").rowcount
        if new:
            found[kind] = new
    return found


def waiting(con, days=7):
    """Returns [(kind, notes, oldest day as YYYY-MM-DD)] for the notes on odd parts of the record pending longer than `days`,
    by kind."""
    return con.execute("""SELECT split_part(key, ':', 1), count(*), min(created_at)::date::text FROM editorial.review_item
                          WHERE kind = 'source_oddity' AND status = 'pending' AND created_at < now() - make_interval(days => %s)
                          GROUP BY 1 ORDER BY 1""", (days,)).fetchall()


def resolve(con, item_id, reviewer, note):
    """Close a source oddity, saying what was done (kept as published, reported to the source, fixed by the source)."""
    if not note:
        raise ValueError("closing an oddity needs a note of what was done")
    _decide(con, item_id, "approved", reviewer, note, kind="source_oddity")
    con.commit()


def correct(con, entity_type, entity_id, was, now_is, created_by):
    """Record a public correction: what we had wrong and what is right."""
    con.execute("INSERT INTO correction (entity_type, entity_id, was, now_is, created_by) VALUES (%s, %s, %s, %s, %s)",
                (entity_type, entity_id, was, now_is, created_by))
    con.commit()


YOUTUBE_WATCH = "https://www.youtube.com/watch?v="  # an episode's address on YouTube, from its video id


def _unpublished(con, media_id):
    """Raise unless media_id is an episode that is still a draft."""
    row = con.execute("SELECT published FROM media_item WHERE id = %s AND kind = 'episode'", (media_id,)).fetchone()
    if row is None:
        raise ValueError(f"no episode {media_id}")
    if row[0] is not None:
        raise ValueError(f"episode {media_id} was published on {row[0]}; record a correction instead")


def draft_episode(con, media_id, show_id, edition, bill_id, title, question, dek=None, hook=None, stake=None, ticker=None):
    """Create an episode, or redraft one not yet published. edition is house or senate for Yea or Nay, and None for every other
    show. Returns its id."""
    if con.execute("SELECT 1 FROM media_item WHERE id = %s", (media_id,)).fetchone():
        _unpublished(con, media_id)
    show = con.execute("SELECT name FROM show WHERE id = %s", (show_id,)).fetchone()
    if show is None:
        raise ValueError(f"no show {show_id}")
    if show_id == "yea-or-nay" and edition is None:
        raise ValueError("a Yea or Nay episode needs its edition: house or senate")
    if show_id != "yea-or-nay" and edition is not None:
        raise ValueError(f"only Yea or Nay has editions; leave it out for {show[0]}")
    con.execute("""INSERT INTO media_item (id, kind, show, branch, title, dek) VALUES (%s, 'episode', %s, 'legislative', %s, %s)
                   ON CONFLICT (id) DO UPDATE SET show = EXCLUDED.show, title = EXCLUDED.title, dek = EXCLUDED.dek""",
                (media_id, show[0], title, dek))
    con.execute("""INSERT INTO episode (media_id, show_id, edition, bill_id, question, hook, stake, ticker)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (media_id) DO UPDATE SET show_id = EXCLUDED.show_id, edition = EXCLUDED.edition,
                     bill_id = EXCLUDED.bill_id, question = EXCLUDED.question, hook = EXCLUDED.hook, stake = EXCLUDED.stake,
                     ticker = EXCLUDED.ticker""",
                (media_id, show_id, edition, bill_id, question, hook, stake, ticker))
    con.commit()
    return media_id


def add_episode_source(con, media_id, segment, publisher, title, url, dated=None):
    """Add a document an unpublished episode shows, in one of its show's segments. Returns its position."""
    _unpublished(con, media_id)
    known = con.execute("""SELECT 1 FROM episode e JOIN show_segment s ON s.show_id = e.show_id
                           WHERE e.media_id = %s AND s.name = %s""", (media_id, segment)).fetchone()
    if not known:
        raise ValueError(f"{segment!r} is not a segment of episode {media_id}'s show")
    position = con.execute("""INSERT INTO episode_source (media_id, position, segment, publisher, title, url, dated)
                              SELECT %s, coalesce(max(position), 0) + 1, %s, %s, %s, %s, %s FROM episode_source WHERE media_id = %s
                              RETURNING position""",
                           (media_id, segment, publisher, title, url, dated, media_id)).fetchone()[0]
    con.commit()
    return position


def episode_sources(con, media_id):
    """Returns the episode's sources as dicts, in rundown order, then in the order they were added."""
    cur = con.execute("""SELECT es.segment, es.publisher, es.title, es.url, es.dated
                         FROM episode_source es JOIN episode e ON e.media_id = es.media_id
                         JOIN show_segment s ON s.show_id = e.show_id AND s.name = es.segment
                         WHERE es.media_id = %s ORDER BY s.position, es.position""", (media_id,))
    names = [column.name for column in cur.description]
    return [dict(zip(names, row)) for row in cur]


def publish_episode(con, media_id, editor, published, youtube_id):
    """Publish a drafted episode under a named editor, with its air date and its video on YouTube."""
    if not editor:
        raise ValueError("publishing an episode needs a named editor")
    _unpublished(con, media_id)
    if not youtube_id:
        raise ValueError("publishing an episode needs its YouTube video id")
    if not con.execute("SELECT 1 FROM episode_source WHERE media_id = %s", (media_id,)).fetchone():
        raise ValueError(f"episode {media_id} lists no source; the source is on screen, and listed under the video")
    date.fromisoformat(published)  # an air date that is not a real date stops here
    con.execute("UPDATE media_item SET published = %s, youtube_id = %s, url = %s WHERE id = %s",
                (published, youtube_id, YOUTUBE_WATCH + youtube_id, media_id))
    con.execute("UPDATE episode SET published_by = %s WHERE media_id = %s", (editor, media_id))
    con.commit()


MAX_FACTS = 3  # key facts per segment: the Desk scene has room for three


def add_episode_fact(con, media_id, segment, text, source_position):
    """Add a key fact to an unpublished episode's segment, naming the episode source it comes from. Returns its position."""
    _unpublished(con, media_id)
    if not con.execute("""SELECT 1 FROM episode e JOIN show_segment s ON s.show_id = e.show_id
                          WHERE e.media_id = %s AND s.name = %s""", (media_id, segment)).fetchone():
        raise ValueError(f"{segment!r} is not a segment of episode {media_id}'s show")
    if not con.execute("SELECT 1 FROM episode_source WHERE media_id = %s AND position = %s", (media_id, source_position)).fetchone():
        raise ValueError(f"episode {media_id} has no source {source_position}; add the document first")
    held = con.execute("SELECT count(*) FROM episode_fact WHERE media_id = %s AND segment = %s", (media_id, segment)).fetchone()[0]
    if held >= MAX_FACTS:
        raise ValueError(f"{segment!r} already has three key facts, as many as the Desk scene shows")
    position = con.execute("""INSERT INTO episode_fact (media_id, position, segment, text, source_position)
                              SELECT %s, coalesce(max(position), 0) + 1, %s, %s, %s FROM episode_fact WHERE media_id = %s
                              RETURNING position""", (media_id, segment, text, source_position, media_id)).fetchone()[0]
    con.commit()
    return position


def episode_facts(con, media_id):
    """Returns the episode's key facts as dicts, each with its source, in rundown order, then in the order they were added."""
    cur = con.execute("""SELECT f.segment, f.text, es.publisher, es.title, es.url
                         FROM episode_fact f JOIN episode e ON e.media_id = f.media_id
                         JOIN show_segment s ON s.show_id = e.show_id AND s.name = f.segment
                         JOIN episode_source es ON es.media_id = f.media_id AND es.position = f.source_position
                         WHERE f.media_id = %s ORDER BY s.position, f.position""", (media_id,))
    names = [column.name for column in cur.description]
    return [dict(zip(names, row)) for row in cur]


def _open_topic(con, topic_id, editor, doing):
    """Raise unless a named editor is acting on a topic that exists and is open."""
    if not editor:
        raise ValueError(f"{doing} needs a named editor")
    row = con.execute("SELECT closed_at FROM topic WHERE id = %s", (topic_id,)).fetchone()
    if row is None:
        raise ValueError(f"no topic {topic_id}")
    if row[0] is not None:
        raise ValueError(f"topic {topic_id} was closed on {row[0]:%Y-%m-%d}")


def open_topic(con, topic_id, name, editor, kicker=None, line=None):
    """Open a topic under a named editor: its name, and the kicker and line shown with it. Returns its id."""
    if not editor:
        raise ValueError("opening a topic needs a named editor")
    if con.execute("SELECT 1 FROM topic WHERE id = %s", (topic_id,)).fetchone():
        raise ValueError(f"topic {topic_id} already exists")
    con.execute("INSERT INTO topic (id, name, kicker, line, opened_by) VALUES (%s, %s, %s, %s, %s)", (topic_id, name, kicker, line, editor))
    con.commit()
    return topic_id


def add_topic_bill(con, topic_id, bill_id, editor):
    """Say that a bill the record holds belongs to an open topic. Adding it again changes nothing."""
    _open_topic(con, topic_id, editor, "adding a bill to a topic")
    if not con.execute("SELECT 1 FROM bill WHERE id = %s", (bill_id,)).fetchone():
        raise ValueError(f"no bill {bill_id} in the record")
    con.execute("INSERT INTO topic_bill (topic_id, bill_id, added_by) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING", (topic_id, bill_id, editor))
    con.commit()


def set_topic_date(con, topic_id, key_date, label, source, editor):
    """Give an open topic its one dated fact: the date, what it is, and the link it comes from."""
    _open_topic(con, topic_id, editor, "setting a topic's date")
    key_date = datetime.fromisoformat(key_date).date().isoformat()  # a date that is not a real date stops here
    if not label:
        raise ValueError("a topic's date needs a label saying what it is")
    if not source.startswith(("https://", "http://")):
        raise ValueError("a topic's date needs the link it comes from")
    con.execute("UPDATE topic SET key_date = %s, key_date_label = %s, key_date_source = %s WHERE id = %s", (key_date, label, source, topic_id))
    con.commit()


def close_topic(con, topic_id, editor):
    """Close an open topic. Its page stays; it gains no bills and has no tab."""
    _open_topic(con, topic_id, editor, "closing a topic")
    con.execute("UPDATE topic SET closed_at = now() WHERE id = %s", (topic_id,))
    con.commit()


WATCH_WORD = re.compile(r"[^\W\d_]+(?:[ -][^\W\d_]+)*")


def watch_topic(con, topic_id, words, editor):
    """Set the words an open topic watches government notices for, in place of any it had."""
    _open_topic(con, topic_id, editor, "setting a topic's words")
    if not words or not all(WATCH_WORD.fullmatch(word) for word in words):
        raise ValueError(f"a topic watches for plain words, made of letters, spaces and hyphens: {words}")
    con.execute("UPDATE topic SET watch_words = %s WHERE id = %s", (list(words), topic_id))
    con.commit()


WAR_POWERS_STEPS = ("hostilities", "report")  # the two moments the War Powers Resolution counts from
FACT_FIELDS = {"day", "time", "says", "by", "source", "war_powers"}


def _fact_row(fact):
    """Returns one listed fact as (day, clock, says, said_by, source_url, war_powers_step). Raises ValueError when it breaks a rule."""
    if "unknown" in fact:
        if set(fact) != {"unknown"} or not fact["unknown"].strip():
            raise ValueError(f"what is not known is one sentence and nothing else: {fact}")
        return None, None, fact["unknown"].strip(), None, None, None
    if set(fact) - FACT_FIELDS:
        raise ValueError(f"unknown fields {sorted(set(fact) - FACT_FIELDS)} in {fact}")
    for field, needs in (("says", "what happened"), ("by", "who says so")):
        if not (fact.get(field) or "").strip():
            raise ValueError(f"a fact needs {needs}: {fact}")
    if not (fact.get("source") or "").startswith(("https://", "http://")):
        raise ValueError(f"a fact needs the link it comes from: {fact}")
    day = date.fromisoformat(fact["day"]).isoformat()
    clock = time.fromisoformat(fact["time"]).strftime("%H:%M") if fact.get("time") else None
    step = fact.get("war_powers")
    if step is not None and (step not in WAR_POWERS_STEPS or clock is None):
        raise ValueError(f"a War Powers step is one of {WAR_POWERS_STEPS} and needs its time: {fact}")
    return day, clock, fact["says"].strip(), fact["by"].strip(), fact["source"], step


def add_topic_facts(con, topic_id, facts, editor):
    """Add a list of facts to an open topic under a named editor, all of them or none. Returns the ids of those that were new."""
    _open_topic(con, topic_id, editor, "adding facts to a topic")
    rows = [_fact_row(fact) for fact in facts]
    added = []
    for row in rows:
        if con.execute("""SELECT 1 FROM topic_fact WHERE topic_id = %s AND withdrawn_at IS NULL AND day IS NOT DISTINCT FROM %s
                          AND clock IS NOT DISTINCT FROM %s AND says = %s""", (topic_id, *row[:3])).fetchone():
            continue
        try:
            added.append(con.execute("""INSERT INTO topic_fact (topic_id, day, clock, says, said_by, source_url, war_powers_step, added_by)
                                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""", (topic_id, *row, editor)).fetchone()[0])
        except UniqueViolation:
            con.rollback()
            raise ValueError(f"topic {topic_id} already has a standing {row[5]!r} fact; withdraw it first")
    con.commit()
    return added


def withdraw_topic_fact(con, fact_id, now_is, editor):
    """Take a fact that was wrong off its topic, and put it in the corrections log with what is right."""
    if not editor:
        raise ValueError("withdrawing a fact needs a named editor")
    if not now_is:
        raise ValueError("withdrawing a fact needs what is right")
    row = con.execute("UPDATE topic_fact SET withdrawn_by = %s, withdrawn_at = now() WHERE id = %s AND withdrawn_at IS NULL RETURNING topic_id, says",
                      (editor, fact_id)).fetchone()
    if row is None:
        raise ValueError(f"no standing fact {fact_id}")
    correct(con, "topic", row[0], row[1], now_is, editor)


def topic_facts(con, topic_id):
    """Returns a topic's standing facts as (id, day, clock, says, said_by, added_by), in the order they happened."""
    return con.execute("""SELECT id, day, clock, says, said_by, added_by FROM topic_fact WHERE topic_id = %s AND withdrawn_at IS NULL
                          ORDER BY day NULLS LAST, clock NULLS LAST, id""", (topic_id,)).fetchall()


def topic_bills(con, topic_id):
    """Returns a topic's bills as (identifier, title, status_text, added_by), in the order they were added."""
    return con.execute("""SELECT b.identifier, b.title, b.status_text, tb.added_by FROM topic_bill tb JOIN bill b ON b.id = tb.bill_id
                          WHERE tb.topic_id = %s ORDER BY tb.added_at, b.id""", (topic_id,)).fetchall()


TEXT_PARTS = ("headline", "summary", "body")  # the parts of an article a reader reads, and the checker checks


class Refused(ValueError):
    """A draft its checker does not pass, an article's or a lesson's. `problems` holds each reason as a sentence."""

    def __init__(self, problems):
        super().__init__("the checker refuses this text: " + " ".join(problems))
        self.problems = problems


def _checked(con, vote_id, text, sources):
    """Returns the record's fact sheet for the roll call, having checked this text and source list against it. Raises
    Refused when the checker does not pass them. The sheet is always built here: one a caller brought could vouch for anything."""
    sheet = fact_sheet(con, vote_id)
    problems = check({**text, "sources": sources}, sheet)
    if problems:
        raise Refused(problems)
    return sheet


def _draft_article(con, media_id):
    """Returns (writer's draft, roll call id) for an article that is still a draft; raises for any other id."""
    row = con.execute("""SELECT m.published, a.draft, a.vote_event_id FROM media_item m JOIN article a ON a.media_id = m.id
                         WHERE m.id = %s""", (media_id,)).fetchone()
    if row is None:
        raise ValueError(f"no article {media_id}")
    if row[0] is not None:
        raise ValueError(f"article {media_id} was published on {row[0]}; record a correction instead")
    return row[1], row[2]


def _named_members(con, vote_id, text):
    """Returns the ids of the roll call's members whose name the text gives in full, or as first and last name."""
    members = con.execute("""SELECT p.id, p.name FROM vote_position vp JOIN person p ON p.id = vp.person_id
                             WHERE vp.vote_event_id = %s""", (vote_id,)).fetchall()
    return [person_id for person_id, name in members
            if name in text or f"{name.split()[0]} {name.split()[-1]}" in text]


def _link_article(con, media_id, vote_id, text):
    """Say what an article is about: its roll call, that roll call's bill, and each member it names."""
    bill_id = con.execute("SELECT bill_id FROM vote_event WHERE id = %s", (vote_id,)).fetchone()[0]
    about = [("vote_event", vote_id)] + ([("bill", bill_id)] if bill_id else []) + [("person", person_id) for person_id in _named_members(con, vote_id, text)]
    con.execute("DELETE FROM media_link WHERE media_id = %s", (media_id,))
    for entity_type, entity_id in about:
        con.execute("INSERT INTO media_link (media_id, entity_type, entity_id) VALUES (%s, %s, %s)", (media_id, entity_type, entity_id))


def _write_text(con, media_id, text, sheet):
    """Set an article's headline, summary and body, the fact sheet they passed against, and what the article is about."""
    con.execute("UPDATE media_item SET title = %s, dek = %s WHERE id = %s", (text["headline"], text["summary"], media_id))
    con.execute("UPDATE article SET body = %s, sheet = %s WHERE media_id = %s", (text["body"], Jsonb(sheet), media_id))
    _link_article(con, media_id, sheet["story"]["id"], "\n".join(text.values()))


def store_article(con, draft, vote_id):
    """Store a writer's draft about one roll call, or replace one not yet published. Returns its id,
    `<roll call>-<writer>`. Raises Refused when the checker does not pass the draft against the record's fact sheet,
    and LookupError for a roll call the record does not hold."""
    if not draft.get("writer"):
        raise ValueError("a draft names its writer")
    media_id = f"{vote_id}-{draft['writer']}"
    if con.execute("SELECT 1 FROM media_item WHERE id = %s", (media_id,)).fetchone():
        _draft_article(con, media_id)
    text = {part: draft[part] for part in TEXT_PARTS}
    sheet = _checked(con, vote_id, text, draft.get("sources"))
    con.execute("INSERT INTO media_item (id, kind, branch) VALUES (%s, 'article', 'legislative') ON CONFLICT (id) DO NOTHING", (media_id,))
    con.execute("""INSERT INTO article (media_id, writer, vote_event_id, body, draft, sheet) VALUES (%s, %s, %s, %s, %s, %s)
                   ON CONFLICT (media_id) DO UPDATE SET draft = EXCLUDED.draft, edited_by = NULL""",
                (media_id, draft["writer"], vote_id, draft["body"], Jsonb(draft), Jsonb(sheet)))
    _write_text(con, media_id, text, sheet)
    con.commit()
    return media_id


def edit_article(con, media_id, editor, headline, summary, body):
    """Change a draft article's text under a named editor. The editor is named on it only while the text differs from
    the writer's draft. Raises Refused when the checker does not pass the new text."""
    if not editor:
        raise ValueError("editing an article needs a named editor")
    draft, vote_id = _draft_article(con, media_id)
    text = {"headline": headline, "summary": summary, "body": body}
    _write_text(con, media_id, text, _checked(con, vote_id, text, draft["sources"]))
    differs = any(text[part] != draft[part] for part in TEXT_PARTS)
    con.execute("UPDATE article SET edited_by = %s WHERE media_id = %s", (editor if differs else None, media_id))
    con.commit()


def publish_article(con, media_id, editor, published):
    """Publish a draft article under a named editor, on a date. Its text is checked once more, against the record as
    it stands, and the article keeps that fact sheet."""
    if not editor:
        raise ValueError("publishing an article needs a named editor")
    draft, vote_id = _draft_article(con, media_id)
    headline, summary, body = con.execute("""SELECT m.title, m.dek, a.body FROM media_item m JOIN article a ON a.media_id = m.id
                                             WHERE m.id = %s""", (media_id,)).fetchone()
    sheet = _checked(con, vote_id, {"headline": headline, "summary": summary, "body": body}, draft["sources"])
    con.execute("UPDATE media_item SET published = %s WHERE id = %s", (datetime.fromisoformat(published).date().isoformat(), media_id))
    con.execute("UPDATE article SET published_by = %s, sheet = %s WHERE media_id = %s", (editor, Jsonb(sheet), media_id))
    con.commit()


def articles(con):
    """Returns every article as (id, writer, headline, published date or None, published_by, edited_by), drafts first."""
    return con.execute("""SELECT m.id, a.writer, m.title, m.published, a.published_by, a.edited_by
                          FROM article a JOIN media_item m ON m.id = a.media_id
                          ORDER BY m.published DESC NULLS FIRST, m.id""").fetchall()
