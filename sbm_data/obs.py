"""The Yea or Nay scene collection, with the lighthouse scenes around the show, and the 4K profile for OBS, built from the collection and profile already in OBS and
written beside them, never over them. OBS reads a collection from <its folder>/scenes/<name>.json and a profile from
<its folder>/profiles/<name>/basic.ini."""
import configparser
import copy
import io
import json
import shutil
import subprocess
import uuid
from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode

COLLECTION, PROFILE = "Yea or Nay", "Shining Beacon 4K"
OBS_DIR = Path.home() / "Library/Application Support/obs-studio/basic"  # where OBS keeps its collections and profiles on a Mac
WIDTH, HEIGHT = 3840, 2160  # the 4K canvas; the graphics are drawn at 1920 by 1080 and doubled
DOCUMENT_BOX = ((128, 392), (2560, 1440))  # the desk board's document box (64, 196; 1280 by 720), doubled
CAMERA_BOX = ((2768, 392), (944, 708))  # the desk board's camera box (1384, 196; 472 by 354), doubled
CAMERA_CROP = 240  # from each side of a 1920 by 1080 camera, leaving the box's 4:3
ALIGN_TOP_LEFT, SCALE_INSIDE = 5, 2  # OBS's codes: top (4) plus left (1); scale to fit inside the bounds
CAMERA = "macos-avcapture-fast"  # the source id of a Mac camera in this OBS
BROWSER_CSS = "body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }"  # OBS's own default
DOCUMENT_CSS = BROWSER_CSS + " html { zoom: 2; }"  # a document page laid out at 1280 wide and drawn twice as sharp
# The lighthouse scenes and the page each shows, named for when the operator uses them: these before the show,
LIGHTHOUSE_BEFORE = [("Offline", "offline"), ("Before · 1 Lighting up", "light-up"), ("Before · 2 Out to the desk", "lamp-out")]
# and these after it or during it, where the lamp has to be for each.
LIGHTHOUSE_AFTER = [("After · Home", "lamp-home"), ("Any time · One lap", "lamp-lap"), ("At the desk · Shows its source", "lamp-source"),
                    ("At the desk · Shutters", "lamp-hold"), ("Between scenes · Beam wipe", "beam-wipe")]
OPENS_ON = "Before · 1 Lighting up"  # the scene OBS shows when it opens


def _browser(like, name, url, width=WIDTH, height=HEIGHT, css=BROWSER_CSS, restart=False):
    """Returns a browser source, its common fields taken from an existing source. restart: OBS reloads its page each time
    its scene goes live."""
    source = copy.deepcopy(like)
    source.update(name=name, uuid=str(uuid.uuid4()), id="browser_source", versioned_id="browser_source", hotkeys={}, private_settings={},
                  settings={"url": url, "width": width, "height": height, "fps": 30, "fps_custom": False, "css": css,
                            "reroute_audio": False, "shutdown": False, "restart_when_active": restart})
    return source


def _item(like, source, item_id, pos=(0, 0), bounds=(WIDTH, HEIGHT), crop=(0, 0)):
    """Returns a scene item placing source at pos, scaled to fit bounds, in both of the ways OBS reads a position."""
    half = HEIGHT / 2
    item = copy.deepcopy(like)
    item.update(name=source["name"], source_uuid=source["uuid"], id=item_id, visible=True, locked=False, rot=0.0,
                pos={"x": float(pos[0]), "y": float(pos[1])}, pos_rel={"x": (pos[0] - WIDTH / 2) / half, "y": (pos[1] - half) / half},
                scale={"x": 1.0, "y": 1.0}, scale_rel={"x": 1.0, "y": 1.0}, scale_ref={"x": float(WIDTH), "y": float(HEIGHT)},
                bounds={"x": float(bounds[0]), "y": float(bounds[1])}, bounds_rel={"x": bounds[0] / half, "y": bounds[1] / half},
                bounds_type=SCALE_INSIDE, bounds_align=0, bounds_crop=False, align=ALIGN_TOP_LEFT,
                crop_left=crop[0], crop_right=crop[1], crop_top=0, crop_bottom=0)
    return item


def collection(template, episode_id, segments, documents, site):
    """Returns the Yea or Nay collection for an episode: the lighthouse up to the desk, the open, a host and a desk scene
    for each segment and the end, then the lighthouse's moves for after and during the show. OBS opens on Lighting up.

    template: an existing collection, whose camera, microphone and field layout are kept. documents: segment -> the address
    of the document its desk shows. site: where the broadcast pages are served, e.g. http://localhost:3213.
    """
    camera = next(s for s in template["sources"] if s["id"] == CAMERA)
    item_like = next(i for s in template["sources"] if s["id"] == "scene" for i in s["settings"]["items"])
    scene_like = next(s for s in template["sources"] if s["id"] == "scene")
    sources, order = [copy.deepcopy(camera)], []

    def graphic(name, scene, **query):
        page = f"{site}/broadcast/yea-or-nay/{scene}?{urlencode({'episode': episode_id, **query, 'scale': 2})}"
        sources.append(_browser(camera, name, page))
        return sources[-1]

    def add_scene(name, layers):
        scene = copy.deepcopy(scene_like)
        items = [_item(item_like, layer[0], n, *layer[1:]) for n, layer in enumerate(layers, start=1)]
        scene.update(name=name, uuid=str(uuid.uuid4()), hotkeys={}, settings={"custom_size": False, "id_counter": len(items), "items": items})
        sources.append(scene)
        order.append(name)

    def lighthouse(scenes):
        for name, page in scenes:
            sources.append(_browser(camera, f"Lighthouse · {page}", f"{site}/broadcast/lighthouse/{page}?scale=2", restart=page != "offline"))
            add_scene(name, [(sources[-1],)])

    lighthouse(LIGHTHOUSE_BEFORE)
    add_scene("Open", [(graphic("Open graphic", "open"),)])
    for segment in segments:
        add_scene(f"Host · {segment}", [(camera,), (graphic(f"Host graphic · {segment}", "host", segment=segment),)])
        layers = [(graphic(f"Desk graphic · {segment}", "desk", segment=segment),)]
        if segment in documents:
            sources.append(_browser(camera, f"Document · {segment}", documents[segment], *DOCUMENT_BOX[1], css=DOCUMENT_CSS))
            layers.append((sources[-1], *DOCUMENT_BOX))
        layers.append((camera, *CAMERA_BOX, (CAMERA_CROP, CAMERA_CROP)))
        add_scene(f"Desk · {segment}", layers)
    add_scene("End", [(graphic("End graphic", "end"),)])
    lighthouse(LIGHTHOUSE_AFTER)

    built = copy.deepcopy(template)
    built.update(name=COLLECTION, sources=sources, scene_order=[{"name": n} for n in order], current_scene=OPENS_ON,
                 current_program_scene=OPENS_ON, resolution={"x": WIDTH, "y": HEIGHT}, groups=[], saved_projectors=[])
    return built


def profile(template_ini, takes):
    """Returns the 4K profile's basic.ini: the template's settings, with a 4K canvas at 30 frames and recording with the
    Mac's hardware HEVC encoder at the highest simple quality into takes."""
    ini = configparser.ConfigParser(strict=False, interpolation=None)
    ini.optionxform = str
    ini.read_string(template_ini)
    for section in ("General", "Video", "SimpleOutput"):
        if not ini.has_section(section):
            ini.add_section(section)
    ini["General"]["Name"] = PROFILE
    ini["Video"].update(BaseCX=str(WIDTH), BaseCY=str(HEIGHT), OutputCX=str(WIDTH), OutputCY=str(HEIGHT), FPSType="0", FPSCommon="30")
    ini["SimpleOutput"].update(RecEncoder="apple_hevc", RecQuality="HQ", FilePath=str(takes))  # apple_hevc: the name this OBS build gives the encoder
    out = io.StringIO()
    ini.write(out, space_around_delimiters=False)
    return out.getvalue()


def running(process="obs"):
    """Returns whether a process of that name runs, whatever its case: on a Mac, OBS runs as "OBS"."""
    return subprocess.run(["pgrep", "-ix", process], capture_output=True).returncode == 0


def write(obs_dir, built, profile_ini, obs_running):
    """Write the collection and the profile into the OBS folder obs_dir, keeping a copy of a collection this wrote before.

    Raises RuntimeError while OBS runs on this folder, since OBS writes its collections back when it quits."""
    if obs_running:
        raise RuntimeError("OBS is running: quit it first, or it writes its collections back over these when it quits")
    target = Path(obs_dir) / "scenes" / f"{COLLECTION}.json"
    if target.exists():
        shutil.copy2(target, target.with_name(f"{target.name}.bak-{datetime.now():%Y%m%d-%H%M%S}"))
    target.write_text(json.dumps(built, indent=4))
    folder = Path(obs_dir) / "profiles" / PROFILE
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "basic.ini").write_text(profile_ini)


def episode_inputs(con, episode_id, site):
    """Returns (the episode's segment names in rundown order, segment -> the address of its desk's document page on site).
    Only a segment with an on-air document (editorial.episode_document) has one; the page shows our saved copy."""
    segments = [r[0] for r in con.execute("""SELECT s.name FROM episode e JOIN show_segment s ON s.show_id = e.show_id
                                             WHERE e.media_id = %s ORDER BY s.position""", (episode_id,))]
    if not segments:
        raise ValueError(f"no episode {episode_id}")
    on_air = con.execute("SELECT segment FROM episode_document WHERE media_id = %s", (episode_id,))
    documents = {segment: f"{site}/broadcast/yea-or-nay/document?{urlencode({'episode': episode_id, 'segment': segment})}"
                 for (segment,) in on_air}
    return segments, documents
