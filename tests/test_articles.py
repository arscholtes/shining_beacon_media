"""Articles: a writer's draft stored with the fact sheet it rests on, and published by a named editor (sbm_data/editorial.py)."""
import pytest

from test_roll_calls import load, people, site  # noqa: F401  (fixtures)
from test_writers import VOTE, draft, sheet  # noqa: F401  (fixture and sample draft)

ARTICLE = f"{VOTE}-made-up-writer"


def store(con, sheet, **over):
    """Store the sample draft. `sheet` is asked for so the sample roll calls are loaded; the store builds its own."""
    from sbm_data import editorial

    return editorial.store_article(con, draft(**over), VOTE)


def item(con):
    return con.execute("SELECT kind, title, dek, published FROM media_item WHERE id = %s", (ARTICLE,)).fetchone()


def test_a_stored_draft_is_an_article_with_no_published_date(people, sheet):
    assert store(people, sheet) == ARTICLE

    assert item(people) == ("article", "The Example Roads Act fails in the House", "A vote of 1 to 1 was not enough.", None)
    writer, vote, body, edited_by, published_by = people.execute(
        "SELECT writer, vote_event_id, body, edited_by, published_by FROM article WHERE media_id = %s", (ARTICLE,)).fetchone()
    assert (writer, vote, edited_by, published_by) == ("made-up-writer", VOTE, None, None)
    assert body == draft()["body"]


def test_an_article_keeps_the_writers_draft_and_the_fact_sheet_the_record_gives_for_its_roll_call(people, sheet):
    store(people, sheet)

    kept_draft, kept_sheet = people.execute("SELECT draft, sheet FROM article WHERE media_id = %s", (ARTICLE,)).fetchone()
    assert kept_draft == draft()
    assert kept_sheet == sheet


def test_a_draft_the_checker_refuses_is_not_stored(people, sheet):
    from sbm_data import editorial

    with pytest.raises(editorial.Refused) as refused:
        store(people, sheet, body="The count was 219 to 1, and the bill failed.")

    assert "The number 219 is not on the fact sheet." in refused.value.problems
    assert item(people) is None


def test_a_draft_names_its_writer(people, sheet):
    with pytest.raises(ValueError, match="writer"):
        store(people, sheet, writer="")


def test_an_article_is_about_its_roll_call_its_bill_and_each_member_it_names(people, sheet):
    person_id, name = people.execute("""SELECT p.id, p.name FROM vote_position vp JOIN person p ON p.id = vp.person_id
                                        WHERE vp.vote_event_id = %s ORDER BY p.name LIMIT 1""", (VOTE,)).fetchone()
    text = draft()["body"] + f" {name} answered."
    store(people, sheet, body=text)

    links = set(people.execute("SELECT entity_type, entity_id FROM media_link WHERE media_id = %s", (ARTICLE,)).fetchall())
    assert links == {("vote_event", VOTE), ("bill", "us-119-hr-1"), ("person", person_id)}


def test_storing_a_rewrite_replaces_the_draft_and_what_it_is_about(people, sheet):
    name = people.execute("""SELECT p.name FROM vote_position vp JOIN person p ON p.id = vp.person_id
                             WHERE vp.vote_event_id = %s ORDER BY p.name LIMIT 1""", (VOTE,)).fetchone()[0]
    store(people, sheet, body=draft()["body"] + f" {name} answered.")
    store(people, sheet, headline="The Example Roads Act fails")

    assert item(people)[1] == "The Example Roads Act fails"
    assert people.execute("SELECT count(*) FROM article").fetchone()[0] == 1
    assert set(people.execute("SELECT entity_type FROM media_link WHERE media_id = %s", (ARTICLE,)).fetchall()) == {("vote_event",), ("bill",)}


def test_publishing_needs_a_named_editor(people, sheet):
    from sbm_data import editorial

    store(people, sheet)
    with pytest.raises(ValueError, match="named editor"):
        editorial.publish_article(people, ARTICLE, "", "2026-12-09")

    assert item(people)[3] is None


def test_a_named_editor_publishes_an_article_on_a_date(people, sheet):
    from sbm_data import editorial

    store(people, sheet)
    editorial.publish_article(people, ARTICLE, "An Editor", "2026-12-09")

    assert item(people)[3] == "2026-12-09"
    assert people.execute("SELECT published_by, edited_by FROM article WHERE media_id = %s", (ARTICLE,)).fetchone() == ("An Editor", None)


@pytest.mark.parametrize("typed", ["20261209", "2026-12-09T08:00:00"])
def test_a_published_date_is_stored_as_a_plain_date(people, sheet, typed):
    from sbm_data import editorial

    store(people, sheet)
    editorial.publish_article(people, ARTICLE, "An Editor", typed)

    assert item(people)[3] == "2026-12-09"


def test_an_article_is_checked_again_at_the_moment_it_is_published(people, sheet):
    from sbm_data import editorial

    store(people, sheet)
    people.execute("UPDATE article SET body = body || ' It was the 400th such vote.' WHERE media_id = %s", (ARTICLE,))
    people.commit()

    with pytest.raises(editorial.Refused) as refused:
        editorial.publish_article(people, ARTICLE, "An Editor", "2026-12-09")

    assert "The number 400 is not on the fact sheet." in refused.value.problems
    assert item(people)[3] is None


def test_an_edit_is_checked_and_names_its_editor_only_when_the_text_differs(people, sheet):
    from sbm_data import editorial

    store(people, sheet)
    editorial.edit_article(people, ARTICLE, "An Editor", **{part: draft()[part] for part in ("headline", "summary", "body")})
    assert people.execute("SELECT edited_by FROM article WHERE media_id = %s", (ARTICLE,)).fetchone() == (None,)

    editorial.edit_article(people, ARTICLE, "An Editor", headline="The Example Roads Act fails", summary=draft()["summary"], body=draft()["body"])
    assert people.execute("SELECT edited_by FROM article WHERE media_id = %s", (ARTICLE,)).fetchone() == ("An Editor",)
    assert item(people)[1] == "The Example Roads Act fails"
    assert people.execute("SELECT draft FROM article WHERE media_id = %s", (ARTICLE,)).fetchone()[0] == draft()

    with pytest.raises(editorial.Refused):
        editorial.edit_article(people, ARTICLE, "An Editor", headline="219 votes", summary=draft()["summary"], body=draft()["body"])
    with pytest.raises(ValueError, match="named editor"):
        editorial.edit_article(people, ARTICLE, None, headline="The Example Roads Act fails", summary="", body=draft()["body"])


def test_a_published_article_is_never_rewritten(people, sheet):
    from sbm_data import editorial

    store(people, sheet)
    editorial.publish_article(people, ARTICLE, "An Editor", "2026-12-09")

    for change in (lambda: store(people, sheet, headline="The Example Roads Act fails"),
                   lambda: editorial.edit_article(people, ARTICLE, "An Editor", headline="The Example Roads Act fails",
                                                  summary=draft()["summary"], body=draft()["body"]),
                   lambda: editorial.publish_article(people, ARTICLE, "Another Editor", "2026-12-10")):
        with pytest.raises(ValueError, match="record a correction instead"):
            change()

    assert item(people) == ("article", "The Example Roads Act fails in the House", "A vote of 1 to 1 was not enough.", "2026-12-09")
    assert people.execute("SELECT published_by FROM article WHERE media_id = %s", (ARTICLE,)).fetchone() == ("An Editor",)


def test_a_draft_is_checked_against_the_record_and_never_against_a_sheet_the_caller_brings(people, sheet):
    from sbm_data import editorial

    made_up = {**sheet, "facts": sheet["facts"] + [{"id": "extra", "label": "A made-up fact", "value": 219, "source": "https://example.org"}]}
    with pytest.raises(TypeError):
        editorial.store_article(people, draft(body="The count was 219 to 1, and the bill failed."), VOTE, made_up)
    with pytest.raises(LookupError):
        editorial.store_article(people, draft(), "us-119-1-h-999999")

    assert item(people) is None


def test_an_article_the_record_no_longer_bears_out_is_not_published(people, sheet):
    from sbm_data import editorial

    store(people, sheet)
    people.execute("UPDATE vote_event SET result = 'Passed' WHERE id = %s", (VOTE,))
    people.commit()
    assert people.execute("SELECT result FROM vote_event WHERE id = %s", (VOTE,)).fetchone() == ("Passed",)

    with pytest.raises(editorial.Refused) as refused:
        editorial.publish_article(people, ARTICLE, "An Editor", "2026-12-09")

    assert any("failed" in problem for problem in refused.value.problems)
    assert item(people)[3] is None


def test_a_published_article_keeps_the_fact_sheet_it_was_published_on(people, sheet):
    from sbm_data import editorial, writers

    store(people, sheet)
    people.execute("UPDATE vote_event SET not_voting = 3 WHERE id = %s", (VOTE,))
    people.commit()
    editorial.publish_article(people, ARTICLE, "An Editor", "2026-12-09")

    kept = people.execute("SELECT sheet FROM article WHERE media_id = %s", (ARTICLE,)).fetchone()[0]
    assert kept == writers.fact_sheet(people, VOTE) and kept != sheet


def test_the_command_stores_a_draft_refuses_a_bad_one_and_publishes_only_under_an_editors_name(people, sheet, database_url, tmp_path):
    import json, os, subprocess, sys
    from conftest import ROOT

    run = lambda *args, editor=None: subprocess.run(
        [sys.executable, "scripts/articles.py", *map(str, args)], cwd=ROOT, capture_output=True, text=True,
        env={**{k: v for k, v in os.environ.items() if k != "SBM_EDITOR"}, "SBM_DATABASE_URL": database_url,
             **({"SBM_EDITOR": editor} if editor else {})})
    good, bad = tmp_path / "good.json", tmp_path / "bad.json"
    good.write_text(json.dumps(draft()))
    bad.write_text(json.dumps(draft(body="The count was 219 to 1, and the bill failed.")))

    refused = run("store", bad, VOTE)
    assert refused.returncode == 1 and "The number 219 is not on the fact sheet." in refused.stdout
    stored = run("store", good, VOTE)
    assert stored.returncode == 0 and ARTICLE in stored.stdout
    assert run("publish", ARTICLE, "--date", "2026-12-09").returncode != 0
    assert "draft" in run("list").stdout
    assert run("publish", ARTICLE, "--date", "2026-12-09", editor="A. Made-up Editor").returncode == 0
    listed = run("list").stdout
    assert "2026-12-09" in listed and "A. Made-up Editor" in listed and "made-up-writer" in listed


def published(con, sheet):
    """Store the sample draft and publish it under a made-up editor."""
    from sbm_data import editorial

    store(con, sheet)
    editorial.publish_article(con, ARTICLE, "An Editor", "2026-12-09")


def withdrawal(con):
    return con.execute("SELECT withdrawn_at IS NOT NULL, withdrawn_by, withdrawn_reason FROM article WHERE media_id = %s", (ARTICLE,)).fetchone()


def test_a_named_editor_withdraws_a_published_article_saying_why_and_its_text_stays_as_published(people, sheet):
    from sbm_data import editorial

    published(people, sheet)
    editorial.withdraw_article(people, ARTICLE, "Another Editor", "It gave the wrong count.")

    assert withdrawal(people) == (True, "Another Editor", "It gave the wrong count.")
    assert item(people) == ("article", "The Example Roads Act fails in the House", "A vote of 1 to 1 was not enough.", "2026-12-09")
    assert people.execute("SELECT body, published_by FROM article WHERE media_id = %s", (ARTICLE,)).fetchone() == (draft()["body"], "An Editor")


@pytest.mark.parametrize("editor, reason, says", [("", "It gave the wrong count.", "named editor"), ("An Editor", " ", "reason")])
def test_withdrawing_needs_a_named_editor_and_a_reason(people, sheet, editor, reason, says):
    from sbm_data import editorial

    published(people, sheet)
    with pytest.raises(ValueError, match=says):
        editorial.withdraw_article(people, ARTICLE, editor, reason)

    assert withdrawal(people) == (False, None, None)


def test_only_a_published_article_that_is_still_up_is_withdrawn(people, sheet):
    from sbm_data import editorial

    store(people, sheet)
    with pytest.raises(ValueError, match="draft"):
        editorial.withdraw_article(people, ARTICLE, "An Editor", "Not needed.")
    assert withdrawal(people) == (False, None, None)
    with pytest.raises(ValueError, match="no article"):
        editorial.withdraw_article(people, "no-such-article", "An Editor", "Not needed.")

    editorial.publish_article(people, ARTICLE, "An Editor", "2026-12-09")
    editorial.withdraw_article(people, ARTICLE, "An Editor", "It gave the wrong count.")
    with pytest.raises(ValueError, match="already withdrawn"):
        editorial.withdraw_article(people, ARTICLE, "Another Editor", "A second reason.")
    assert withdrawal(people) == (True, "An Editor", "It gave the wrong count.")


def test_the_command_withdraws_an_article_only_under_an_editors_name_and_lists_it_as_withdrawn(people, sheet, database_url):
    import os, subprocess, sys
    from conftest import ROOT

    run = lambda *args, editor=None: subprocess.run(
        [sys.executable, "scripts/articles.py", *map(str, args)], cwd=ROOT, capture_output=True, text=True,
        env={**{k: v for k, v in os.environ.items() if k != "SBM_EDITOR"}, "SBM_DATABASE_URL": database_url,
             **({"SBM_EDITOR": editor} if editor else {})})
    published(people, sheet)

    assert run("withdraw", ARTICLE, "--reason", "It gave the wrong count.").returncode != 0
    assert withdrawal(people) == (False, None, None)
    assert run("withdraw", ARTICLE, "--reason", "It gave the wrong count.", editor="A. Made-up Editor").returncode == 0
    listed = run("list").stdout
    assert "withdrawn" in listed and "A. Made-up Editor" in listed and "It gave the wrong count." in listed
