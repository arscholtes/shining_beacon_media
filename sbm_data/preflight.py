"""The pre-flight checks before recording or going live (scripts/preflight.py): what a machine can check about OBS, the
site, the episode and the disk, and what only the host can check at the desk. It asks only this machine for pages; a
document on another site is for OBS to load, and one of the host's checks."""
import configparser
import json
import re
import shutil
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from .obs import COLLECTION, PROFILE

PASS, FAIL, NOTE, YOU = "PASS", "FAIL", "NOTE", "YOU"  # fine; blocks recording; worth knowing; only the host can check
MIN_FREE_GB = 50  # a 4K hardware-encoded take runs tens of GB an hour: an estimate until a real take measures it
LOCAL = ("localhost", "127.0.0.1")  # the only hosts these checks ask for a page
SWITCHED = re.compile(r"Switched to (profile|scene collection) '(.+)' \(")  # OBS's line when one is picked
WAITING = re.compile(r"coreaudio: failed to find device uid: (.+), waiting for connection")  # an audio device that is not plugged in
CONNECTED = re.compile(r"coreaudio: Device '(.+?)' \[\d+ Hz\] initialized")  # one that is
BOT_CHECK = re.compile(r"\[obs-browser: '(.+?)'\].*challenges\.cloudflare\.com")  # Cloudflare's bot check, the only one seen so far
DEV_SERVER = "hmr-client"  # in every page the development server sends: the script that reloads it on each edit
DESK = ["Mic level, with no clipping: record ten seconds on a Host scene and play it back",
        "Camera framing and light", "The documents load in their Desk scenes in OBS",
        "Overlays sit above the camera in the Host scenes"]  # what only the host can see


def _local_graphics(collection):
    """Returns (name, address) for every graphic the collection loads from this machine's site."""
    return [(s["name"], s["settings"]["url"]) for s in collection["sources"]
            if s["id"] == "browser_source" and urlsplit(s["settings"]["url"]).hostname in LOCAL]


def _get(url):
    """Returns (status, body) for a page on this machine; status is the error's text when there is no answer."""
    try:
        with urllib.request.urlopen(url, timeout=120) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, ""
    except urllib.error.URLError as error:
        return str(error.reason), ""


def _newest_log(obs_dir):
    """Returns the text of OBS's newest log: the session running now."""
    newest = max((Path(obs_dir).parent / "logs").glob("*.txt"), key=lambda path: path.stat().st_mtime)
    return newest.read_text(encoding="utf-8", errors="replace")


def _session(log):
    """Returns the checks on OBS's running session: a microphone it is waiting for, and documents behind a bot check."""
    devices = {}
    for line in log.splitlines():
        if waiting := WAITING.search(line):
            uid = waiting[1].split(":")
            devices[uid[2] if len(uid) > 3 else waiting[1]] = False  # a USB device's id is maker:name:serial:channels; its serial stays out
        elif connected := CONNECTED.search(line):
            devices[connected[1]] = True
    missing = [name for name, up in devices.items() if not up]
    found = [(FAIL, "Microphone connected", "OBS is waiting for " + ", ".join(missing) + ": check its cable and power") if missing
             else (PASS, "Microphone connected", ", ".join(devices)) if devices
             else (NOTE, "Microphone connected", "OBS's log names no audio device")]
    checked = sorted({match[1] for match in BOT_CHECK.finditer(log)})
    found.append((FAIL, "No bot checks on documents", "a bot check on " + ", ".join(checked) + ": show a copy that loads without one") if checked
                 else (PASS, "No bot checks on documents", "none in OBS's log this session"))
    return found


def _obs(obs_dir, episode_id, log):
    """Returns the OBS checks, and the collection when there is one. log is the running session's, or None when OBS is closed."""
    found, collection = [], None
    path = Path(obs_dir) / "scenes" / f"{COLLECTION}.json"
    if not path.exists():
        found.append((FAIL, "OBS collection", f"no '{COLLECTION}' collection: run scripts/obs_setup.py"))
    else:
        collection = json.loads(path.read_text())
        queries = [parse_qs(urlsplit(url).query) for _, url in _local_graphics(collection)]
        episodes = sorted({q["episode"][0] for q in queries if "episode" in q})
        found.append((PASS, "OBS collection", f"'{COLLECTION}', for {episode_id}") if episodes == [episode_id]
                     else (FAIL, "OBS collection", f"made for {', '.join(episodes)}, not {episode_id}: run scripts/obs_setup.py again"))
    found.append((PASS, "OBS profile", f"'{PROFILE}'") if (Path(obs_dir) / "profiles" / PROFILE / "basic.ini").exists()
                 else (FAIL, "OBS profile", f"no '{PROFILE}' profile: run scripts/obs_setup.py"))
    user = configparser.ConfigParser(strict=False, interpolation=None)
    user.read(Path(obs_dir).parent / "user.ini")
    basic = user["Basic"] if user.has_section("Basic") else {}
    selected = {"profile": basic.get("Profile", "?"), "scene collection": basic.get("SceneCollection", "?")}  # what OBS opens with; saved when it quits
    if log is None:
        found.append((NOTE, "Selected in OBS", f"profile '{selected['profile']}', collection '{selected['scene collection']}'"))
        return found, collection
    for kind, name in SWITCHED.findall(log):
        selected[kind] = name
    detail = f"profile '{selected['profile']}', collection '{selected['scene collection']}'"
    found.append((PASS, "Selected in OBS", detail) if selected == {"profile": PROFILE, "scene collection": COLLECTION}
                 else (FAIL, "Selected in OBS", f"{detail}: pick '{PROFILE}' and '{COLLECTION}' in OBS's menus"))
    return found + _session(log), collection


def _graphics(collection):
    """Returns the checks that every graphic loads, and that the host's name plate shows."""
    graphics = _local_graphics(collection)
    answers = {name: _get(url) for name, url in graphics}
    failing = [f"{name} ({status})" for name, (status, _) in answers.items() if status != 200]
    found = [(FAIL, "Graphics load from the site", "not loading: " + ", ".join(failing)) if failing
             else (PASS, "Graphics load from the site", f"{len(graphics)} of {len(graphics)} load")]
    dev = [name for name, (_, body) in answers.items() if DEV_SERVER in body]
    found.append((FAIL, "Graphics from a production build", "served by the development server, whose badge and error overlays "
                  "would be on air: " + (f"all {len(dev)}" if len(dev) == len(answers) else ", ".join(dev)) + ". Start the site with npm run broadcast") if dev
                 else (PASS, "Graphics from a production build", "no development server code in them"))
    host = next((body for name, (status, body) in answers.items() if name.startswith("Host graphic") and status == 200), None)
    if host is not None:
        found.append((PASS, "Your name on the lower third", "shown") if "HOST" in host
                     else (NOTE, "Your name on the lower third", "hidden: BROADCAST_HOST_NAME is not set on the site"))
    return found


def _episode(con, episode_id):
    """Returns the checks on the episode's record."""
    row = con.execute("""SELECT m.published, e.hook, e.stake, e.ticker, e.show_id FROM media_item m
                         JOIN episode e ON e.media_id = m.id WHERE m.id = %s""", (episode_id,)).fetchone()
    if row is None:
        return [(FAIL, "Episode", f"no episode {episode_id}: draft it with scripts/episodes.py")]
    published, hook, stake, ticker, show = row
    found = [(PASS, "Episode", f"{episode_id}, {'published ' + published if published else 'a draft'}")]
    bare = [r[0] for r in con.execute("""SELECT s.name FROM show_segment s WHERE s.show_id = %s AND NOT EXISTS
                                         (SELECT 1 FROM episode_source es WHERE es.media_id = %s AND es.segment = s.name)
                                         ORDER BY s.position""", (show, episode_id))]
    found.append((FAIL, "Every segment has a document", "none yet for: " + ", ".join(bare)) if bare
                 else (PASS, "Every segment has a document", "all of them"))
    unsaved = [r[0] for r in con.execute("""SELECT s.name FROM show_segment s WHERE s.show_id = %s
                                            AND EXISTS (SELECT 1 FROM episode_source es WHERE es.media_id = %s AND es.segment = s.name)
                                            AND NOT EXISTS (SELECT 1 FROM episode_document d WHERE d.media_id = %s AND d.segment = s.name)
                                            ORDER BY s.position""", (show, episode_id, episode_id))]
    found.append((FAIL, "Documents saved", "no saved copy for: " + ", ".join(unsaved) + ": OBS shows only our own copy") if unsaved
                 else (PASS, "Documents saved", "every document on air is our own copy"))
    facts = con.execute("SELECT count(*) FROM episode_fact WHERE media_id = %s", (episode_id,)).fetchone()[0]
    found.append((PASS, "Key facts", f"{facts}") if facts else (NOTE, "Key facts", "none: the Desk scenes' facts panel is empty"))
    for name, value in (("Thumbnail hook", hook), ("Thumbnail stake", stake), ("Ticker line", ticker)):
        found.append((PASS, name, value) if value else (NOTE, name, "empty"))
    return found


def _disk(takes, min_free_gb):
    """Returns the checks on the takes folder and the free space where it is."""
    takes = Path(takes)
    free = shutil.disk_usage(takes if takes.exists() else takes.parent).free / 1e9
    found = [(FAIL, "Free disk for takes", f"{free:.0f} GB free, at least {min_free_gb} GB needed") if free < min_free_gb
             else (PASS, "Free disk for takes", f"{free:.0f} GB free")]
    try:
        with tempfile.NamedTemporaryFile(dir=takes):
            pass
        found.append((PASS, "Takes folder", str(takes)))
    except OSError as error:
        found.append((FAIL, "Takes folder", f"{takes}: {error.strerror}"))
    return found


def run(con, obs_dir, takes, episode_id, obs_running=False, min_free_gb=MIN_FREE_GB):
    """Returns every check as (PASS, FAIL, NOTE or YOU, name, detail), in the order they are printed. While OBS runs on
    obs_dir, its newest log is read too."""
    found, collection = _obs(obs_dir, episode_id, _newest_log(obs_dir) if obs_running else None)
    if collection is not None:
        found += _graphics(collection)
    found += _episode(con, episode_id) + _disk(takes, min_free_gb)
    return found + [(YOU, name, "") for name in DESK]
