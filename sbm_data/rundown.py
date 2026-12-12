"""The prep sheet for an episode about one bill: what the store holds for each segment of the show's rundown, each fact
with its source, and blanks naming the documents a person must find. It reads the same views the site does."""
import html
import re

CHAMBER = {"us-house": "House", "us-senate": "Senate"}
RECORD_PAGES = re.compile(r"\bCR [HS]\d+(?:-\d+)?")
STYLE = """
  :root { --ground:#f7f6f2; --card:#fff; --line:#dcd8cc; --ink:#1b1d24; --muted:#5d6272; --blue:#2447c9; --blank:#8a5a12; }
  @media (prefers-color-scheme: dark) { :root { --ground:#0d1119; --card:#151b27; --line:#2a3347; --ink:#e8ecf7; --muted:#9aa6c3;
          --blue:#9db2ff; --blank:#e9b65c; } }
  body { margin:0; background:var(--ground); color:var(--ink); font:16px/1.55 -apple-system, "Segoe UI", Inter, sans-serif; }
  main { max-width: 1000px; margin: 0 auto; padding: 40px 24px 140px; }
  h1 { font: 600 32px/1.15 Georgia, serif; margin: 0 0 8px; } h2 { font: 600 22px/1.25 Georgia, serif; margin: 0 0 6px; }
  main > section { margin-top: 40px; padding-top: 16px; border-top: 1px solid var(--line); }
  .meta { color: var(--muted); font-size: 14px; } p, li { max-width: 80ch; }
  table { border-collapse: collapse; width: 100%; font-size: 15px; margin: 8px 0; }
  th, td { text-align: left; vertical-align: top; padding: 5px 8px; border-bottom: 1px solid var(--line); }
  th { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
  .blank { border-left: 4px solid var(--blank); background: var(--card); padding: 10px 14px; border-radius: 8px; }
  a { color: var(--blue); }
"""


def _t(value):
    return html.escape(str(value)) if value is not None else ""


def _rows(con, query, args):
    """Returns the query's rows as dicts."""
    cur = con.execute(query, args)
    names = [column.name for column in cur.description]
    return [dict(zip(names, row)) for row in cur]


def _blank(text):
    return f'<p class="blank"><strong>Blank:</strong> {text}</p>'


def _answers(con, vote_id):
    """Returns each voter's answer on a roll call, in the source's words, with their party and state then."""
    return _rows(con, """
        SELECT p.name, t.party, coalesce(s.abbr, j.abbr) AS state, j.name AS place, vp.option
        FROM vote_position vp JOIN person p ON p.id = vp.person_id JOIN vote_event ve ON ve.id = vp.vote_event_id
        LEFT JOIN LATERAL (SELECT t.party, t.jurisdiction_id FROM term t WHERE t.person_id = vp.person_id AND t.body_id = ve.body_id
                           AND t.start_date <= ve.date ORDER BY t.start_date DESC LIMIT 1) t ON true
        LEFT JOIN jurisdiction j ON j.id = t.jurisdiction_id
        LEFT JOIN jurisdiction s ON s.id = CASE WHEN j.type = 'state' THEN j.id ELSE j.parent_id END
        WHERE vp.vote_event_id = %s
        UNION ALL
        SELECT name, party, state, NULL, option FROM vote_listed_voter WHERE vote_event_id = %s
        ORDER BY option, name""", (vote_id, vote_id))


def _answer_table(answers):
    rows = "".join(f"<tr><td>{_t(a['name'])}</td><td>{_t(a['party'])}</td><td>{_t(a['place'] or a['state'])}</td><td>{_t(a['option'])}</td></tr>"
                   for a in answers)
    return f"<table><thead><tr><th>Member</th><th>Party</th><th>Seat</th><th>Answer</th></tr></thead><tbody>{rows}</tbody></table>"


def _link(url, text=None):
    return f'<a href="{_t(url)}">{_t(text or url)}</a>'


def _vote_table(votes):
    """Returns each roll call with the source's own result, its totals, and a link to its file."""
    if not votes:
        return "<p>No roll call on this bill yet.</p>"
    rows = "".join(
        f"<tr><td>{_t(v['date'])}</td><td>{_t(v['question'])}</td><td>{_t(v['result'])}</td><td>{_t(v['yea'])}</td><td>{_t(v['nay'])}</td>"
        f"<td>{_t(v['present'])}</td><td>{_t(v['not_voting'])}</td>"
        f"<td>{_link(v['url']) if v['url'] else 'no file on record'}{'<br>Source totals: ' + _t(v['stated_totals']) if v['stated_totals'] else ''}</td></tr>"
        for v in votes)
    return ("<table><thead><tr><th>Date</th><th>Question</th><th>Result, in the source's words</th><th>Yea</th><th>Nay</th>"
            f"<th>Present</th><th>Not voting</th><th>Source</th></tr></thead><tbody>{rows}</tbody></table>")


def _question(bill, chamber, name):
    introduced_as = f"Introduced as: {_t(bill['introduced_as'])}. " if bill["introduced_as"] else ""
    return (f"<p><strong>A draft, for you to put in your words:</strong> Should the {chamber} pass {_t(bill['identifier'])}, the {_t(name)}?</p>"
            f"<p>{introduced_as}Sponsor: {_t(bill['sponsor']) or 'none on record'}. "
            f"Introduced {_t(bill['introduced']) or 'on a date not on record'}. Where it stands: {_t(bill['status'])}.</p>")


def _breakdown(bill, bill_id, actions):
    summary = (f"<p><strong>Official summary</strong> (from {_t(bill['summary_source']) or 'its source'}):</p><p>{_t(bill['summary'])}</p>"
               if bill["summary"] else "<p>The store holds no summary of this bill.</p>")
    links = (f"<p>The bill on its source: {_link(bill['url'])}</p>" if bill["url"] else "") + f"<p>Our page for it: {_link('/bills/' + bill_id)}</p>"
    timeline = ("<table><thead><tr><th>Date</th><th>Action</th><th>Source</th></tr></thead><tbody>"
                + "".join(f"<tr><td>{_t(a['date'])}</td><td>{_t(a['description'])}</td><td>{_t(a['source_system'])}</td></tr>" for a in actions)
                + "</tbody></table>") if actions else "<p>No actions on record.</p>"
    return summary + links + timeline + _blank("read the bill text section by section: what changes, who it touches, when it takes effect.")


def _ledger(bill):
    return _blank(f"the store holds no cost estimate. Needed: the Congressional Budget Office's cost estimate for {_t(bill['identifier'])} "
                  "(cbo.gov), or a note that none was published. Its figure, link and date go on screen.")


def _for_against(actions):
    pages = sorted({m for a in actions for m in RECORD_PAGES.findall(a["description"] or "")})
    found = (f"<p>The floor debate is printed in the Congressional Record at: {_t(', '.join(pages))}.</p>" if pages
             else "<p>No floor debate on record yet.</p>")
    return found + _blank("the strongest case each side makes, in its own words: quotes with their links, the same number for each side.")


def _where_they_stand(positions, flips, votes):
    said = ("<table><thead><tr><th>Member</th><th>Said</th><th>On</th><th>Quote</th><th>Source</th></tr></thead><tbody>"
            + "".join(f"<tr><td>{_t(s['name'])}</td><td>{_t(s['position'])}</td><td>{_t(s['stated_at'])}</td><td>{_t(s['quote'])}</td>"
                      f"<td>{_link(s['source_url'], 'source')}</td></tr>" for s in positions)
            + "</tbody></table>") if positions else "<p>No approved statement about this bill yet.</p>"
    flipped = "".join(f"<p>{_t(f['name'])} said {_t(f['said'])} and voted {_t(f['voted'])} on {_t(f['vote_event_id'])}.</p>" for f in flips)
    voted = "<p>How they voted: see Your Call, and every answer below.</p>" if votes else "<p>No roll call on this bill yet.</p>"
    return said + flipped + voted + _blank("propose each member's public statement with <code>positions.py propose</code>; it appears here once approved.")


def sheet(con, bill_id, show_id="yea-or-nay", state=None):
    """Returns the prep sheet's HTML for an episode of show_id about bill_id; state (e.g. "IN") sets out that delegation."""
    bills = _rows(con, """SELECT b.identifier, b.title, b.short_title, b.summary, b.introduced, b.url, b.body_id,
                                 CASE WHEN regexp_replace(lower(b.short_title), '[^a-z0-9]', '', 'g')
                                           <> regexp_replace(lower(b.title), '[^a-z0-9]', '', 'g') THEN b.short_title END AS introduced_as,
                                 bs.step_name AS status, p.name AS sponsor, src.name AS summary_source
                          FROM bill b LEFT JOIN bill_status bs ON bs.bill_id = b.id LEFT JOIN person p ON p.id = b.sponsor_id
                          LEFT JOIN source src ON src.id = b.source_id WHERE b.id = %s""", (bill_id,))
    if not bills:
        raise ValueError(f"no bill {bill_id} in the store")
    bill = bills[0]
    segments = _rows(con, "SELECT name, minutes, about FROM show_segment WHERE show_id = %s ORDER BY position", (show_id,))
    actions = _rows(con, "SELECT date, description, source_system FROM bill_action WHERE bill_id = %s ORDER BY date, action_time NULLS FIRST",
                    (bill_id,))
    votes = _rows(con, """SELECT id, body_id, date, question, result, yea, nay, present, not_voting, stated_totals, url
                          FROM vote_event WHERE bill_id = %s ORDER BY date, time NULLS FIRST, roll_number""", (bill_id,))
    positions = _rows(con, """SELECT p.name, sp.position, sp.stated_at, sp.quote, sp.source_url FROM stated_position sp
                              JOIN person p ON p.id = sp.person_id WHERE sp.bill_id = %s ORDER BY sp.stated_at""", (bill_id,))
    flips = _rows(con, """SELECT p.name, f.said, f.voted, f.vote_event_id FROM said_not_voted f JOIN person p ON p.id = f.person_id
                          WHERE f.bill_id = %s""", (bill_id,))
    scheduled = _rows(con, "SELECT week, category FROM schedule_item WHERE bill_id = %s AND removed_at IS NULL ORDER BY week DESC",
                      (bill_id,))
    chamber = CHAMBER.get(bill["body_id"], "chamber")
    name = bill["title"] or bill["short_title"]
    by_segment = {"The Question": _question(bill, chamber, name), "Bill Breakdown": _breakdown(bill, bill_id, actions),
                  "The Ledger": _ledger(bill), "For & Against": _for_against(actions),
                  "Where They Stand": _where_they_stand(positions, flips, votes),
                  "Your Call": "<p>In the pilot, Your Call shows the real roll call.</p>" + _vote_table(votes)}
    sections = "".join(f"<section><h2>{_t(s['name'])}</h2><p class=\"meta\">{_t(s['minutes'])} min · {_t(s['about'])}</p>"
                       f"{by_segment.get(s['name'], _blank('nothing in the store for this segment.'))}</section>" for s in segments)
    delegation = ""
    if state:
        state_name = con.execute("SELECT name FROM jurisdiction WHERE type = 'state' AND abbr = %s", (state,)).fetchone()
        per_vote = [(v, [a for a in _answers(con, v["id"]) if a["state"] == state]) for v in votes]
        body = "".join(f"<p>{_t(v['date'])} · {_t(v['question'])}</p>{_answer_table(members)}" for v, members in per_vote if members)
        delegation = (f"<section><h2>{_t(state_name[0] if state_name else state)}'s members</h2>"
                      f"{body or '<p>No member from this state voted on this bill yet.</p>'}</section>")
    everyone = "".join(f"<details><summary>Every answer on {_t(v['date'])} · {_t(v['question'])}</summary>{_answer_table(_answers(con, v['id']))}</details>"
                       for v in votes)
    on_schedule = "".join(f"<p class=\"meta\">On the floor schedule for the week of {_t(s['week'])}: {_t(s['category'])}</p>" for s in scheduled)
    return (f'<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f"<title>Rundown: {_t(bill['identifier'])}</title><style>{STYLE}</style></head><body><main>"
            f"<p class=\"meta\">Prep sheet · {_t(chamber)} edition · every fact below is from the store, with its source; blanks are yours to fill</p>"
            f"<h1>{_t(bill['identifier'])}: {_t(name)}</h1>{on_schedule}{sections}{delegation}"
            f"<section><h2>Every member's answer</h2>{everyone or '<p>No roll call on this bill yet.</p>'}</section></main></body></html>\n")
