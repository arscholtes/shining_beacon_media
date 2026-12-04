"""The pre-flight checks run before recording or going live (sbm_data/preflight.py): what a machine can check about OBS,
the site, the episode and the disk, and what only the host can check at the desk."""
import json
import shutil
import subprocess
import sys

import pytest

from conftest import FIXTURES, ROOT, ROSTER, SOURCES

SEGMENTS = ["The Question", "Bill Breakdown", "The Ledger", "For & Against", "Where They Stand", "Your Call"]


@pytest.fixture
def episode(con):
    from sbm_data import build, editorial

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO bill (id, body_id, session, identifier, title) VALUES ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A test bill')")
    con.commit()
    editorial.draft_episode(con, "yon-001", "yea-or-nay", "house", "us-119-hr-1", "A test episode", "Should the House pass H.R. 1?",
                            hook="A TEST HOOK", stake="A test stake", ticker="A test ticker")
    for segment in SEGMENTS:
        editorial.add_episode_source(con, "yon-001", segment, "GovInfo", f"Document for {segment}", "https://example.org/doc")
    editorial.add_episode_fact(con, "yon-001", "Bill Breakdown", "A test fact.", 2)
    return con


@pytest.fixture
def setup(web, tmp_path):
    from sbm_data import obs

    served, site = web
    basic = tmp_path / "obs-studio/basic"
    (basic / "scenes").mkdir(parents=True)
    (basic / "profiles/Untitled").mkdir(parents=True)
    shutil.copy(FIXTURES / "obs/Untitled.json", basic / "scenes/Untitled.json")
    shutil.copy(FIXTURES / "obs/basic.ini", basic / "profiles/Untitled/basic.ini")
    template = json.loads((FIXTURES / "obs/Untitled.json").read_text())
    built = obs.collection(template, "yon-001", SEGMENTS, {s: "https://example.org/doc" for s in SEGMENTS}, site)
    obs.write(basic, built, obs.profile((FIXTURES / "obs/basic.ini").read_text(), tmp_path / "takes"), obs_running=False)
    (tmp_path / "obs-studio/user.ini").write_text("[Basic]\nProfile=Shining Beacon 4K\nSceneCollection=Yea or Nay\n")
    pages = served / "broadcast/yea-or-nay"
    pages.mkdir(parents=True)
    for scene in ("open", "desk", "end"):
        (pages / scene).write_text("<div class=broadcast></div>")
    (pages / "host").write_text("<div class=broadcast><span>Pat Example</span><span>HOST</span></div>")
    (tmp_path / "takes").mkdir()
    return basic, tmp_path / "takes", served


def checks(con, setup, **options):
    from sbm_data import preflight

    basic, takes, _ = setup
    return {name: (status, detail) for status, name, detail in preflight.run(con, basic, takes, "yon-001", **options)}


def statuses(result):
    return {name: status for name, (status, _) in result.items()}


def test_a_ready_episode_passes_every_check_a_machine_can_make(episode, setup):
    result = statuses(checks(episode, setup))

    assert "FAIL" not in result.values()
    assert [s for s in result.values() if s not in ("PASS", "YOU")] == ["NOTE"]


def test_a_missing_collection_or_profile_fails(episode, setup):
    basic, _, _ = setup
    (basic / "scenes/Yea or Nay.json").unlink()
    shutil.rmtree(basic / "profiles/Shining Beacon 4K")

    result = statuses(checks(episode, setup))
    assert result["OBS collection"] == "FAIL" and result["OBS profile"] == "FAIL"


def test_a_collection_made_for_another_episode_fails_as_stale(episode, setup):
    basic, _, _ = setup
    path = basic / "scenes/Yea or Nay.json"
    path.write_text(path.read_text().replace("episode=yon-001", "episode=yon-000"))

    status, detail = checks(episode, setup)["OBS collection"]
    assert status == "FAIL" and "yon-000" in detail


def test_a_graphic_that_does_not_load_fails_naming_its_scene(episode, setup):
    _, _, served = setup
    (served / "broadcast/yea-or-nay/desk").unlink()

    status, detail = checks(episode, setup)["Graphics load from the site"]
    assert status == "FAIL" and "Desk graphic · Bill Breakdown" in detail


def test_a_missing_episode_fails(episode, setup):
    from sbm_data import preflight

    basic, takes, _ = setup
    result = {name: status for status, name, _ in preflight.run(episode, basic, takes, "yon-999")}
    assert result["Episode"] == "FAIL"


def test_a_segment_with_no_document_fails_naming_it(episode, setup):
    episode.execute("DELETE FROM episode_fact")
    episode.execute("DELETE FROM episode_source WHERE segment = 'The Ledger'")
    episode.commit()

    status, detail = checks(episode, setup)["Every segment has a document"]
    assert status == "FAIL" and "The Ledger" in detail


def test_empty_key_facts_hook_stake_and_ticker_are_notes_not_failures(episode, setup):
    episode.execute("DELETE FROM episode_fact")
    episode.execute("UPDATE episode SET hook = NULL, stake = NULL, ticker = NULL")
    episode.commit()

    result = statuses(checks(episode, setup))
    assert [result[k] for k in ("Key facts", "Thumbnail hook", "Thumbnail stake", "Ticker line")] == ["NOTE"] * 4
    assert "FAIL" not in result.values()


def test_a_hidden_name_plate_is_a_note(episode, setup):
    _, _, served = setup
    (served / "broadcast/yea-or-nay/host").write_text("<div class=broadcast></div>")

    assert statuses(checks(episode, setup))["Your name on the lower third"] == "NOTE"


def test_too_little_free_disk_fails(episode, setup):
    status, detail = checks(episode, setup, min_free_gb=10 ** 9)["Free disk for takes"]

    assert status == "FAIL" and "GB free" in detail


def test_a_takes_folder_that_cannot_be_written_to_fails(episode, setup):
    _, takes, _ = setup
    takes.chmod(0o500)
    try:
        assert statuses(checks(episode, setup))["Takes folder"] == "FAIL"
    finally:
        takes.chmod(0o700)


def test_the_desk_checks_are_always_listed_for_the_host(episode, setup):
    yours = [name for name, (status, _) in checks(episode, setup).items() if status == "YOU"]

    assert any("Mic" in n for n in yours) and any("Camera" in n for n in yours) and any("documents" in n.lower() for n in yours)


def test_the_script_prints_each_check_and_exits_non_zero_when_one_fails(episode, setup, database_url):
    basic, takes, _ = setup
    (basic / "scenes/Yea or Nay.json").unlink()
    result = subprocess.run([sys.executable, "scripts/preflight.py", "--episode", "yon-001", "--obs-dir", str(basic), "--takes", str(takes)],
                            cwd=ROOT, capture_output=True, text=True, env={"SBM_DATABASE_URL": database_url, "PATH": "/usr/bin:/bin"})

    assert result.returncode != 0
    assert "FAIL" in result.stdout and "OBS collection" in result.stdout and "YOU" in result.stdout
