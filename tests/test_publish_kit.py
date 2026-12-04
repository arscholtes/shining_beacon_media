"""An episode's upload kit for YouTube (sbm_data/publish_kit.py): its title, its description with chapters, every source and
the corrections promise, and the command that takes its thumbnail from the Thumbnail page."""
import subprocess
import sys

import pytest

from conftest import ROOT, ROSTER, SOURCES

MARKS = "The Question=0:00, Bill Breakdown=2:05, The Ledger=12:10, Your Call=1:01:30"


@pytest.fixture
def episode(con):
    from sbm_data import build, editorial

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO bill (id, body_id, session, identifier, title) VALUES ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A test bill')")
    con.commit()
    editorial.draft_episode(con, "yon-001", "yea-or-nay", "house", "us-119-hr-1", "The Example Act", "Should the House pass H.R. 1?",
                            dek="What a made-up bill would do, in one line.")
    editorial.add_episode_source(con, "yon-001", "The Ledger", "Congressional Budget Office", "Cost estimate", "https://example.org/cbo")
    editorial.add_episode_source(con, "yon-001", "Bill Breakdown", "GovInfo", "Bill text", "https://example.org/text", dated="2026-11-24")
    editorial.add_episode_source(con, "yon-001", "Bill Breakdown", "Congress.gov", "The bill's page", "https://example.org/page")
    return con


def test_the_title_names_the_show_the_episode_and_its_bill(episode):
    from sbm_data import publish_kit

    assert publish_kit.title(episode, "yon-001") == "Yea or Nay: The Example Act (H.R. 1)"


def test_a_title_over_youtubes_100_characters_is_refused(episode):
    from sbm_data import editorial, publish_kit

    editorial.draft_episode(episode, "yon-001", "yea-or-nay", "house", "us-119-hr-1", "A" * 90, "Should the House pass H.R. 1?")
    with pytest.raises(ValueError, match="100"):
        publish_kit.title(episode, "yon-001")


def test_chapters_are_read_from_the_edits_marks_in_rundown_order(episode):
    from sbm_data import publish_kit

    assert publish_kit.chapters(episode, "yon-001", MARKS) == [(0, "The Question"), (125, "Bill Breakdown"), (730, "The Ledger"),
                                                                (3690, "Your Call")]


@pytest.mark.parametrize("marks, says", [
    ("The Question=0:05, Bill Breakdown=2:05, The Ledger=12:10", "0:00"),  # YouTube's first chapter starts at 0:00
    ("The Question=0:00, Bill Breakdown=2:05", "three"),  # at least three chapters
    ("The Question=0:00, Bill Breakdown=0:05, The Ledger=12:10", "10 seconds"),  # each at least 10 seconds long
    ("The Question=0:00, The Ledger=2:05, Bill Breakdown=12:10", "rundown order"),  # the segments in the show's order
    ("The Question=0:00, Halftime=2:05, The Ledger=12:10", "Halftime"),  # a segment the show does not have
])
def test_chapters_that_youtube_or_the_rundown_would_not_accept_are_refused_saying_why(episode, marks, says):
    from sbm_data import publish_kit

    with pytest.raises(ValueError, match=says):
        publish_kit.chapters(episode, "yon-001", marks)


def test_the_description_holds_the_question_the_chapters_every_source_and_the_corrections_promise(episode):
    from sbm_data import publish_kit

    text = publish_kit.description(episode, "yon-001", MARKS)

    assert text.startswith("Should the House pass H.R. 1?\nWhat a made-up bill would do, in one line.")
    assert "0:00 The Question\n2:05 Bill Breakdown\n12:10 The Ledger\n1:01:30 Your Call" in text
    assert text.index("Bill text") < text.index("The bill's page") < text.index("Cost estimate")
    assert "https://example.org/text" in text and "https://example.org/cbo" in text
    assert "Corrections are posted with the episode" in text


def test_a_description_over_youtubes_5000_characters_is_refused(episode):
    from sbm_data import editorial, publish_kit

    editorial.draft_episode(episode, "yon-001", "yea-or-nay", "house", "us-119-hr-1", "The Example Act", "Should the House pass H.R. 1?",
                            dek="x" * 5000)
    with pytest.raises(ValueError, match="5,000"):
        publish_kit.description(episode, "yon-001", MARKS)


def test_the_thumbnail_is_taken_from_the_episodes_thumbnail_page_at_youtubes_recommended_3840_by_2160():
    from sbm_data import publish_kit

    command = publish_kit.thumbnail_command("http://localhost:3213", "yon-001", "/tmp/thumb.png")

    assert command[0].endswith("Google Chrome") and "--headless=new" in command
    assert "--window-size=1280,720" in command and "--force-device-scale-factor=3" in command
    assert "--screenshot=/tmp/thumb.png" in command
    assert command[-1] == "http://localhost:3213/broadcast/yea-or-nay/thumb?episode=yon-001"


def test_the_episodes_script_writes_the_kits_title_and_description(episode, database_url, tmp_path):
    result = subprocess.run([sys.executable, "scripts/episodes.py", "kit", "yon-001", "--chapters", MARKS, "--out", str(tmp_path)],
                            cwd=ROOT, capture_output=True, text=True, env={"SBM_DATABASE_URL": database_url, "PATH": "/usr/bin:/bin"})

    assert result.returncode == 0, result.stderr
    assert (tmp_path / "title.txt").read_text().strip() == "Yea or Nay: The Example Act (H.R. 1)"
    assert "0:00 The Question" in (tmp_path / "description.txt").read_text()
