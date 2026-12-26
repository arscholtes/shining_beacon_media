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


def test_posting_stores_and_publishes_a_draft_the_checker_passes_under_the_name_it_is_given(people, sheet):
    from sbm_data import editorial

    assert editorial.post_article(people, draft(), VOTE, "A. Made-up Publisher", "2026-12-14") == ARTICLE

    assert item(people) == ("article", "The Example Roads Act fails in the House", "A vote of 1 to 1 was not enough.", "2026-12-14")
    assert people.execute("SELECT body, published_by, edited_by FROM article WHERE media_id = %s", (ARTICLE,)).fetchone() == (
        draft()["body"], "A. Made-up Publisher", None)


def test_a_draft_the_checker_refuses_is_neither_stored_nor_published_by_posting(people, sheet):
    from sbm_data import editorial

    with pytest.raises(editorial.Refused) as refused:
        editorial.post_article(people, draft(body="The count was 219 to 1, and the bill failed."), VOTE, "A. Made-up Publisher", "2026-12-14")

    assert "The number 219 is not on the fact sheet." in refused.value.problems
    assert item(people) is None


@pytest.mark.parametrize("name, day, says", [("", "2026-12-14", "name"), ("A. Made-up Publisher", "2026-13-45", "month")])
def test_posting_stores_nothing_without_a_name_or_a_real_date(people, sheet, name, day, says):
    from sbm_data import editorial

    with pytest.raises(ValueError, match=says):
        editorial.post_article(people, draft(), VOTE, name, day)

    assert item(people) is None


def test_posting_never_rewrites_a_published_article(people, sheet):
    from sbm_data import editorial

    editorial.post_article(people, draft(), VOTE, "A. Made-up Publisher", "2026-12-14")
    with pytest.raises(ValueError, match="record a correction instead"):
        editorial.post_article(people, draft(headline="The Example Roads Act fails"), VOTE, "A. Made-up Publisher", "2026-12-15")

    assert item(people) == ("article", "The Example Roads Act fails in the House", "A vote of 1 to 1 was not enough.", "2026-12-14")


def test_the_command_posts_a_draft_only_under_a_name_and_only_when_the_checker_passes_it(people, sheet, database_url, tmp_path):
    import json, os, subprocess, sys
    from conftest import ROOT

    run = lambda *args, editor=None: subprocess.run(
        [sys.executable, "scripts/articles.py", *map(str, args)], cwd=ROOT, capture_output=True, text=True,
        env={**{k: v for k, v in os.environ.items() if k != "SBM_EDITOR"}, "SBM_DATABASE_URL": database_url,
             **({"SBM_EDITOR": editor} if editor else {})})
    good, bad = tmp_path / "good.json", tmp_path / "bad.json"
    good.write_text(json.dumps(draft()))
    bad.write_text(json.dumps(draft(body="The count was 219 to 1, and the bill failed.")))

    assert run("post", good, VOTE, "--date", "2026-12-14").returncode != 0
    assert item(people) is None
    refused = run("post", bad, VOTE, "--date", "2026-12-14", editor="A. Made-up Publisher")
    assert refused.returncode == 1 and "The number 219 is not on the fact sheet." in refused.stdout
    assert item(people) is None
    posted = run("post", good, VOTE, "--date", "2026-12-14", editor="A. Made-up Publisher")
    assert posted.returncode == 0 and ARTICLE in posted.stdout
    assert "published 2026-12-14 by A. Made-up Publisher" in run("list").stdout
