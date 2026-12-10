"""The design wiki (docs/wiki/): a page for each page of the Claude Design canvases, with every board on it, its picture,
its place on the canvas and whether the site has built it. Written from the canvas snapshots in docs/wiki/canvases/."""
import json
import re
from pathlib import Path

LIVE = "https://shiningbeaconmedia.com"
INDEX = "Designs.md"
ROW_TITLE = "title1"
BRIEF_ROW = re.compile(r"^\|(?P<routes>[^|]*)\|(?P<boards>[^|]*)\|")
ROUTE = re.compile(r"`(/[^`]*)`")
SITE_MAP_LINE = re.compile(r'^\s*\["(?P<route>/[^"]*)",\s*"[^"]*",\s*"(?P<status>built|planned)"\]')


def artboard_routes(brief):
    """@return [dict[str, list[str]]] each artboard named in BUILD_BRIEF.md's site map, with the routes that use it"""
    found = {}
    for line in brief.splitlines():
        row = BRIEF_ROW.match(line)
        if not row:
            continue
        routes = ROUTE.findall(row["routes"])
        boards = [b.strip() for b in row["boards"].split("·") if b.strip()]
        if not routes or not boards or boards[0].startswith("("):
            continue
        pairs = zip(routes, boards) if len(routes) == len(boards) else ((r, b) for b in boards for r in routes)
        for route, board in pairs:
            found.setdefault(board, []).append(route)
    return found


def route_status(routes_ts):
    """@return [dict[str, str]] each route in web/lib/routes.ts's SITE_MAP with "built" or "planned\""""
    return {m["route"]: m["status"] for m in map(SITE_MAP_LINE.match, routes_ts.splitlines()) if m}


def missing_pictures(folder):
    """@return [list[str]] the picture path, relative to the wiki folder, of every board that has none yet"""
    return [path for canvas in _canvases(folder) for board in _boards(canvas) if not (folder / (path := _picture(canvas, board))).exists()]


def write(folder, brief, routes_ts, dry_run=False):
    """Writes every design page and the index into the wiki folder, and removes design pages no canvas page has any more.
    @return [list[str]] the file names that changed, or with dry_run, that would change; nothing is written then"""
    pages = _pages(folder, artboard_routes(brief), route_status(routes_ts))
    changed = [name for name, text in pages.items() if not (folder / name).exists() or (folder / name).read_text() != text]
    stale = sorted(p.name for p in folder.glob("Design-*.md") if p.name not in pages)
    if not dry_run:
        for name in changed:
            (folder / name).write_text(pages[name])
        for name in stale:
            (folder / name).unlink()
    return changed + stale


def _canvases(folder):
    """@return [list[dict]] each canvas's manifest entry with its snapshot under "snapshot", in the manifest's order"""
    root = folder / "canvases"
    return [{**entry, "snapshot": json.loads((root / entry["key"] / "canvas.json").read_text())}
            for entry in json.loads((root / "canvases.json").read_text())]


def _boards(canvas, page_id=...):
    """@return [list[dict]] the canvas's boards, or one page's, in reading order, each with its file name under "file\""""
    snap = canvas["snapshot"]
    first = snap["pages"][0]["id"] if snap.get("pages") else None
    boards = [{**b, "file": f} for f, b in snap["boards"].items() if page_id is ... or b.get("page", first) == page_id]
    return sorted(boards, key=lambda b: (b["y"], b["x"]))


def _picture(canvas, board):
    """@return [str] where the board's picture sits, relative to the wiki folder"""
    return f"images/{canvas['key']}/{board['file'].removesuffix('.dc.html')}.png"


def _notes(canvas, page_id):
    """@return [tuple[list[dict], list[str]]] the page's row titles, and the text of its sticky notes in reading order"""
    snap = canvas["snapshot"]
    first = snap["pages"][0]["id"] if snap.get("pages") else None
    notes = sorted((n for n in snap.get("notes", {}).values() if n.get("page", first) == page_id and n.get("text")), key=lambda n: (n["y"], n["x"]))
    return [n for n in notes if n.get("kind") == ROW_TITLE], [n["text"] for n in notes if "kind" not in n]


def _groups(boards, titles):
    """@return [list[tuple[str | None, list[dict]]]] the boards gathered under the row title above each, in reading order"""
    def title_of(board):
        above = [t for t in titles if t["y"] <= board["y"] and t["x"] <= board["x"] < t["x"] + t.get("maxW", float("inf"))]
        return max(above, key=lambda t: t["y"]) if above else None
    groups = {}
    for board in sorted(boards, key=lambda b: ((t := title_of(b)) and t["y"] or float("-inf"), b["y"], b["x"])):
        groups.setdefault((title_of(board) or {}).get("text"), []).append(board)
    return list(groups.items())


def _board_markdown(canvas, board, level, folder, routes, statuses):
    """@return [str] one board: its heading, picture, file, size, canvas link, and what the site has built of it"""
    title = board.get("title") or board["file"]
    anchor = re.sub(r"[^A-Za-z0-9_-]", "-", board["file"].removesuffix(".dc.html"))
    lines = [f"{'#' * level} {title}", "", f"![{title}]({_picture(canvas, board)})", "",
             f"`{board['file']}` · {board['w']} × {board['h']} · [On the canvas]({canvas['url']}#artboard-{anchor})"]
    for route in routes.get(board["file"].removesuffix(".dc.html"), []) if canvas.get("site") else []:
        status = statuses.get(route, statuses.get(route + "*"))
        if status == "built":
            lines += ["", f"Built: [`{route}`]({LIVE}{route})" if ":" not in route else f"Built: `{route}`"]
            shot = f"images/site/{_slug(route)}.png"
            if (folder / shot).exists():
                lines += ["", f"![`{route}` as built]({shot})"]
        elif status == "planned":
            lines += ["", f"Not built yet: `{route}` is planned."]
        else:
            lines += ["", f"Route: `{route}`, which the site map does not list."]
    return "\n".join(lines) + "\n"


def _slug(route):
    """@return [str] a picture's file name for a route: "front-page" for /, else its words joined by hyphens"""
    return "front-page" if route == "/" else re.sub(r"[^a-z0-9]+", "-", route.lower()).strip("-")


def _section(canvas, page_id, level, folder, routes, statuses):
    """@return [str] one canvas page's stickies, row titles and boards, its row titles at the level given"""
    titles, stickies = _notes(canvas, page_id)
    parts = ["\n".join("> " + line if line else ">" for line in text.splitlines()) + "\n" for text in stickies]
    groups = _groups(_boards(canvas, page_id), titles)
    if len(groups) == 1 and groups[0][0] is None:
        return "\n".join(parts + [_board_markdown(canvas, b, level, folder, routes, statuses) for b in groups[0][1]])
    for title, boards in groups:
        parts.append(f"{'#' * level} {title or 'Other boards'}\n")
        parts += [_board_markdown(canvas, b, level + 1, folder, routes, statuses) for b in boards]
    return "\n".join(parts)


def _header(canvas, count, page_id=None):
    """@return [str] the line under a page's title: where it comes from and how many boards it holds"""
    link = canvas["url"] + (f"#page-{page_id}" if page_id else "")
    return (f"_From the [{canvas['snapshot']['title']}]({link}) canvas, snapshot `{canvas['version']}`, {_count(count)}. "
            f"Written by `scripts/design_wiki.py`; see [all designs]({INDEX})._\n")


def _count(n):
    """@return [str] "1 board" or "N boards\""""
    return f"{n} board" if n == 1 else f"{n} boards"


def _pages(folder, routes, statuses):
    """@return [dict[str, str]] every design page and the index, by file name"""
    pages, index = {}, ["# Designs", "",
                        "Every design for Shining Beacon, from the Claude Design canvases. Each page below holds one canvas page: every board "
                        "with its picture, a link to it on the canvas, and whether the site has built it. `scripts/design_wiki.py write` "
                        "writes these pages from the snapshots in `canvases/`, and `scripts/design_wiki.py check` lists boards with no picture.", ""]
    for canvas in _canvases(folder):
        snap = canvas["snapshot"]
        index += [f"## {snap['title']}", "", f"[Open the canvas]({canvas['url']}) · snapshot `{canvas['version']}` · {_count(len(snap['boards']))}", ""]
        if "page" in canvas:
            name = canvas["page"] + ".md"
            body = [f"# {snap['title']}", "", _header(canvas, len(snap["boards"]))]
            if snap.get("pages"):
                for page in snap["pages"]:
                    body += [f"## {page['name']}\n", _section(canvas, page["id"], 3, folder, routes, statuses)]
            else:
                body.append(_section(canvas, None, 2, folder, routes, statuses))
            pages[name] = "\n".join(body)
            index.append(f"- [{snap['title']}]({name}) · {_count(len(snap['boards']))}")
        else:
            for page in snap["pages"]:
                name, count = f"Design-{page['id']}.md", len(_boards(canvas, page["id"]))
                pages[name] = "\n".join([f"# {page['name']}", "", _header(canvas, count, page["id"]), _section(canvas, page["id"], 2, folder, routes, statuses)])
                index.append(f"- [{page['name']}]({name}) · {_count(count)}")
        extra = sorted(p for p in (folder / "canvases" / canvas["key"]).rglob("*") if p.is_file() and p.name != "canvas.json")
        if extra:
            index += ["", "Files in the canvas's folders:", ""]
            index += [f"- [{p.relative_to(folder / 'canvases' / canvas['key'])}]({p.relative_to(folder)})" for p in extra]
        index.append("")
    pages[INDEX] = "\n".join(index)
    return pages
