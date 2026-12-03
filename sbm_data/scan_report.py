"""The total scan's report: its state kept as state.json in the scan's folder, and drawn as report.html after every change,
so the page can be watched while the scan runs and marked up once it is done."""
import html
import json
from datetime import datetime
from pathlib import Path

PASSES = {"1": "Suites and state", "2": "The crawl", "3": "Chrome", "4": "The crawlers"}
SEVERITY = ["broken", "wrong", "stale", "cosmetic"]  # most harmful first; findings are drawn in this order
STYLE = """
  :root { --ground:#f7f6f2; --card:#fff; --line:#dcd8cc; --ink:#1b1d24; --muted:#5d6272; --blue:#2447c9; --broken:#9b2c1f;
          --wrong:#8a5a12; --stale:#5b4a9e; --cosmetic:#5d6272; --ok:#1d6b3f; }
  @media (prefers-color-scheme: dark) { :root { --ground:#0d1119; --card:#151b27; --line:#2a3347; --ink:#e8ecf7; --muted:#9aa6c3;
          --blue:#9db2ff; --broken:#ff9c8c; --wrong:#e9b65c; --stale:#c3b4ff; --cosmetic:#9aa6c3; --ok:#6fd49b; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--ground); color:var(--ink); font:16px/1.55 -apple-system, "Segoe UI", Inter, sans-serif; }
  main { max-width: 1040px; margin: 0 auto; padding: 40px 24px 140px; }
  h1 { font: 600 34px/1.15 Georgia, serif; margin: 0 0 8px; } h2 { font: 600 22px/1.2 Georgia, serif; margin: 0 0 12px; }
  main > section { margin-top: 40px; padding-top: 18px; border-top: 1px solid var(--line); }
  h3 { font-size: 16px; margin: 0 0 6px; } p, li { max-width: 80ch; } .lede { color: var(--muted); }
  table { border-collapse: collapse; width: 100%; font-size: 14px; }
  th, td { text-align: left; vertical-align: top; padding: 6px 9px; border-bottom: 1px solid var(--line); }
  th { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
  .card { background: var(--card); border: 1px solid var(--line); border-left-width: 4px; border-radius: 10px; padding: 14px 18px; margin: 12px 0; }
  .card p { margin: 4px 0; }
  .broken { border-left-color: var(--broken); } .wrong { border-left-color: var(--wrong); }
  .stale { border-left-color: var(--stale); } .cosmetic { border-left-color: var(--cosmetic); }
  .tag { font: 600 12px/1 ui-monospace, Menlo, monospace; letter-spacing: .04em; color: var(--muted); }
  .r { font: 600 12px ui-monospace, Menlo, monospace; text-transform: uppercase; }
  .r.pass { color: var(--ok); } .r.fail { color: var(--broken); } .r.warn { color: var(--wrong); } .r.skip { color: var(--muted); }
  a { color: var(--blue); }
"""


def _load(folder):
    """Returns the scan's state from state.json, or a new one."""
    path = Path(folder) / "state.json"
    if path.exists():
        return json.loads(path.read_text())
    return {"started": datetime.now().strftime("%Y-%m-%d %H:%M"), "running": True, "finished": None,
            "passes": {key: {"status": "waiting", "checks": []} for key in PASSES}, "findings": [], "covered": {}}


def _save(folder, state):
    """Write the state and draw the page again."""
    (Path(folder) / "state.json").write_text(json.dumps(state, indent=1))
    (Path(folder) / "report.html").write_text(_page(state))


def _text(value):
    return html.escape(str(value or ""))


def _page(state):
    """Returns the report's HTML."""
    findings = sorted(state["findings"], key=lambda f: SEVERITY.index(f["severity"]))
    counts = " · ".join(f"{sum(f['severity'] == s for f in findings)} {s}" for s in SEVERITY)
    cards = "".join(
        f'<div class="card {f["severity"]}"><h3><span class="tag">{f["severity"].upper()}</span> {_text(f["title"])}</h3>'
        f'<p><strong>Where:</strong> {_text(f["where"])}</p><p><strong>To see it:</strong> {_text(f["steps"])}</p>'
        + (f'<p><strong>Evidence:</strong> {", ".join(_text(e) for e in f["evidence"])}</p>' if f["evidence"] else "")
        + "</div>" for f in findings) or "<p>None yet.</p>"
    passes = "".join(
        f'<section id="pass{key}"><h2>Pass {key}: {title} <span class="tag">{_text(state["passes"][key]["status"])}</span></h2>'
        + ("<table><thead><tr><th>Result</th><th>Check</th><th>Detail</th></tr></thead><tbody>"
           + "".join(f'<tr><td class="r {_text(c["result"])}">{_text(c["result"])}</td><td>{_text(c["name"])}</td><td>{_text(c["detail"])}</td></tr>'
                     for c in state["passes"][key]["checks"]) + "</tbody></table>" if state["passes"][key]["checks"] else "")
        + "</section>" for key, title in PASSES.items())
    covered = "".join(f"<li><strong>{_text(k)}:</strong> {_text(v)}</li>" for k, v in state["covered"].items()) or "<li>Filling in as the scan runs.</li>"
    refresh = '<meta http-equiv="refresh" content="10">' if state["running"] else ""
    status = "Running" if state["running"] else f"Finished {_text(state['finished'])}"
    return (f'<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f'{refresh}<title>Total scan, {_text(state["started"])}</title><style>{STYLE}</style></head><body><main>'
            f'<p class="tag">TOTAL SCAN · {_text(state["started"])} · {status}</p><h1 id="title">Total scan of Shining Beacon Media</h1>'
            f'<p class="lede">{counts}. The scan reports only; fixes are planned from this report.</p>'
            f'<section id="findings"><h2>Findings, most harmful first</h2>{cards}</section>{passes}'
            f'<section id="covered"><h2>What was covered</h2><ul>{covered}</ul></section></main></body></html>\n')


def add_finding(folder, severity, title, where, steps, evidence=()):
    """Add a finding: severity is broken, wrong, stale or cosmetic; evidence names files in the scan's folder or log lines."""
    if severity not in SEVERITY:
        raise ValueError(f"severity must be one of {SEVERITY}, not {severity!r}")
    state = _load(folder)
    state["findings"].append({"severity": severity, "title": title, "where": where, "steps": steps, "evidence": list(evidence)})
    _save(folder, state)


def add_check(folder, key, name, result, detail=""):
    """Add a check under pass `key`: result is pass, fail, warn or skip."""
    state = _load(folder)
    state["passes"][key]["checks"].append({"name": name, "result": result, "detail": detail})
    _save(folder, state)


def set_pass(folder, key, status):
    """Say where pass `key` is: waiting, running or done."""
    state = _load(folder)
    state["passes"][key]["status"] = status
    _save(folder, state)


def cover(folder, what, detail):
    """Say what the scan covered, or did not and why."""
    state = _load(folder)
    state["covered"][what] = detail
    _save(folder, state)


def finish(folder):
    """Mark the scan finished, so the page stops refreshing."""
    state = _load(folder)
    state["running"], state["finished"] = False, datetime.now().strftime("%Y-%m-%d %H:%M")
    _save(folder, state)
