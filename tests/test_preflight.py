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
    from sbm_data import build, db, editorial

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO bill (id, body_id, session, identifier, title) VALUES ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A test bill')")
    con.commit()
    editorial.draft_episode(con, "yon-001", "yea-or-nay", "house", "us-119-hr-1", "A test episode", "Should the House pass H.R. 1?",
                            hook="A TEST HOOK", stake="A test stake", ticker="A test ticker")
    for segment in SEGMENTS:
        editorial.add_episode_source(con, "yon-001", segment, "GovInfo", f"Document for {segment}", "https://example.org/doc")
    editorial.add_episode_fact(con, "yon-001", "Bill Breakdown", "A test fact.", 2)
    db.add_source(con, "test-docs", "Test documents", "https://example.org")
    con.execute("INSERT INTO fetch_log (source_id, url, status, archive_path) VALUES ('test-docs', 'https://example.org/doc', 200, '/a/doc.pdf')")
    con.commit()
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
    lighthouse = served / "broadcast/lighthouse"
    lighthouse.mkdir()
    for page in ("offline", "light-up", "lamp-out", "lamp-lap", "lamp-source", "lamp-hold", "lamp-home", "beam-wipe"):
        (lighthouse / page).write_text("<div class=broadcast></div>")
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


def test_the_lighthouse_scenes_belong_to_no_episode_so_a_collection_made_for_this_one_passes(episode, setup):
    status, detail = checks(episode, setup)["OBS collection"]

    assert (status, detail) == ("PASS", "'Yea or Nay', for yon-001")


def test_a_lighthouse_page_that_does_not_load_fails_naming_it(episode, setup):
    _, _, served = setup
    (served / "broadcast/lighthouse/lamp-out").unlink()

    status, detail = checks(episode, setup)["Graphics load from the site"]
    assert status == "FAIL" and "Lighthouse · lamp-out" in detail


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


SWITCHED = ("12:00:01.000: Switched to profile 'Shining Beacon 4K' (Shining Beacon 4K)\n"
            "12:00:02.000: Switched to scene collection 'Yea or Nay' (Yea or Nay.json)\n")
MIC = "Focusrite:Scarlett 4i4 USB:SERIAL0001:1,2"
WAITING = f"12:00:00.500: coreaudio: failed to find device uid: AppleUSBAudioEngine:{MIC}, waiting for connection\n"
CONNECTED = "12:00:00.500: coreaudio: Device 'Scarlett 4i4 USB' [48000 Hz] initialized\n"
BOT_CHECK = ("12:00:03.000: [obs-browser: 'Document · Bill Breakdown'] Error: %c%d font-size:0;color:transparent NaN "
             "(https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/g/orchestrate:1)\n")


def running(setup, log, user_ini=None):
    basic, _, _ = setup
    logs = basic.parent / "logs"
    logs.mkdir(exist_ok=True)
    (logs / "2026-12-04 12-00-00.txt").write_text(log, encoding="utf-8")
    if user_ini:
        (basic.parent / "user.ini").write_text(user_ini)


UNTITLED = "[Basic]\nProfile=Untitled\nSceneCollection=Untitled\n"


def test_while_obs_runs_the_selection_comes_from_its_log_not_the_saved_settings(episode, setup):
    running(setup, CONNECTED + SWITCHED, UNTITLED)

    status, detail = checks(episode, setup, obs_running=True)["Selected in OBS"]
    assert status == "PASS" and "Yea or Nay" in detail and "Shining Beacon 4K" in detail


def test_while_obs_runs_with_another_collection_picked_last_it_fails(episode, setup):
    running(setup, CONNECTED + SWITCHED + "12:05:00.000: Switched to scene collection 'Untitled' (Untitled.json)\n")

    status, detail = checks(episode, setup, obs_running=True)["Selected in OBS"]
    assert status == "FAIL" and "Untitled" in detail


def test_while_obs_runs_unswitched_it_has_what_it_started_with_from_the_saved_settings(episode, setup):
    running(setup, CONNECTED, UNTITLED)

    status, detail = checks(episode, setup, obs_running=True)["Selected in OBS"]
    assert status == "FAIL" and "Untitled" in detail


def test_a_microphone_obs_is_waiting_for_fails_naming_it_but_never_its_serial(episode, setup):
    running(setup, WAITING + SWITCHED)

    status, detail = checks(episode, setup, obs_running=True)["Microphone connected"]
    assert status == "FAIL" and "Scarlett 4i4 USB" in detail and "SERIAL0001" not in detail


def test_a_microphone_plugged_in_later_in_the_session_passes(episode, setup):
    running(setup, WAITING + SWITCHED + CONNECTED.replace("12:00:00.500", "12:10:00.000"))

    assert checks(episode, setup, obs_running=True)["Microphone connected"][0] == "PASS"


def test_a_document_that_met_a_bot_check_fails_naming_its_source(episode, setup):
    running(setup, CONNECTED + SWITCHED + BOT_CHECK)

    status, detail = checks(episode, setup, obs_running=True)["No bot checks on documents"]
    assert status == "FAIL" and "Document · Bill Breakdown" in detail


def test_only_the_newest_log_is_read(episode, setup):
    import os

    basic, _, _ = setup
    running(setup, CONNECTED + SWITCHED)
    old = basic.parent / "logs/2026-12-03 09-00-00.txt"
    old.write_text(WAITING + BOT_CHECK, encoding="utf-8")
    os.utime(old, (1, 1))

    result = statuses(checks(episode, setup, obs_running=True))
    assert result["Microphone connected"] == "PASS" and result["No bot checks on documents"] == "PASS"


def test_a_ready_session_with_obs_running_passes_every_check_a_machine_can_make(episode, setup):
    running(setup, CONNECTED + SWITCHED)

    result = statuses(checks(episode, setup, obs_running=True))
    assert set(result.values()) == {"PASS", "YOU"}


def test_with_obs_closed_its_log_is_not_read(episode, setup):
    running(setup, WAITING + SWITCHED + BOT_CHECK, UNTITLED)

    result = statuses(checks(episode, setup, obs_running=False))
    assert result["Selected in OBS"] == "NOTE"
    assert "Microphone connected" not in result and "No bot checks on documents" not in result


def test_obs_own_folder_is_named_once_for_every_script():
    from pathlib import Path

    from sbm_data import obs

    assert obs.OBS_DIR == Path.home() / "Library/Application Support/obs-studio/basic"
    for script in ("scripts/obs_setup.py", "scripts/preflight.py"):
        assert "Library/Application Support/obs-studio" not in (ROOT / script).read_text()


def test_graphics_served_by_the_development_server_fail_because_its_badge_would_be_on_air(episode, setup):
    _, _, served = setup
    (served / "broadcast/yea-or-nay/desk").write_text(
        '<div class=broadcast></div><script src="/_next/static/chunks/%5Bturbopack%5D_browser_dev_hmr-client_hmr-client_ts_0fb9._.js">'
        '</script>')

    status, detail = checks(episode, setup)["Graphics from a production build"]
    assert status == "FAIL" and "development server" in detail and "npm run broadcast" in detail
    assert "Desk graphic · Bill Breakdown" in detail


def test_graphics_from_a_production_build_pass(episode, setup):
    assert checks(episode, setup)["Graphics from a production build"][0] == "PASS"


def test_a_segment_whose_documents_have_no_saved_copy_fails_naming_it(episode, setup):
    from sbm_data import editorial

    episode.execute("DELETE FROM episode_source WHERE segment = 'The Ledger'")
    editorial.add_episode_source(episode, "yon-001", "The Ledger", "Congressional Budget Office", "Cost estimate", "https://example.org/cbo")

    status, detail = checks(episode, setup)["Documents saved"]
    assert status == "FAIL" and "The Ledger" in detail and "Bill Breakdown" not in detail


def test_documents_all_saved_pass(episode, setup):
    assert checks(episode, setup)["Documents saved"][0] == "PASS"
