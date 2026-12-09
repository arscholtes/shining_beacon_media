"""The Yea or Nay scene collection and the 4K profile written into OBS (sbm_data/obs.py), built from the collection and
profile already there, which are never changed."""
import configparser
import hashlib
import json
import shutil
import subprocess
import sys

import pytest

from conftest import FIXTURES, ROOT, ROSTER, SOURCES

OBS = FIXTURES / "obs"
SEGMENTS = ["The Question", "Bill Breakdown", "The Ledger", "For & Against", "Where They Stand", "Your Call"]
SITE = "http://localhost:3213"


def built(documents=None):
    from sbm_data import obs

    template = json.loads((OBS / "Untitled.json").read_text())
    return obs.collection(template, "yon-001", SEGMENTS, {"Bill Breakdown": "https://example.org/text"} if documents is None else documents, SITE)


def scene(collection, name):
    return next(s for s in collection["sources"] if s["id"] == "scene" and s["name"] == name)["settings"]["items"]


def source(collection, name):
    return next(s for s in collection["sources"] if s["name"] == name)


LIGHTHOUSE = {
    "Offline": "offline",
    "Before · 1 Lighting up": "light-up",
    "Before · 2 Out to the desk": "lamp-out",
    "After · Home": "lamp-home",
    "Any time · One lap": "lamp-lap",
    "At the desk · Shows its source": "lamp-source",
    "At the desk · Shutters": "lamp-hold",
    "Between scenes · Beam wipe": "beam-wipe",
}


def test_the_collection_runs_the_lighthouse_into_the_desk_then_the_open_a_host_and_a_desk_for_each_segment_and_the_end_then_home():
    order = [s["name"] for s in built()["scene_order"]]

    assert order == ["Offline", "Before · 1 Lighting up", "Before · 2 Out to the desk",
                     "Open", *[f"{kind} · {segment}" for segment in SEGMENTS for kind in ("Host", "Desk")], "End",
                     "After · Home", "Any time · One lap", "At the desk · Shows its source", "At the desk · Shutters", "Between scenes · Beam wipe"]


def test_obs_opens_on_lighting_up():
    c = built()

    assert c["current_scene"] == c["current_program_scene"] == "Before · 1 Lighting up"


def test_each_lighthouse_scene_is_one_4k_browser_source_showing_its_page_at_double_scale():
    c = built()
    for name, page in LIGHTHOUSE.items():
        (item,) = scene(c, name)
        graphic = source(c, item["name"])

        assert graphic["id"] == "browser_source"
        assert (graphic["settings"]["width"], graphic["settings"]["height"]) == (3840, 2160)
        assert graphic["settings"]["url"] == f"{SITE}/broadcast/lighthouse/{page}?scale=2"


def test_a_move_plays_from_the_top_each_time_its_scene_is_cut_to_and_offline_runs_on_without_restarting():
    c = built()
    restarts = {name: source(c, scene(c, name)[0]["name"])["settings"]["restart_when_active"] for name in LIGHTHOUSE}

    assert restarts == {name: name != "Offline" for name in LIGHTHOUSE}


def test_every_move_on_the_canvas_has_a_scene():
    moves = json.loads((ROOT / "web/lib/lighthouse-moves.json").read_text())["moves"]

    assert {m["id"].replace(".", "-") for m in moves} == set(LIGHTHOUSE.values()) - {"offline"}


def test_every_graphic_is_a_4k_browser_source_on_its_scene_page_with_the_episode_the_segment_and_double_scale():
    c = built()
    graphic = source(c, "Host graphic · Bill Breakdown")

    assert graphic["id"] == "browser_source"
    assert graphic["settings"]["width"] == 3840 and graphic["settings"]["height"] == 2160
    assert graphic["settings"]["url"] == f"{SITE}/broadcast/yea-or-nay/host?episode=yon-001&segment=Bill+Breakdown&scale=2"
    assert source(c, "Open graphic")["settings"]["url"] == f"{SITE}/broadcast/yea-or-nay/open?episode=yon-001&scale=2"


def test_the_camera_and_the_microphone_are_the_ones_already_set_up():
    template = json.loads((OBS / "Untitled.json").read_text())
    camera = next(s for s in template["sources"] if s["id"] == "macos-avcapture-fast")
    c = built()

    assert source(c, camera["name"])["settings"] == camera["settings"]
    assert c["AuxAudioDevice1"] == template["AuxAudioDevice1"]


def test_a_host_scene_puts_its_overlay_above_the_full_frame_camera():
    c = built()
    camera, overlay = scene(c, "Host · Bill Breakdown")

    assert camera["name"] == "Capture Card Device" and overlay["name"] == "Host graphic · Bill Breakdown"
    assert camera["bounds"] == {"x": 3840.0, "y": 2160.0}


def test_a_desk_scene_puts_the_document_and_the_camera_in_the_desks_boxes_above_its_graphic():
    c = built()
    desk, document, camera = scene(c, "Desk · Bill Breakdown")

    assert desk["name"] == "Desk graphic · Bill Breakdown"
    assert (document["pos"], document["bounds"]) == ({"x": 128.0, "y": 392.0}, {"x": 2560.0, "y": 1440.0})
    assert source(c, document["name"])["settings"]["url"] == "https://example.org/text"
    assert (camera["pos"], camera["bounds"]) == ({"x": 2768.0, "y": 392.0}, {"x": 944.0, "y": 708.0})
    assert (camera["crop_left"], camera["crop_right"]) == (240, 240)


def test_a_desk_scene_for_a_segment_with_no_document_has_no_document_layer():
    assert [item["name"] for item in scene(built({}), "Desk · The Ledger")] == ["Desk graphic · The Ledger", "Capture Card Device"]


def test_the_collection_is_drawn_on_a_4k_canvas_with_matching_relative_positions():
    c = built()
    document = scene(c, "Desk · Bill Breakdown")[1]

    assert c["resolution"] == {"x": 3840, "y": 2160} and c["name"] == "Yea or Nay"
    assert document["pos_rel"] == pytest.approx({"x": (128 - 1920) / 1080, "y": (392 - 1080) / 1080})
    assert document["bounds_rel"] == pytest.approx({"x": 2560 / 1080, "y": 1440 / 1080})


def test_the_profile_is_4k_at_30_frames_recording_with_the_macs_hevc_encoder_into_the_takes_folder():
    from sbm_data import obs

    ini = configparser.ConfigParser(strict=False, interpolation=None)
    ini.optionxform = str
    ini.read_string(obs.profile((OBS / "basic.ini").read_text(), "/tmp/takes"))

    assert [ini["Video"][k] for k in ("BaseCX", "BaseCY", "OutputCX", "OutputCY", "FPSCommon")] == ["3840", "2160", "3840", "2160", "30"]
    assert (ini["SimpleOutput"]["RecEncoder"], ini["SimpleOutput"]["RecQuality"], ini["SimpleOutput"]["FilePath"]) == ("apple_hevc", "HQ", "/tmp/takes")
    assert ini["Output"]["Mode"] == "Simple"


def obs_folder(tmp_path):
    (tmp_path / "scenes").mkdir()
    (tmp_path / "profiles/Untitled").mkdir(parents=True)
    shutil.copy(OBS / "Untitled.json", tmp_path / "scenes/Untitled.json")
    shutil.copy(OBS / "basic.ini", tmp_path / "profiles/Untitled/basic.ini")
    return tmp_path


def fingerprints(folder):
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in (folder / "scenes/Untitled.json", folder / "profiles/Untitled/basic.ini")}


def test_writing_adds_the_collection_and_profile_and_changes_nothing_else(tmp_path):
    from sbm_data import obs

    folder = obs_folder(tmp_path)
    before = fingerprints(folder)
    obs.write(folder, built(), obs.profile((OBS / "basic.ini").read_text(), "/tmp/takes"), obs_running=False)

    assert fingerprints(folder) == before
    assert json.loads((folder / "scenes/Yea or Nay.json").read_text())["name"] == "Yea or Nay"
    assert (folder / "profiles/Shining Beacon 4K/basic.ini").exists()


def test_writing_is_refused_while_obs_is_running(tmp_path):
    from sbm_data import obs

    folder = obs_folder(tmp_path)
    with pytest.raises(RuntimeError, match="OBS is running"):
        obs.write(folder, built(), "", obs_running=True)
    assert not (folder / "scenes/Yea or Nay.json").exists()


def test_a_second_run_replaces_its_own_collection_after_keeping_a_copy(tmp_path):
    from sbm_data import obs

    folder = obs_folder(tmp_path)
    for _ in range(2):
        obs.write(folder, built(), obs.profile((OBS / "basic.ini").read_text(), "/tmp/takes"), obs_running=False)

    assert len(list((folder / "scenes").glob("Yea or Nay.json.bak-*"))) == 1


@pytest.fixture
def episode(con):
    from sbm_data import build, db, editorial

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO bill (id, body_id, session, identifier, title) VALUES ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A test bill')")
    con.commit()
    editorial.draft_episode(con, "yon-001", "yea-or-nay", "house", "us-119-hr-1", "A test episode", "Should the House pass H.R. 1?")
    editorial.add_episode_source(con, "yon-001", "Bill Breakdown", "GovInfo", "Bill text", "https://example.org/text")
    db.add_source(con, "test-docs", "Test documents", "https://example.org")
    con.execute("INSERT INTO fetch_log (source_id, url, status, archive_path) VALUES ('test-docs', 'https://example.org/text', 200, '/a/text.pdf')")
    con.commit()
    return con


def test_the_setup_script_writes_the_episodes_collection_into_the_folder_it_is_given(episode, database_url, tmp_path):
    folder = obs_folder(tmp_path)
    result = subprocess.run([sys.executable, "scripts/obs_setup.py", "--episode", "yon-001", "--obs-dir", str(folder),
                             "--takes", str(tmp_path / "takes")], cwd=ROOT, capture_output=True, text=True,
                            env={"SBM_DATABASE_URL": database_url, "PATH": "/usr/bin:/bin"})

    assert result.returncode == 0, result.stderr
    written = json.loads((folder / "scenes/Yea or Nay.json").read_text())
    assert source(written, "Document · Bill Breakdown")["settings"]["url"] == (
        "http://localhost:3213/broadcast/yea-or-nay/document?episode=yon-001&segment=Bill+Breakdown")


def test_obs_counts_as_running_whatever_the_case_of_its_process_name(tmp_path):
    import subprocess, time
    from sbm_data import obs

    link = tmp_path / "SbmTestProc"
    link.symlink_to("/bin/sleep")
    process = subprocess.Popen([str(link), "30"])
    try:
        time.sleep(0.5)
        assert obs.running("sbmtestproc")
    finally:
        process.kill()
        process.wait()
    assert not obs.running("sbmtestproc")


def test_each_desk_with_a_saved_document_loads_it_from_our_own_site(con):
    from sbm_data import build, db, editorial, obs

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO bill (id, body_id, session, identifier, title) VALUES ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A test bill')")
    editorial.draft_episode(con, "yon-001", "yea-or-nay", "house", "us-119-hr-1", "A test episode", "Should the House pass H.R. 1?")
    editorial.add_episode_source(con, "yon-001", "Bill Breakdown", "GovInfo", "Bill text", "https://example.org/text")
    editorial.add_episode_source(con, "yon-001", "The Ledger", "Congressional Budget Office", "Cost estimate", "https://example.org/cbo")
    db.add_source(con, "test-docs", "Test documents", "https://example.org")
    con.execute("INSERT INTO fetch_log (source_id, url, status, archive_path) VALUES ('test-docs', 'https://example.org/text', 200, '/a/text.pdf')")

    segments, documents = obs.episode_inputs(con, "yon-001", SITE)
    assert segments == SEGMENTS
    assert documents == {"Bill Breakdown": f"{SITE}/broadcast/yea-or-nay/document?episode=yon-001&segment=Bill+Breakdown"}
