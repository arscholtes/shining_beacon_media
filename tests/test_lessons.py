"""Lessons: passages quoted word for word from our saved copies of official documents (sbm_data/lessons.py)."""
import shutil
import urllib.error

import pytest

from conftest import FIXTURES

LESSONS = FIXTURES / "lessons"
QUORUM = "a Majority of each shall constitute a Quorum to do Business"
OVERRIDE = "If after such Reconsideration two thirds of that House shall agree to pass the Bill"


@pytest.fixture
def served(web):
    """The trimmed copies, served by the local web server. Returns its base URL."""
    for name in ("constitution-transcript.html", "house-manual.htm", "senate-rules-start.pdf"):
        shutil.copyfile(LESSONS / name, web[0] / name)
    return web[1]


def add(con, tmp_path, served, words=QUORUM, page="constitution-transcript.html#1-5", passage_id="constitution-1-5-1",
        editor="editor one"):
    """Add a passage from the served copies. Returns what add_passage returns."""
    from sbm_data import lessons

    return lessons.add_passage(con, tmp_path / "archive", passage_id, "Constitution, Article I, Section 5",
                               words, f"{served}/{page}", editor)


def stored(con):
    return con.execute("SELECT id, label, words, url, added_by FROM passage ORDER BY id").fetchall()


def test_a_passage_whose_words_are_in_our_copy_is_stored_with_that_copy(con, served, tmp_path):
    assert add(con, tmp_path, served) == "constitution-1-5-1"

    assert stored(con) == [("constitution-1-5-1", "Constitution, Article I, Section 5", QUORUM,
                            f"{served}/constitution-transcript.html#1-5", "editor one")]
    copy = con.execute("SELECT f.archive_path FROM passage p JOIN fetch_log f ON f.id = p.fetch_id").fetchone()[0]
    assert open(copy, "rb").read() == (LESSONS / "constitution-transcript.html").read_bytes()


def test_words_that_are_not_in_our_copy_are_refused_and_nothing_is_stored(con, served, tmp_path):
    with pytest.raises(ValueError, match="not in our saved copy"):
        add(con, tmp_path, served, words="a Majority of each House shall constitute a Quorum")

    assert stored(con) == []


def test_spacing_and_html_tags_do_not_count_against_a_match(con, served, tmp_path):
    spaced = QUORUM.replace(" ", "\n    ", 3)

    add(con, tmp_path, served, words=spaced)

    assert stored(con)[0][2] == spaced


def test_a_script_on_the_page_is_not_the_documents_words(con, served, tmp_path):
    with pytest.raises(ValueError, match="not in our saved copy"):
        add(con, tmp_path, served, words="dataLayer")

    assert stored(con) == []


def test_a_margin_note_in_a_govinfo_text_does_not_break_a_quotation(con, served, tmp_path):
    words = "Incidental questions of order arising during the pendency of a motion for the previous question"
    add(con, tmp_path, served, words="(b) " + words, page="house-manual.htm", passage_id="house-manual-sec-1000")

    assert stored(con)[0][0] == "house-manual-sec-1000"


def test_a_word_the_house_manual_adds_to_the_constitution_is_part_of_its_text(con, served, tmp_path):
    with pytest.raises(ValueError, match="not in our saved copy"):
        add(con, tmp_path, served, page="house-manual.htm")

    add(con, tmp_path, served, words="Majority of each [House] shall constitute a Quorum", page="house-manual.htm",
        passage_id="house-manual-quorum")

    assert [row[0] for row in stored(con)] == ["house-manual-quorum"]


def test_two_passages_from_one_page_share_our_one_saved_copy(con, served, tmp_path):
    add(con, tmp_path, served)
    add(con, tmp_path, served, words=OVERRIDE, page="constitution-transcript.html#1-7", passage_id="constitution-1-7-2")

    copies = con.execute("SELECT DISTINCT fetch_id FROM passage").fetchall()
    downloads = con.execute("SELECT count(*) FROM fetch_log WHERE status = 200").fetchone()[0]
    assert len(copies) == 1 and downloads == 1


def test_a_copy_that_is_not_text_is_refused(con, served, tmp_path):
    with pytest.raises(ValueError, match="not text"):
        add(con, tmp_path, served, words="Standing Rules", page="senate-rules-start.pdf")

    assert stored(con) == []


def test_a_failed_download_stores_nothing(con, served, tmp_path, refuse):
    refuse["/constitution-transcript.html"] = 404

    with pytest.raises(urllib.error.HTTPError):
        add(con, tmp_path, served)

    assert stored(con) == []


def test_adding_a_passage_needs_a_named_editor(con, served, tmp_path):
    with pytest.raises(ValueError, match="named editor"):
        add(con, tmp_path, served, editor="")

    assert stored(con) == []


def test_adding_the_same_passage_again_changes_nothing(con, served, tmp_path):
    add(con, tmp_path, served)
    added_at = con.execute("SELECT added_at FROM passage").fetchone()[0]

    assert add(con, tmp_path, served) == "constitution-1-5-1"

    assert con.execute("SELECT added_at FROM passage").fetchone()[0] == added_at


def test_an_id_that_holds_other_words_is_refused(con, served, tmp_path):
    add(con, tmp_path, served)

    with pytest.raises(ValueError, match="already holds other words"):
        add(con, tmp_path, served, words=OVERRIDE, page="constitution-transcript.html#1-7")

    assert stored(con)[0][2] == QUORUM


def test_the_command_adds_a_passage_only_under_an_editors_name(con, served, database_url, tmp_path):
    import os, subprocess, sys
    from conftest import ROOT

    run = lambda *args, editor=None: subprocess.run(
        [sys.executable, "scripts/lessons.py", *map(str, args)], cwd=ROOT, capture_output=True, text=True,
        env={**{k: v for k, v in os.environ.items() if k != "SBM_EDITOR"}, "SBM_DATABASE_URL": database_url,
             **({"SBM_EDITOR": editor} if editor else {})})
    args = ("passage", "constitution-1-5-1", "--label", "Constitution, Article I, Section 5", "--words", QUORUM,
            "--url", f"{served}/constitution-transcript.html#1-5", "--archive", tmp_path / "archive")

    assert run(*args).returncode != 0
    added = run(*args, editor="A. Made-up Editor")
    assert added.returncode == 0 and "constitution-1-5-1" in added.stdout
    listed = run("passages").stdout
    assert "constitution-1-5-1" in listed and "A. Made-up Editor" in listed
