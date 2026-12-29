"""Episodes of our shows: drafted, given the documents they show, and published by a named editor (sbm_data/editorial.py)."""
import os
import subprocess
import sys

import psycopg
import pytest

from conftest import ROOT, ROSTER, SOURCES


@pytest.fixture
def record(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO bill (id, body_id, session, identifier, title) VALUES ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A test bill')")
    con.commit()
    return con


def draft(con, **changes):
    from sbm_data import editorial

    fields = {"media_id": "yon-001", "show_id": "yea-or-nay", "edition": "house", "bill_id": "us-119-hr-1",
              "title": "A test episode", "question": "Should the House pass H.R. 1?"} | changes
    return editorial.draft_episode(con, **fields)


def source(con, segment="Bill Breakdown", title="Bill text"):
    from sbm_data import editorial

    return editorial.add_episode_source(con, "yon-001", segment, "GovInfo", title, f"https://example.org/{title.replace(' ', '-')}")


def published(con):
    return con.execute("SELECT published, youtube_id, url FROM media_item WHERE id = 'yon-001'").fetchone()


def test_yea_or_nay_runs_the_six_segments_of_its_show_board_in_order(con):
    rows = con.execute("SELECT name, minutes FROM show_segment WHERE show_id = 'yea-or-nay' ORDER BY position").fetchall()

    assert rows == [("The Question", 2), ("Bill Breakdown", 10), ("The Ledger", 4), ("For & Against", 8),
                    ("Where They Stand", 5), ("Your Call", 3)]


def test_a_draft_is_an_episode_of_its_show_with_no_published_date(record):
    draft(record)

    assert record.execute("SELECT kind, show, published FROM media_item WHERE id = 'yon-001'").fetchone() == ("episode", "Yea or Nay", None)
    assert record.execute("SELECT edition, bill_id, question FROM episode WHERE media_id = 'yon-001'").fetchone() == (
        "house", "us-119-hr-1", "Should the House pass H.R. 1?")


def edition(con):
    return con.execute("SELECT edition FROM episode WHERE media_id = 'yon-001'").fetchone()[0]


def test_an_episode_of_another_show_has_no_edition(record):
    draft(record, show_id="among-nations", edition=None)

    assert edition(record) is None


def test_an_edition_given_to_another_show_is_refused(record):
    with pytest.raises(ValueError, match="only Yea or Nay"):
        draft(record, show_id="among-nations", edition="senate")

    assert record.execute("SELECT 1 FROM media_item WHERE id = 'yon-001'").fetchone() is None


def test_yea_or_nay_still_needs_its_edition(record):
    with pytest.raises(ValueError, match="house or senate"):
        draft(record, edition=None)

    assert record.execute("SELECT 1 FROM media_item WHERE id = 'yon-001'").fetchone() is None


def test_the_database_refuses_a_yea_or_nay_episode_with_no_edition(record):
    draft(record)

    with pytest.raises(psycopg.errors.CheckViolation):
        record.execute("UPDATE episode SET edition = NULL WHERE media_id = 'yon-001'")


def test_a_database_made_when_every_episode_had_an_edition_is_loosened(record):
    record.execute("ALTER TABLE episode DROP CONSTRAINT episode_yea_or_nay_edition, ALTER COLUMN edition SET NOT NULL")
    for _ in range(2):
        record.execute((ROOT / "db/schema.sql").read_text())
    record.commit()

    draft(record, show_id="among-nations", edition=None)
    assert edition(record) is None


def test_an_episode_names_a_bill_the_store_holds(record):
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        draft(record, bill_id="us-119-hr-999999")


def test_sources_are_listed_in_rundown_order_then_in_the_order_they_were_added(record):
    from sbm_data import editorial

    draft(record)
    source(record, "The Ledger", "Cost estimate")
    source(record, "Bill Breakdown", "Bill text")
    source(record, "Bill Breakdown", "Summary")

    assert [s["title"] for s in editorial.episode_sources(record, "yon-001")] == ["Bill text", "Summary", "Cost estimate"]


def test_a_source_for_a_segment_the_show_does_not_have_is_refused(record):
    draft(record)

    with pytest.raises(ValueError, match="Halftime"):
        source(record, "Halftime", "Bill text")


def test_publishing_needs_a_named_editor(record):
    from sbm_data import editorial

    draft(record)
    source(record)

    with pytest.raises(ValueError, match="editor"):
        editorial.publish_episode(record, "yon-001", editor="", published="2026-12-08", youtube_id="abc123")
    assert published(record)[0] is None


def test_publishing_needs_the_episodes_video_and_at_least_one_source(record):
    from sbm_data import editorial

    draft(record)
    with pytest.raises(ValueError, match="source"):
        editorial.publish_episode(record, "yon-001", editor="editor one", published="2026-12-08", youtube_id="abc123")
    source(record)
    with pytest.raises(ValueError, match="YouTube"):
        editorial.publish_episode(record, "yon-001", editor="editor one", published="2026-12-08", youtube_id="")


def test_a_published_episode_keeps_its_date_video_and_editor_and_is_never_redrafted(record):
    from sbm_data import editorial

    draft(record)
    source(record)
    editorial.publish_episode(record, "yon-001", editor="editor one", published="2026-12-08", youtube_id="abc123XYZ_-")

    assert published(record) == ("2026-12-08", "abc123XYZ_-", "https://www.youtube.com/watch?v=abc123XYZ_-")
    assert record.execute("SELECT published_by FROM episode WHERE media_id = 'yon-001'").fetchone()[0] == "editor one"
    with pytest.raises(ValueError, match="correction"):
        draft(record, title="A changed title")
    with pytest.raises(ValueError, match="correction"):
        source(record, "The Ledger", "Cost estimate")


def test_the_episodes_script_drafts_lists_and_will_not_publish_without_sbm_editor(record, database_url):
    run = lambda *args, editor=None: subprocess.run(
        [sys.executable, "scripts/episodes.py", *args], cwd=ROOT, capture_output=True, text=True,
        env={**{k: v for k, v in os.environ.items() if k != "SBM_EDITOR"}, "SBM_DATABASE_URL": database_url,
             **({"SBM_EDITOR": editor} if editor else {})})

    assert run("draft", "yon-001", "--show", "yea-or-nay", "--edition", "house", "--bill", "us-119-hr-1",
               "--title", "A test episode", "--question", "Should the House pass H.R. 1?").returncode == 0
    assert run("source", "yon-001", "--segment", "The Ledger", "--publisher", "CBO", "--title", "Cost estimate",
               "--url", "https://example.org/cbo").returncode == 0
    listed = run("list", "yon-001")
    refused = run("publish", "yon-001", "--date", "2026-12-08", "--youtube", "abc123")

    assert "A test episode" in listed.stdout and "The Ledger" in listed.stdout and "Cost estimate" in listed.stdout
    assert refused.returncode != 0 and "SBM_EDITOR" in refused.stderr


def test_the_episodes_script_drafts_another_show_with_no_edition(record, database_url):
    done = subprocess.run([sys.executable, "scripts/episodes.py", "draft", "yon-001", "--show", "among-nations", "--bill", "us-119-hr-1",
                           "--title", "A test episode", "--question", "Should the House pass H.R. 1?"],
                          cwd=ROOT, capture_output=True, text=True, env={**os.environ, "SBM_DATABASE_URL": database_url})

    assert (done.returncode, done.stdout) == (0, "drafted yon-001\n"), done.stderr
    assert edition(record) is None


def fact(con, text, source_position, segment="Bill Breakdown"):
    from sbm_data import editorial

    return editorial.add_episode_fact(con, "yon-001", segment, text, source_position)


def test_a_key_fact_is_shown_with_the_source_it_comes_from(record):
    from sbm_data import editorial

    draft(record)
    source(record, "Bill Breakdown", "Bill text")
    fact(record, "It takes effect 180 days after enactment.", 1)

    assert editorial.episode_facts(record, "yon-001") == [
        {"segment": "Bill Breakdown", "text": "It takes effect 180 days after enactment.", "publisher": "GovInfo",
         "title": "Bill text", "url": "https://example.org/Bill-text"}]


def test_a_key_fact_must_name_one_of_the_episodes_sources(record):
    draft(record)
    source(record)

    with pytest.raises(ValueError, match="source 7"):
        fact(record, "A fact with nothing behind it.", 7)


def test_a_segment_holds_at_most_three_key_facts(record):
    draft(record)
    source(record)
    for n in range(3):
        fact(record, f"Fact {n + 1}.", 1)

    with pytest.raises(ValueError, match="three"):
        fact(record, "Fact 4.", 1)
    assert fact(record, "A fact in another segment.", 1, segment="The Ledger")


def test_key_facts_are_listed_in_rundown_order(record):
    from sbm_data import editorial

    draft(record)
    source(record)
    fact(record, "From the ledger.", 1, segment="The Ledger")
    fact(record, "From the breakdown.", 1, segment="Bill Breakdown")

    assert [f["text"] for f in editorial.episode_facts(record, "yon-001")] == ["From the breakdown.", "From the ledger."]


def test_a_key_fact_for_a_segment_the_show_does_not_have_is_refused(record):
    draft(record)
    source(record)

    with pytest.raises(ValueError, match="Halftime"):
        fact(record, "A fact.", 1, segment="Halftime")


def test_a_published_episode_gains_no_key_facts(record):
    from sbm_data import editorial

    draft(record)
    source(record)
    editorial.publish_episode(record, "yon-001", editor="editor one", published="2026-12-08", youtube_id="abc123")

    with pytest.raises(ValueError, match="correction"):
        fact(record, "A late fact.", 1)


def test_the_episodes_script_adds_a_key_fact_and_lists_it_with_its_source(record, database_url):
    run = lambda *args: subprocess.run([sys.executable, "scripts/episodes.py", *args], cwd=ROOT, capture_output=True, text=True,
                                       env={**os.environ, "SBM_DATABASE_URL": database_url})
    draft(record)
    source(record)

    added = run("fact", "yon-001", "--segment", "Bill Breakdown", "--text", "It takes effect 180 days after enactment.", "--source", "1")
    listed = run("list", "yon-001")

    assert added.returncode == 0, added.stderr
    assert "It takes effect 180 days after enactment." in listed.stdout and "fact" in listed.stdout


def saved(con, url, status=200, path="/archive/test-docs/doc.pdf"):
    from sbm_data import db

    db.add_source(con, "test-docs", "Test documents", "https://example.org")
    return con.execute("INSERT INTO fetch_log (source_id, url, status, archive_path) VALUES ('test-docs', %s, %s, %s) RETURNING id",
                       (url, status, path)).fetchone()[0]


def on_air(con):
    return {r[0]: (r[1], r[2]) for r in con.execute("SELECT segment, url, fetch_id FROM episode_document WHERE media_id = 'yon-001'")}


def test_a_segments_on_air_document_is_its_first_source_we_hold_a_saved_copy_of(record):
    draft(record)
    source(record, title="The bill's page")
    source(record, title="Bill text")
    source(record, title="Bill text reported")
    copy = saved(record, "https://example.org/Bill-text")
    saved(record, "https://example.org/Bill-text-reported")

    assert on_air(record) == {"Bill Breakdown": ("https://example.org/Bill-text", copy)}


def test_a_segment_none_of_whose_documents_is_saved_has_no_on_air_document(record):
    draft(record)
    source(record, segment="The Ledger", title="Cost estimate")

    assert on_air(record) == {}


def test_the_newest_download_of_a_document_is_the_copy_shown(record):
    draft(record)
    source(record)
    saved(record, "https://example.org/Bill-text", path="/archive/old.pdf")
    newest = saved(record, "https://example.org/Bill-text", path="/archive/new.pdf")

    assert on_air(record)["Bill Breakdown"][1] == newest


def test_a_failed_download_is_not_a_saved_copy(record):
    draft(record)
    source(record)
    saved(record, "https://example.org/Bill-text", status=403, path=None)

    assert on_air(record) == {}
