"""The design wiki: every board on the design canvases gets a line, its picture and its place on the canvas."""
import shutil
import subprocess
import sys

from conftest import FIXTURES, ROOT
from sbm_data import design_wiki

CANVASES = FIXTURES / "design_wiki" / "canvases"

BRIEF = """| Route | Artboard | Notes |
|---|---|---|
| `/` (signed out) | Main | floor-status ticker |
| `/votes/:id` | (none yet) | one decided roll call |
| `/white-house/actions/:id` | ExecAction | |
| `/watch` · `/watch/:id` | Watch · Episode | Yea or Nay series by branch |
| `/wiki` · `/wiki/:slug` | Wiki · WikiArticle | **The Congressional Wiki** |
| `/explainers` | Explainers | course + glossary |
| mobile | Mobile, MobileFloor | bottom tabs |
"""

ROUTES = """export const SITE_MAP: [pattern: string, title: string, status: Status][] = [
  ["/", "Front page", "built"],
  ["/white-house/actions/:id", "Executive action", "planned"],
  ["/explainers", "Explainers", "built"],
  ["/wiki", "Congressional Wiki", "built"],
  ["/wiki/:slug", "Wiki entry", "built"],
];
"""


def wiki(tmp_path):
    """A copy of the fixture canvases in a wiki folder of its own, with the pages written."""
    shutil.copytree(CANVASES, tmp_path / "canvases")
    design_wiki.write(tmp_path, BRIEF, ROUTES)
    return tmp_path


def test_each_canvas_page_gets_a_wiki_page_with_every_board_on_it(tmp_path):
    folder = wiki(tmp_path)
    ref = (folder / "Design-web-ref.md").read_text()
    assert ref.startswith("# Website: Wiki, explainers, about\n")
    for title in ("Congressional Wiki — home", "Congressional Wiki — article", "Explainers & glossary"):
        assert f"### {title}\n" in ref
    assert "Lighthouse" not in ref
    assert "### Lighthouse: seven show moves in the full frame" in (folder / "Design-bx.md").read_text()


def test_boards_sit_under_the_canvas_title_above_their_row_in_reading_order(tmp_path):
    ref = (wiki(tmp_path) / "Design-web-ref.md").read_text()
    order = [ref.index(text) for text in (
        "## The Congressional Wiki: home, an article, the seal", "### Congressional Wiki — home", "### Congressional Wiki — article",
        "## Explainers, about and standards", "### Explainers & glossary")]
    assert order == sorted(order)


def test_a_canvas_title_with_no_board_under_it_is_left_out(tmp_path):
    ref = (wiki(tmp_path) / "Design-web-ref.md").read_text()
    assert "Election season: the elections archive" not in ref


def test_a_board_shows_its_picture_and_links_its_place_on_the_canvas(tmp_path):
    ref = (wiki(tmp_path) / "Design-web-ref.md").read_text()
    assert "![Congressional Wiki — home](images/website/Wiki.png)" in ref
    assert "[On the canvas](https://claude.ai/artifact/62XmwwQSMLQFDmrTDRPVau#artboard-WikiArticle)" in ref
    assert "`WikiArticle.dc.html` · 1440 × 4438" in ref


def test_a_board_the_site_has_built_links_the_live_page(tmp_path):
    ref = (wiki(tmp_path) / "Design-web-ref.md").read_text()
    assert "Built: [`/wiki`](https://shiningbeaconmedia.com/wiki)" in ref
    assert "Built: `/wiki/:slug`" in ref


def test_a_board_whose_page_is_planned_says_it_is_not_built_yet(tmp_path):
    wh = (wiki(tmp_path) / "Design-web-wh.md").read_text()
    assert "Not built yet: `/white-house/actions/:id` is planned." in wh


def test_a_page_taken_from_the_live_site_appears_beside_its_design(tmp_path):
    folder = wiki(tmp_path)
    (folder / "images" / "site").mkdir(parents=True)
    (folder / "images" / "site" / "wiki.png").write_bytes(b"\x89PNG")
    design_wiki.write(folder, BRIEF, ROUTES)
    ref = (folder / "Design-web-ref.md").read_text()
    assert "![`/wiki` as built](images/site/wiki.png)" in ref
    assert "images/site/explainers.png" not in ref


def test_the_route_table_pairs_each_artboard_with_its_own_route():
    routes = design_wiki.artboard_routes(BRIEF)
    assert routes["Watch"] == ["/watch"]
    assert routes["Episode"] == ["/watch/:id"]
    assert routes["Main"] == ["/"]
    assert "(none yet)" not in routes
    assert "Mobile" not in routes


def test_the_site_map_gives_each_route_its_status():
    assert design_wiki.route_status(ROUTES) == {
        "/": "built", "/white-house/actions/:id": "planned", "/explainers": "built", "/wiki": "built", "/wiki/:slug": "built"}


def test_a_canvas_kept_as_one_page_carries_its_sticky_notes(tmp_path):
    logo = (wiki(tmp_path) / "Design-Logo-and-Channel-Art.md").read_text()
    assert logo.startswith("# Beacon — Logo & Channel Art\n")
    assert "> YouTube specs: profile icon 800×800" in logo
    for title in ("Profile icon / logo mark — 800×800", "Logo lockup — mark + wordmark", "Video watermark — 150×150", "YouTube banner — 2560×1440"):
        assert f"## {title}\n" in logo
    assert "![YouTube banner — 2560×1440](images/logo/Banner.png)" in logo


def test_the_index_lists_every_canvas_page_and_the_files_in_the_canvas_folders(tmp_path):
    index = (wiki(tmp_path) / "Designs.md").read_text()
    assert "[Website: Wiki, explainers, about](Design-web-ref.md) · 3 boards" in index
    assert "[Broadcast: system and 3D](Design-bx.md) · 1 board" in index
    assert "[Beacon — Logo & Channel Art](Design-Logo-and-Channel-Art.md) · 4 boards" in index
    assert "[coanchor/voice.json](canvases/website/coanchor/voice.json)" in index


def test_every_board_without_a_picture_is_reported(tmp_path):
    folder = wiki(tmp_path)
    assert len(design_wiki.missing_pictures(folder)) == 9
    (folder / "images" / "website").mkdir(parents=True)
    (folder / "images" / "website" / "Wiki.png").write_bytes(b"\x89PNG")
    missing = design_wiki.missing_pictures(folder)
    assert len(missing) == 8
    assert "images/website/Wiki.png" not in missing


def test_writing_again_changes_nothing(tmp_path):
    folder = wiki(tmp_path)
    assert design_wiki.write(folder, BRIEF, ROUTES) == []


def test_the_wiki_in_the_repo_matches_its_canvas_snapshots():
    wiki_folder = ROOT / "docs" / "wiki"
    brief = (ROOT / "docs" / "BUILD_BRIEF.md").read_text()
    routes = (ROOT / "web" / "lib" / "routes.ts").read_text()
    assert design_wiki.write(wiki_folder, brief, routes, dry_run=True) == []


def test_the_check_command_names_each_missing_picture_and_fails(tmp_path):
    folder = wiki(tmp_path)
    result = subprocess.run([sys.executable, "scripts/design_wiki.py", "check", "--wiki", str(folder)], cwd=ROOT, capture_output=True, text=True)
    assert result.returncode == 1
    assert "images/website/Wiki.png" in result.stdout
    assert "9 boards have no picture" in result.stdout


def test_only_the_canvas_the_site_is_built_from_is_matched_to_its_routes(tmp_path):
    logo = (wiki(tmp_path) / "Design-Logo-and-Channel-Art.md").read_text()
    assert "### Profile icon" not in logo and "## Profile icon / logo mark — 800×800" in logo
    assert "Built:" not in logo
