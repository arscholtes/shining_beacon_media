"""The total scan's crawl of our own site: every page a set of starting paths leads to, grouped by the site map's route
patterns, with what is broken. It asks only this machine for pages. That makes it a check of our site, not a download
from a source, so it does not go through fetch.py and records nothing in the store."""
import random
import re
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1")
ROUTE = re.compile(r'^\s*\["(/[^"]*)",\s*"[^"]*",\s*"(built|planned)"\]', re.M)
PLACEHOLDER = "Not built yet"  # the eyebrow on the page every planned route shows
PER_PATTERN = 5  # links of one pattern followed in a scan, chosen at random, so repeated scans cover more of the site


def site_patterns(routes_ts):
    """Returns [(pattern, status, regular expression)] for each SITE_MAP line in the text of web/lib/routes.ts."""
    found = []
    for pattern, status in ROUTE.findall(routes_ts):
        parts = re.split(r"(:[A-Za-z]+\*?)", pattern)
        regex = "".join(".+" if p.endswith("*") else "[^/]+" if p.startswith(":") else re.escape(p) for p in parts)
        found.append((pattern, status, re.compile(regex)))
    return found


def pattern_of(path, patterns):
    """Returns the site-map pattern a path belongs to, its query ignored, or None when it matches none."""
    bare = urlsplit(path).path
    return next((pattern for pattern, _, regex in patterns if regex.fullmatch(bare)), None)


class _Page(HTMLParser):
    """Collects a page's links, image sources and element ids."""

    def __init__(self):
        super().__init__()
        self.links, self.images, self.ids = [], [], set()

    def handle_starttag(self, tag, attrs):
        found = dict(attrs)
        if found.get("id"):
            self.ids.add(found["id"])
        if tag == "a" and found.get("href"):
            self.links.append(found["href"])
        if tag == "img" and found.get("src"):
            self.images.append(found["src"])


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Hands back a redirect as it is, so the crawl records it rather than silently following it."""

    def redirect_request(self, *args):
        return None


def _get(url):
    """Returns (status, headers, body text, milliseconds) for one request, redirects not followed."""
    start = time.monotonic()
    try:
        with urllib.request.build_opener(_NoRedirect).open(url, timeout=60) as answer:
            status, headers, body = answer.status, answer.headers, answer.read()
    except urllib.error.HTTPError as e:  # a 3xx, 4xx or 5xx is an answer to record, not a failure of the crawl
        status, headers, body = e.code, e.headers, e.read()
    return status, headers, body.decode("utf-8", "replace"), round((time.monotonic() - start) * 1000)


def _outside_is_well_formed(address):
    """True for an http or https address with a host; mailto: and tel: are skipped by the caller."""
    parts = urlsplit(address)
    return parts.scheme in ("http", "https") and bool(parts.netloc)


def crawl(base, seeds, patterns, per_pattern=PER_PATTERN, deep=False, seed=None):
    """Fetch each seed and the pages our links and redirects lead to: at most `per_pattern` pages of one pattern found
    by following links, or every one when `deep`. A seed is a path; "<status> <path>" when it should answer with that
    status; or "all <path>" when every link on that page is to be followed, past the per-pattern pick.

    Returns {"pages": [{path, status, ms, pattern, from, location}], "findings": [{kind, path, from, detail}]}.
    Raises ValueError for a base address that is not this machine.
    """
    if urlsplit(base).hostname not in LOCAL_HOSTS:
        raise ValueError(f"the scan crawls only this machine, not {base}")
    host = urlsplit(base).netloc
    choose = random.Random(seed)
    expected, follow_all, wave = {}, set(), []
    for line in seeds:
        mark, _, rest = line.partition(" ")
        path = rest if rest and (mark.isdigit() or mark == "all") else line
        if mark.isdigit():
            expected[path] = int(mark)
        if mark == "all":
            follow_all.add(path)
        wave.append((path, None))
    pages, findings, seen, ids, anchors, taken = [], [], set(), {}, [], {}

    def note(kind, path, origin, detail=None):
        findings.append({"kind": kind, "path": path, "from": origin, "detail": detail})

    def ours(href, page_path):
        """Our own (path with query, fragment) for a link on page_path, or None for an outside one."""
        parts = urlsplit(urljoin(base + page_path, href))
        if parts.netloc != host:
            return None
        return parts.path + (f"?{parts.query}" if parts.query else ""), parts.fragment

    while wave:
        found = {}
        always = {}
        for path, origin in wave:
            if path in seen:
                continue
            seen.add(path)
            status, headers, body, ms = _get(base + path)
            pattern = pattern_of(path, patterns)
            location = headers.get("Location") if 300 <= status < 400 else None
            pages.append({"path": path, "status": status, "ms": ms, "pattern": pattern, "from": origin, "location": location})
            if path in expected:
                if status != expected[path]:
                    note("unexpected_status", path, origin, f"expected {expected[path]}, got {status}")
            elif status >= 500:
                note("server_error", path, origin)
            elif status == 404:
                note("not_found", path, origin)
            if pattern is None and path not in expected:
                note("no_route", path, origin)
            if location:
                target = ours(location, path)
                if target:
                    found.setdefault(pattern_of(target[0], patterns), []).append((target[0], path))
            if status != 200 or not ("html" in headers.get("Content-Type", "") or body.lstrip().lower().startswith("<!doctype html")):
                continue
            if PLACEHOLDER in body and origin is not None:
                note("placeholder", path, origin)
            page = _Page()
            page.feed(body)
            ids[path] = page.ids
            for href in page.links:
                if href.startswith(("mailto:", "tel:")):
                    continue
                target = ours(href, path)
                if target is None:
                    if not _outside_is_well_formed(href):
                        note("bad_outside_url", path, origin, href)
                    continue
                link, fragment = target
                if fragment:
                    anchors.append((link, fragment, path))
                if link not in seen and path in follow_all:
                    always.setdefault(link, path)
                elif link not in seen:
                    found.setdefault(pattern_of(link, patterns), []).append((link, path))
            for src in page.images:
                if ours(src, path) is None and not _outside_is_well_formed(src):
                    note("bad_outside_url", path, origin, src)
        wave = [(link, origin) for link, origin in always.items() if link not in seen]
        for pattern, candidates in found.items():
            fresh = list({link: (link, origin) for link, origin in reversed(candidates) if link not in seen and link not in always}.values())
            room = len(fresh) if deep else max(0, per_pattern - taken.get(pattern, 0))
            chosen = choose.sample(fresh, min(room, len(fresh)))
            taken[pattern] = taken.get(pattern, 0) + len(chosen)
            wave += chosen
    reported = set()
    for link, fragment, origin in anchors:
        if link in ids and fragment not in ids[link] and (link, fragment) not in reported:
            reported.add((link, fragment))
            note("missing_anchor", link, origin, f"#{fragment}")
    return {"pages": pages, "findings": findings}
