"""Tests of the site crawl: it reads the site map's patterns, follows our own links, and reports what is broken."""
import http.server
import threading

import pytest

ROUTES = """export const SITE_MAP: [pattern: string, title: string, status: Status][] = [
  ["/", "Front page", "built"],
  ["/sign-in", "Sign in", "built"],
  ["/you", "For you", "built"],
  ["/floor", "The Floor", "built"],
  ["/members/:id*", "Member", "built"],
  ["/bills/:id", "Bill", "built"],
  ["/votes/:id", "Roll call", "built"],
  ["/votes/:id/preview", "Vote preview", "planned"],
];"""


def page(body):
    """A page as the site serves one: 200, HTML."""
    return 200, {"Content-Type": "text/html; charset=utf-8"}, f"<!doctype html><html><body>{body}</body></html>"


@pytest.fixture
def site():
    """A local server answering each path from `pages`, a dict the test fills: path -> (status, headers, body).
    Returns (pages, base URL, the list of paths requested)."""
    pages, asked = {}, []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            asked.append(self.path)
            status, headers, body = pages.get(self.path, (404, {"Content-Type": "text/html"}, "<!doctype html><p>Not found</p>"))
            self.send_response(status)
            for name, value in headers.items():
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(body.encode())

        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield pages, f"http://127.0.0.1:{server.server_port}", asked
    server.shutdown()


def crawl(base, seeds, **options):
    from sbm_data import site_crawl

    return site_crawl.crawl(base, seeds, site_crawl.site_patterns(ROUTES), **options)


def kinds(result):
    """The (kind, path) of every finding, sorted."""
    return sorted((f["kind"], f["path"]) for f in result["findings"])


def test_the_site_maps_patterns_match_paths_as_the_site_does():
    from sbm_data import site_crawl

    patterns = site_crawl.site_patterns(ROUTES)

    assert site_crawl.pattern_of("/members/ocd-person/abc", patterns) == "/members/:id*"
    assert site_crawl.pattern_of("/bills/us-119-hr-1?x=1", patterns) == "/bills/:id"
    assert site_crawl.pattern_of("/bills/a/b", patterns) is None
    assert site_crawl.pattern_of("/votes/v1/preview", patterns) == "/votes/:id/preview"


def test_it_follows_our_links_and_reports_a_page_a_link_leads_to_that_is_not_found(site):
    pages, base, _ = site
    pages["/"] = page('<a href="/bills/a">A</a> <a href="/bills/gone">Gone</a>')
    pages["/bills/a"] = page("<h1>A</h1>")

    result = crawl(base, ["/"])

    assert sorted(p["path"] for p in result["pages"]) == ["/", "/bills/a", "/bills/gone"]
    assert [(f["kind"], f["path"], f["from"]) for f in result["findings"]] == [("not_found", "/bills/gone", "/")]


def test_a_server_error_is_reported(site):
    pages, base, _ = site
    pages["/"] = page('<a href="/votes/v1">V</a>')
    pages["/votes/v1"] = (500, {"Content-Type": "text/html"}, "<!doctype html><p>Internal Server Error</p>")

    assert kinds(crawl(base, ["/"])) == [("server_error", "/votes/v1")]


def test_it_follows_at_most_five_pages_of_one_pattern_unless_asked_to_go_deep(site):
    pages, base, _ = site
    pages["/"] = page(" ".join(f'<a href="/bills/b{n}">{n}</a>' for n in range(8)))
    for n in range(8):
        pages[f"/bills/b{n}"] = page(f"<h1>{n}</h1>")

    capped = crawl(base, ["/"], seed=1)
    deep = crawl(base, ["/"], deep=True)

    assert sum(p["pattern"] == "/bills/:id" for p in capped["pages"]) == 5
    assert sum(p["pattern"] == "/bills/:id" for p in deep["pages"]) == 8


def test_a_link_to_an_anchor_its_page_does_not_have_is_reported(site):
    pages, base, _ = site
    pages["/"] = page('<a href="/floor#votes">Votes</a> <a href="/floor#bills">Bills</a>')
    pages["/floor"] = page('<section id="bills"></section>')

    result = crawl(base, ["/"])

    assert [(f["kind"], f["path"], f["detail"]) for f in result["findings"]] == [("missing_anchor", "/floor", "#votes")]


def test_a_link_that_lands_on_a_not_built_yet_page_or_matches_no_route_is_reported(site):
    pages, base, _ = site
    pages["/"] = page('<a href="/votes/v1/preview">Preview</a> <a href="/nowhere">?</a>')
    pages["/votes/v1/preview"] = page('<span class="eyebrow gold">Not built yet</span>')
    pages["/nowhere"] = page("<p>?</p>")

    assert kinds(crawl(base, ["/"])) == [("no_route", "/nowhere"), ("placeholder", "/votes/v1/preview")]


def test_outside_links_and_images_are_checked_for_shape_but_never_requested(site):
    pages, base, asked = site
    pages["/"] = page('<a href="https://www.congress.gov/bill/1">Text</a> <img src="javascript:alert(1)" alt="">'
                      ' <a href="mailto:tips@example.org">Mail</a>')

    result = crawl(base, ["/"])

    assert asked == ["/"]
    assert [(f["kind"], f["detail"]) for f in result["findings"]] == [("bad_outside_url", "javascript:alert(1)")]


def test_a_redirect_is_recorded_and_its_destination_followed(site):
    pages, base, _ = site
    pages["/you"] = (307, {"Location": "/sign-in"}, "")
    pages["/sign-in"] = page("<form></form>")

    result = crawl(base, ["/you"])

    assert [(p["path"], p["status"], p["location"]) for p in result["pages"]] == [("/you", 307, "/sign-in"), ("/sign-in", 200, None)]
    assert result["findings"] == []


def test_a_seed_can_say_the_status_it_expects(site):
    pages, base, _ = site
    pages["/floor?chamber=nope"] = (404, {"Content-Type": "text/html"}, "<!doctype html><p>Not found</p>")
    pages["/floor?mode=nope"] = (500, {"Content-Type": "text/html"}, "<!doctype html><p>Error</p>")

    result = crawl(base, ["404 /floor?chamber=nope", "404 /floor?mode=nope"])

    assert [(f["kind"], f["path"], f["detail"]) for f in result["findings"]] == [("unexpected_status", "/floor?mode=nope", "expected 404, got 500")]


def test_every_link_on_a_starting_page_marked_all_is_followed(site):
    pages, base, _ = site
    pages["/"] = page(" ".join(f'<a href="/bills/b{n}">{n}</a>' for n in range(8)))
    for n in range(8):
        pages[f"/bills/b{n}"] = page(f"<h1>{n}</h1>")

    result = crawl(base, ["all /"], seed=1)

    assert sum(p["pattern"] == "/bills/:id" for p in result["pages"]) == 8


def test_a_starting_path_meant_to_404_is_not_also_reported_as_matching_no_route(site):
    _, base, _ = site

    assert crawl(base, ["404 /no-such-page"])["findings"] == []


def test_every_starting_path_in_the_skill_is_a_route_the_site_map_holds():
    from conftest import ROOT
    from sbm_data import site_crawl

    patterns = site_crawl.site_patterns((ROOT / "web/lib/routes.ts").read_text())
    lines = [line for line in (ROOT / ".claude/skills/total-scan/seeds.txt").read_text().splitlines() if line.strip() and not line.startswith("#")]
    meant = [line.split()[-1] for line in lines if not line.startswith("404 ")]

    assert [path for path in meant if site_crawl.pattern_of(path, patterns) is None] == []


def test_it_crawls_only_this_machine():
    from sbm_data import site_crawl

    with pytest.raises(ValueError, match="this machine"):
        site_crawl.crawl("https://shiningbeaconmedia.com", ["/"], site_crawl.site_patterns(ROUTES))
