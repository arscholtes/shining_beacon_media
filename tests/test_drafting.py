"""The article job: a writer drafts each new passage vote's article from the record's fact sheet, the checker reads it,
and a draft it passes is posted (sbm_data/drafting.py). A stand-in answers for the model; no test asks a real one."""
import json

import pytest

from test_roll_calls import load, people, site  # pytest fixtures, used by name
from test_writers import VOTE, draft, sheet  # a fixture and the sample draft

SINCE = "2025-01-01"  # before every sample roll call
PUBLISHER = "A. Made-up Publisher"
TOLD = {"input_tokens": 1200, "output_tokens": 600}
BAD = "The count was 219 to 1, and the bill failed."


class Writer:
    """Stands in for the model: answers each request with the next of its answers, and keeps what it was asked."""

    def __init__(self, *answers):
        self.answers = list(answers)
        self.asked = []

    def __call__(self, system, prompt):
        self.asked.append((system, prompt))
        return self.answers.pop(0), TOLD


def answer(**over):
    return json.dumps(draft(**over))


def run(con, ask, **over):
    from sbm_data import drafting

    return drafting.write(con, ask, PUBLISHER, "2026-12-14", **{"since": SINCE, **over})


def article(con, media_id):
    return con.execute("""SELECT m.published, a.published_by, a.edited_by, a.writer FROM media_item m JOIN article a ON a.media_id = m.id
                          WHERE m.id = %s""", (media_id,)).fetchone()


def attempt(con):
    return con.execute("SELECT writer, result, problems, tokens FROM article_attempt WHERE vote_event_id = %s", (VOTE,)).fetchone()


def test_a_new_passage_vote_is_drafted_from_its_fact_sheet_by_a_writer_and_posted(people, sheet):
    from conftest import ROOT

    ask = Writer(answer())
    assert run(people, ask) == [(VOTE, "addams", "posted")]

    assert article(people, f"{VOTE}-addams") == ("2026-12-14", PUBLISHER, None, "addams")
    system, prompt = ask.asked[0]
    voice = (ROOT / ".claude" / "agents" / "writer-addams.md").read_text().split("---", 2)[2].strip()
    assert system == voice
    assert json.dumps(sheet, ensure_ascii=False) in prompt
    assert attempt(people) == ("addams", "posted", [], [TOLD])


def test_a_refused_draft_goes_back_once_with_the_checkers_problems_and_is_posted_when_the_rewrite_passes(people, sheet):
    ask = Writer(answer(body=BAD), answer())
    assert run(people, ask) == [(VOTE, "addams", "posted")]

    rewrite = ask.asked[1][1]
    assert "The number 219 is not on the fact sheet." in rewrite and BAD in rewrite
    assert article(people, f"{VOTE}-addams")[0] == "2026-12-14"
    assert attempt(people)[3] == [TOLD, TOLD]


def test_a_draft_refused_twice_is_not_posted_and_is_recorded_so_it_is_not_asked_for_again(people, sheet):
    assert run(people, Writer(answer(body=BAD), answer(body=BAD))) == [(VOTE, "addams", "refused")]

    assert people.execute("SELECT count(*) FROM media_item WHERE kind = 'article'").fetchone() == (0,)
    writer, result, problems, _ = attempt(people)
    assert (writer, result) == ("addams", "refused") and "The number 219 is not on the fact sheet." in problems
    again = Writer()
    assert run(people, again) == [] and again.asked == []


def test_an_answer_that_is_not_one_json_object_is_refused(people, sheet):
    assert run(people, Writer("Here is my draft, as you asked.", "Here it is again.")) == [(VOTE, "addams", "refused")]

    assert attempt(people)[2] == ["The writer's answer is not one JSON object."]


@pytest.mark.parametrize("part", ["headline", "summary", "body"])
def test_a_draft_missing_a_headline_summary_or_body_is_refused_and_not_posted(people, sheet, part):
    assert run(people, Writer(answer(**{part: ""}), answer(**{part: " "}))) == [(VOTE, "addams", "refused")]

    assert attempt(people)[2] == [f"The draft has no {part}."]
    assert people.execute("SELECT count(*) FROM media_item WHERE kind = 'article'").fetchone() == (0,)


def test_only_a_passage_vote_on_a_bill_voted_from_the_first_day_with_no_article_yet_is_drafted(people, sheet):
    from sbm_data import editorial

    kinds = dict(people.execute("SELECT vote_event_id, kind FROM vote_event_kind").fetchall())
    assert kinds == {VOTE: "passage", "us-119-1-s-1": "cloture", "us-119-1-h-2": "other"}
    later = Writer()
    assert run(people, later, since="2025-02-12") == [] and later.asked == []

    editorial.store_article(people, draft(writer="bly"), VOTE)
    stored = Writer()
    assert run(people, stored) == [] and stored.asked == []


def test_a_run_drafts_at_most_its_limit_oldest_first(people, sheet):
    people.execute("UPDATE vote_event SET question = 'On Passage' WHERE id = 'us-119-1-s-1'")
    people.commit()
    assert people.execute("SELECT kind FROM vote_event_kind WHERE vote_event_id = 'us-119-1-s-1'").fetchone() == ("passage",)

    ask = Writer("not a draft", "still not a draft")
    assert run(people, ask, most=1) == [("us-119-1-s-1", "addams", "refused")]
    assert len(ask.asked) == 2


def test_the_writer_is_the_one_with_fewest_articles_and_never_one_whose_beat_needs_more_than_a_fact_sheet(people, sheet):
    from conftest import ROOT
    from sbm_data import drafting, editorial

    files = {path.stem.removeprefix("writer-") for path in (ROOT / ".claude" / "agents").glob("writer-*.md")}
    assert set(drafting.writers()) == files - {"douglass"}
    assert drafting.next_writer(people) == "addams"

    editorial.store_article(people, draft(writer="addams"), VOTE)
    assert drafting.next_writer(people) == "bly"


def test_a_draft_is_posted_under_the_chosen_writer_whatever_key_the_answer_gives(people, sheet):
    assert run(people, Writer(answer(writer="twain"))) == [(VOTE, "addams", "posted")]

    assert article(people, f"{VOTE}-addams")[3] == "addams"
    assert article(people, f"{VOTE}-twain") is None


@pytest.mark.parametrize("name", ["", None])
def test_nothing_is_asked_without_the_name_articles_are_published_under(people, sheet, name):
    from sbm_data import drafting

    ask = Writer(answer())
    with pytest.raises(ValueError, match="name"):
        drafting.write(people, ask, name, "2026-12-14", since=SINCE)
    assert ask.asked == []


API_KEY = "made-up-key-for-tests"
GOOD_THIS_WEEK = "On December 13, 2026, the House voted on passage of H.R. 1. The count was 1 yea and 1 nay, and the bill failed."


def api(web, text):
    """Has the `web` server answer the Messages API with the API's documented sample reply, its text replaced. Returns the
    base address to give the command."""
    from conftest import FIXTURES

    served, base = web
    reply = json.loads((FIXTURES / "anthropic" / "message.json").read_text())
    reply["content"][0]["text"] = text
    (served / "v1").mkdir(exist_ok=True)
    (served / "v1" / "messages").write_text(json.dumps(reply))
    return base


def write_command(database_url, base, **env):
    """Runs `articles.py write` against the given API address. An env value of None leaves that variable out."""
    import os, subprocess, sys
    from conftest import ROOT

    ours = ("SBM_EDITOR", "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL")
    given = {"SBM_DATABASE_URL": database_url, "ANTHROPIC_BASE_URL": base, "SBM_EDITOR": PUBLISHER, "ANTHROPIC_API_KEY": API_KEY, **env}
    full = {**{k: v for k, v in os.environ.items() if k not in ours}, **{k: v for k, v in given.items() if v is not None}}
    return subprocess.run([sys.executable, "scripts/articles.py", "write"], cwd=ROOT, capture_output=True, text=True, env=full)


def voted_this_week(con):
    """Moves the sample passage vote to a day the job writes about."""
    con.execute("UPDATE vote_event SET date = '2026-12-13' WHERE id = %s", (VOTE,))
    con.commit()
    assert con.execute("SELECT date FROM vote_event WHERE id = %s", (VOTE,)).fetchone() == ("2026-12-13",)


def test_the_write_command_asks_the_api_as_the_writer_with_the_fact_sheet_and_posts_under_the_editors_name_today_in_new_york(people, sheet, database_url, web, posted):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from sbm_data import drafting, writers

    voted_this_week(people)
    done = write_command(database_url, api(web, answer(body=GOOD_THIS_WEEK)))

    assert done.returncode == 0, done.stderr
    assert VOTE in done.stdout and "posted" in done.stdout
    assert API_KEY not in done.stdout + done.stderr
    [request] = posted
    assert request["path"] == "/v1/messages"
    assert API_KEY in (request["headers"].get("x-api-key"), request["headers"].get("authorization", "").removeprefix("Bearer "))
    assert "anthropic-version" in request["headers"]
    assert request["body"]["model"] == "claude-opus-5-5"
    assert request["body"]["system"] == drafting.instructions("addams")
    [message] = request["body"]["messages"]
    assert json.dumps(writers.fact_sheet(people, VOTE), ensure_ascii=False) in message["content"]
    today = datetime.now(ZoneInfo("America/New_York")).date().isoformat()
    assert article(people, f"{VOTE}-addams") == (today, PUBLISHER, None, "addams")


def test_the_write_command_exits_1_with_the_checkers_problems_when_it_refuses_the_draft_and_the_rewrite(people, sheet, database_url, web, posted):
    voted_this_week(people)
    done = write_command(database_url, api(web, answer(body=BAD)))

    assert done.returncode == 1
    assert "The number 219 is not on the fact sheet." in done.stdout
    assert len(posted) == 2
    assert people.execute("SELECT count(*) FROM media_item WHERE kind = 'article'").fetchone() == (0,)
    assert attempt(people)[1] == "refused"


def test_the_write_command_asks_nothing_when_no_roll_call_is_owed_an_article(people, sheet, database_url, web, posted):
    done = write_command(database_url, api(web, answer()))

    assert done.returncode == 0, done.stderr
    assert posted == []


@pytest.mark.parametrize("missing", ["SBM_EDITOR", "ANTHROPIC_API_KEY"])
def test_the_write_command_asks_nothing_without_the_publishers_name_or_the_api_key(people, sheet, database_url, web, posted, missing):
    voted_this_week(people)
    done = write_command(database_url, api(web, answer(body=GOOD_THIS_WEEK)), **{missing: None})

    assert done.returncode != 0
    assert missing in done.stderr
    assert posted == []


def test_an_api_that_refuses_the_request_fails_the_run_and_leaves_the_roll_call_for_the_next_one(people, sheet, database_url, web, posted, refuse):
    voted_this_week(people)
    refuse["/v1/messages"] = 401
    done = write_command(database_url, api(web, answer(body=GOOD_THIS_WEEK)))

    assert done.returncode != 0 and len(posted) >= 1
    assert API_KEY not in done.stdout + done.stderr
    assert attempt(people) is None
