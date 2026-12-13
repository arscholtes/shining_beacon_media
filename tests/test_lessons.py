"""Lessons: passages quoted word for word from our saved copies of official documents (sbm_data/lessons.py)."""
import os
import re
import shutil
import urllib.error

import pytest

from conftest import FIXTURES, ROOT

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


# A lesson: written by a lesson writer from the passages it is handed, checked, stored as a draft, published by an editor.

AGENTS = ROOT / ".claude" / "agents"
LESSON_WRITERS = ("bly", "franklin", "lincoln", "madison", "twain")
LESSON = "signature-veto-override"
SAYS = "two thirds of that House shall agree to pass the Bill"


def lesson(**changes):
    """A lesson draft by the course's writer for the veto lesson, resting on the override clause."""
    draft = {"writer": "madison",
             "body": f"A veto is not the end of a bill. If, on a second look, {SAYS}, it goes on to the other House."
                     "\n\nSo the veto checks Congress, and two thirds check the veto.",
             "sources": [{"says": SAYS, "passage": "constitution-1-7-2"}]}
    return {**draft, **changes}


@pytest.fixture
def cited(con, served, tmp_path):
    """The override clause stored as a passage. Returns the served copies' base URL."""
    add(con, tmp_path, served, words=OVERRIDE, page="constitution-transcript.html#1-7", passage_id="constitution-1-7-2")
    return served


def section(text, heading):
    """Returns a markdown file's section, from its `## heading` line up to the next `## ` line."""
    start = text.index(f"\n## {heading}")
    end = text.find("\n## ", start + 1)
    return text[start:end if end != -1 else None]


def published(con):
    return con.execute("SELECT m.published, l.published_by FROM media_item m JOIN lesson l ON l.media_id = m.id").fetchone()


def test_the_course_holds_the_eight_lessons_in_order_each_by_its_writer():
    from sbm_data import lessons

    assert lessons.COURSE == (
        ("three-branches", "Who’s who: the three branches", "madison"),
        ("how-a-bill-is-born", "How a bill is born", "bly"),
        ("committees", "Committees: where bills die", "bly"),
        ("house-floor", "The House floor and the Rules Committee", "lincoln"),
        ("senate-floor", "The Senate floor and the filibuster", "twain"),
        ("when-the-chambers-disagree", "When the chambers disagree", "franklin"),
        ("signature-veto-override", "Signature, veto, override", "madison"),
        ("court-challenges", "How a law gets challenged in court", "madison"),
    )
    assert sorted({writer for _, _, writer in lessons.COURSE}) == list(LESSON_WRITERS)


@pytest.mark.parametrize("key", LESSON_WRITERS)
def test_a_lesson_writer_has_its_article_writers_voice_and_own_writing_word_for_word(key):
    lesson_writer = (AGENTS / f"lesson-{key}.md").read_text()
    article_writer = (AGENTS / f"writer-{key}.md").read_text()

    assert section(lesson_writer, "The voice") == section(article_writer, "The voice")
    assert section(lesson_writer, "From ") == section(article_writer, "From ")


@pytest.mark.parametrize("key", LESSON_WRITERS)
def test_a_lesson_writer_carries_the_lesson_rules_word_for_word_and_may_only_read(key):
    text = (AGENTS / f"lesson-{key}.md").read_text()

    assert text.startswith(f"---\nname: lesson-{key}\n")
    assert re.search(r"^tools: Read$", text, re.M)
    assert (ROOT / "docs" / "lessons" / "rules.md").read_text().strip() in text


def test_a_lesson_whose_source_lines_rest_on_stored_passages_in_its_own_words_passes_the_check(con, cited):
    from sbm_data import lessons

    assert lessons.check(con, lesson()) == []


def test_a_source_line_whose_words_are_not_in_the_lesson_fails_the_check(con, cited):
    from sbm_data import lessons

    problems = lessons.check(con, lesson(sources=[{"says": "three fifths of the Senate", "passage": "constitution-1-7-2"}]))

    assert problems == ["The source line “three fifths of the Senate” is not in the lesson word for word."]


def test_a_source_line_must_point_at_a_stored_passage(con, cited):
    from sbm_data import lessons

    problems = lessons.check(con, lesson(sources=[{"says": SAYS, "passage": "constitution-9-9-9"}]))

    assert problems == [f"The source line “{SAYS}” points at 'constitution-9-9-9', which is not a stored passage."]


def test_a_lesson_over_400_words_fails_the_check(con, cited):
    from sbm_data import lessons
    body = lesson()["body"]
    filler = 400 - len(body.split())

    assert lessons.check(con, lesson(body=body + " more" * filler)) == []
    assert lessons.check(con, lesson(body=body + " more" * (filler + 1))) == ["The lesson is 401 words; a lesson is 400 words or fewer."]


def test_a_lesson_without_a_source_list_fails_the_check(con, cited):
    from sbm_data import lessons

    assert lessons.check(con, lesson(sources=[])) == ["The lesson has no source list."]


def test_a_lesson_sheet_holds_the_lesson_and_each_passage_it_is_handed_word_for_word(con, cited):
    from sbm_data import lessons

    assert lessons.lesson_sheet(con, LESSON, ["constitution-1-7-2"]) == {
        "lesson": {"id": LESSON, "title": "Signature, veto, override", "place": 7},
        "passages": [{"id": "constitution-1-7-2", "label": "Constitution, Article I, Section 5", "words": OVERRIDE,
                      "link": f"{cited}/constitution-transcript.html#1-7"}],
    }


def test_a_passage_that_is_not_stored_is_never_put_on_a_sheet(con, cited):
    from sbm_data import lessons

    with pytest.raises(LookupError, match="constitution-9-9-9"):
        lessons.lesson_sheet(con, LESSON, ["constitution-1-7-2", "constitution-9-9-9"])


def test_a_lesson_the_check_passes_is_stored_as_a_draft_in_its_place_in_the_course(con, cited):
    from sbm_data import lessons

    assert lessons.store_lesson(con, lesson(), LESSON) == LESSON

    row = con.execute("""SELECT m.kind, m.title, m.published, l.place, l.writer, l.body, l.draft, l.published_by
                         FROM media_item m JOIN lesson l ON l.media_id = m.id""").fetchone()
    assert row == ("explainer", "Signature, veto, override", None, 7, "madison", lesson()["body"], lesson(), None)


def test_a_lesson_the_check_refuses_is_not_stored(con, cited):
    from sbm_data import editorial, lessons

    with pytest.raises(editorial.Refused) as refused:
        lessons.store_lesson(con, lesson(sources=[]), LESSON)

    assert refused.value.problems == ["The lesson has no source list."]
    assert con.execute("SELECT count(*) FROM media_item").fetchone()[0] == 0


def test_a_lesson_is_drafted_by_the_writer_the_course_names_for_it(con, cited):
    from sbm_data import lessons

    with pytest.raises(ValueError, match="madison"):
        lessons.store_lesson(con, lesson(writer="twain"), LESSON)

    assert con.execute("SELECT count(*) FROM media_item").fetchone()[0] == 0


def test_only_a_lesson_in_the_course_is_stored(con, cited):
    from sbm_data import lessons

    with pytest.raises(LookupError, match="a-made-up-lesson"):
        lessons.store_lesson(con, lesson(), "a-made-up-lesson")


def test_storing_a_rewrite_replaces_a_draft_not_yet_published(con, cited):
    from sbm_data import lessons
    rewrite = lesson(body=lesson()["body"] + "\n\nThat is the whole design.")

    lessons.store_lesson(con, lesson(), LESSON)
    lessons.store_lesson(con, rewrite, LESSON)

    assert con.execute("SELECT body, draft FROM lesson").fetchall() == [(rewrite["body"], rewrite)]


def test_publishing_a_lesson_needs_a_named_editor(con, cited, tmp_path):
    from sbm_data import lessons
    lessons.store_lesson(con, lesson(), LESSON)

    with pytest.raises(ValueError, match="named editor"):
        lessons.publish_lesson(con, tmp_path / "archive", LESSON, "", "2026-12-12")

    assert published(con) == (None, None)


def test_a_named_editor_publishes_a_lesson_on_a_date(con, cited, tmp_path):
    from sbm_data import lessons
    lessons.store_lesson(con, lesson(), LESSON)

    lessons.publish_lesson(con, tmp_path / "archive", LESSON, "A. Made-up Editor", "2026-12-12")

    assert published(con) == ("2026-12-12", "A. Made-up Editor")


def test_a_published_lesson_is_never_rewritten_or_published_again(con, cited, tmp_path):
    from sbm_data import lessons
    lessons.store_lesson(con, lesson(), LESSON)
    lessons.publish_lesson(con, tmp_path / "archive", LESSON, "A. Made-up Editor", "2026-12-12")

    with pytest.raises(ValueError, match="was published on 2026-12-12"):
        lessons.store_lesson(con, lesson(body=lesson()["body"] + " Again."), LESSON)
    with pytest.raises(ValueError, match="was published on 2026-12-12"):
        lessons.publish_lesson(con, tmp_path / "archive", LESSON, "Another Made-up Editor", "2026-12-13")

    assert published(con) == ("2026-12-12", "A. Made-up Editor")
    assert con.execute("SELECT body FROM lesson").fetchone()[0] == lesson()["body"]


def test_a_lesson_whose_passage_has_left_the_newest_copy_of_its_document_is_not_published(con, cited, tmp_path, web):
    from sbm_data import lessons
    lessons.store_lesson(con, lesson(), LESSON)
    page = web[0] / "constitution-transcript.html"
    page.write_text(page.read_text().replace("two thirds of that House", "three fifths of that House"))
    later = page.stat().st_mtime + 60
    os.utime(page, (later, later))
    assert OVERRIDE not in page.read_text()

    with pytest.raises(ValueError, match="constitution-1-7-2"):
        lessons.publish_lesson(con, tmp_path / "archive", LESSON, "A. Made-up Editor", "2026-12-12")

    assert published(con) == (None, None)


def test_the_command_stores_a_lesson_refuses_a_bad_one_and_publishes_only_under_an_editors_name(con, cited, database_url, tmp_path):
    import json, subprocess, sys

    run = lambda *args, editor=None: subprocess.run(
        [sys.executable, "scripts/lessons.py", *map(str, args)], cwd=ROOT, capture_output=True, text=True,
        env={**{k: v for k, v in os.environ.items() if k != "SBM_EDITOR"}, "SBM_DATABASE_URL": database_url,
             **({"SBM_EDITOR": editor} if editor else {})})
    good, bad = tmp_path / "good.json", tmp_path / "bad.json"
    good.write_text(json.dumps(lesson()))
    bad.write_text(json.dumps(lesson(sources=[])))

    sheet = run("sheet", LESSON, "constitution-1-7-2")
    assert sheet.returncode == 0 and json.loads(sheet.stdout)["passages"][0]["words"] == OVERRIDE
    refused = run("store", bad, LESSON)
    assert refused.returncode == 1 and "The lesson has no source list." in refused.stdout
    stored_lesson = run("store", good, LESSON)
    assert stored_lesson.returncode == 0 and LESSON in stored_lesson.stdout
    publish = ("publish", LESSON, "--date", "2026-12-12", "--archive", tmp_path / "archive")
    assert run(*publish).returncode != 0
    assert "draft" in run("lessons").stdout
    assert run(*publish, editor="A. Made-up Editor").returncode == 0
    listed = run("lessons").stdout
    assert "2026-12-12" in listed and "A. Made-up Editor" in listed and "madison" in listed
