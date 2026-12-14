"""The article job: for each new passage vote on a bill, a writer drafts an article from the record's fact sheet, the
checker reads it, and a draft it passes is posted under the name the job is given (`scripts/articles.py write`)."""
import json
import os
import re
import urllib.request
from pathlib import Path

from psycopg.types.json import Jsonb

from . import editorial
from .writers import check, fact_sheet

AGENTS = Path(__file__).resolve().parent.parent / ".claude" / "agents"
FROM_DAY = "2026-12-12"  # the first day of roll calls the job writes about; earlier ones were written by hand
MOST = 5  # roll calls one run drafts at most, so a backlog is spread over runs and so is its cost
LEFT_OUT = {"douglass"}  # his beat sets a member's answer beside their earlier words, which a fact sheet does not hold
NOT_JSON = "The writer's answer is not one JSON object."
API = "https://api.anthropic.com"  # ANTHROPIC_BASE_URL replaces it, as it does for Anthropic's own clients
API_VERSION = "2026-10-21"
MODEL = "claude-opus-5-5"
EFFORT = "high"
MAX_TOKENS = 16000  # room for thinking and a draft; a non-streamed reply this size finishes well inside TIMEOUT
TIMEOUT = 600  # seconds
FALLBACK = "server-side-fallback-2026-07-01"  # a request the model's safety check declines is run again on the model Anthropic names for it


def ask_claude(key, system, prompt):
    """Asks the Messages API once, as the writer `system` describes. Returns the reply's text and its stop reason with the
    token usage the API reported. The key is sent only in the request's header. Raises urllib.error.URLError when the
    API refuses the request or does not answer."""
    body = {"model": MODEL, "max_tokens": MAX_TOKENS, "system": system, "messages": [{"role": "user", "content": prompt}],
            "output_config": {"effort": EFFORT}, "fallbacks": "default"}
    request = urllib.request.Request(f"{os.environ.get('ANTHROPIC_BASE_URL', API)}/v1/messages", data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}",
                                              "anthropic-version": API_VERSION, "anthropic-beta": FALLBACK})
    with urllib.request.urlopen(request, timeout=TIMEOUT) as answer:
        reply = json.load(answer)
    text = "".join(block["text"] for block in reply["content"] if block["type"] == "text")
    return text, {"stop_reason": reply["stop_reason"], **reply["usage"]}


def writers():
    """Returns the keys of the writers the job may choose, in order."""
    keys = (path.stem.removeprefix("writer-") for path in AGENTS.glob("writer-*.md"))
    return sorted(key for key in keys if key not in LEFT_OUT)


def instructions(writer):
    """Returns a writer's agent file without its front matter: its voice, its beat and the rules every writer shares."""
    return (AGENTS / f"writer-{writer}.md").read_text().split("---", 2)[2].strip()


def next_writer(con):
    """Returns the writer with the fewest articles, the first by key among equals."""
    counts = dict(con.execute("SELECT writer, count(*) FROM article GROUP BY writer").fetchall())
    return min(writers(), key=lambda writer: (counts.get(writer, 0), writer))


def waiting(con, since, most):
    """Returns the roll calls the job owes an article: passage votes on a bill, voted on or after `since`, with no
    article and no earlier attempt, oldest first, at most `most` of them."""
    return [vote_id for (vote_id,) in con.execute("""
        SELECT ve.id FROM vote_event ve JOIN vote_event_kind k ON k.vote_event_id = ve.id
        WHERE k.kind = 'passage' AND ve.bill_id IS NOT NULL AND ve.date >= %s
          AND NOT EXISTS (SELECT 1 FROM article a WHERE a.vote_event_id = ve.id)
          AND NOT EXISTS (SELECT 1 FROM article_attempt t WHERE t.vote_event_id = ve.id)
        ORDER BY ve.date, ve.id LIMIT %s""", (since, most)).fetchall()]


def _first(sheet):
    """Returns the first request to a writer: the fact sheet itself, since the job has no file to hand it."""
    return f"The fact sheet is here, in place of a path to it:\n\n{json.dumps(sheet, ensure_ascii=False)}\n\nWrite your draft."


def _rewrite(sheet, earlier, problems):
    """Returns the request for a rewrite: the sheet, the earlier answer, and the checker's problems as the editor's notes."""
    notes = "\n".join(f"- {problem}" for problem in problems)
    return (f"{_first(sheet).removesuffix('Write your draft.')}Your earlier draft:\n\n{earlier}\n\n"
            f"The editor's notes:\n\n{notes}\n\nRewrite the draft to answer the notes.")


def _read(text):
    """Returns the draft an answer holds, or None when it holds no single JSON object."""
    found = re.search(r"\{.*\}", text, re.S)
    try:
        draft = json.loads(found.group()) if found else None
    except json.JSONDecodeError:
        return None
    return draft if isinstance(draft, dict) else None


def _drafted(ask, writer, prompt, sheet, told):
    """Asks the writer once. Returns (its answer, the draft under the writer's own key or None, the checker's problems)."""
    text, usage = ask(instructions(writer), prompt)
    told.append(usage)
    draft = _read(text)
    if draft is None:
        return text, None, [NOT_JSON]
    draft["writer"] = writer
    return text, draft, check(draft, sheet)


def write(con, ask, publisher, today, since=FROM_DAY, most=MOST):
    """Drafts, checks and posts an article for each roll call the job owes one, on the day `today`. A draft the checker
    refuses goes back to its writer once with the problems; refused again, it is recorded and never asked for again.
    `ask(system, prompt)` returns the model's answer and its token usage. Returns (roll call, writer, 'posted' or
    'refused') for each roll call drafted."""
    if not publisher:
        raise ValueError("the article job needs the name articles are published under")
    done = []
    for vote_id in waiting(con, since, most):
        sheet = fact_sheet(con, vote_id)
        writer, told = next_writer(con), []
        text, draft, problems = _drafted(ask, writer, _first(sheet), sheet, told)
        if problems:
            text, draft, problems = _drafted(ask, writer, _rewrite(sheet, text, problems), sheet, told)
        if not problems:
            editorial.post_article(con, draft, vote_id, publisher, today)
        con.execute("""INSERT INTO article_attempt (vote_event_id, writer, result, problems, draft, tokens)
                       VALUES (%s, %s, %s, %s, %s, %s)""",
                    (vote_id, writer, "refused" if problems else "posted", Jsonb(problems), Jsonb(draft) if draft else None, Jsonb(told)))
        con.commit()
        done.append((vote_id, writer, "refused" if problems else "posted"))
    return done
