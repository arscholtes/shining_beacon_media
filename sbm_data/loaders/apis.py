"""Loaders for sources that need an API key or a network your build machine can reach.
Written against each API's public docs but NOT yet run — test each one before relying on it.
Keys come from environment variables (see .env.example)."""
import csv, io, json, os, urllib.parse, urllib.request


def _get(url, headers=None):
    req = urllib.request.Request(url, headers={"User-Agent": "shining-beacon-media/0.1", **(headers or {})})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def congress_gov_bills(con, congress=119, limit=250):
    """Bills + latest action from api.congress.gov (key: CONGRESS_GOV_API_KEY)."""
    key = os.environ["CONGRESS_GOV_API_KEY"]
    url = f"https://api.congress.gov/v3/bill/{congress}?format=json&limit={limit}&api_key={key}"
    for b in json.loads(_get(url))["bills"]:
        bid = f"us-{congress}-{b['type'].lower()}-{b['number']}"
        body = "us-house" if b.get("originChamberCode") == "H" else "us-senate"
        con.execute("INSERT OR REPLACE INTO bill (id,body_id,session,identifier,title,status_text,url,source_id) VALUES (?,?,?,?,?,?,?, 'congress-gov')",
                    (bid, body, str(congress), f"{b['type']} {b['number']}", b.get("title"), (b.get("latestAction") or {}).get("text"), b.get("url")))


def house_roll_calls(con, congress=119, session=1):
    """House roll calls from api.congress.gov house-vote endpoint (key: CONGRESS_GOV_API_KEY)."""
    key = os.environ["CONGRESS_GOV_API_KEY"]
    url = f"https://api.congress.gov/v3/house-vote/{congress}/{session}?format=json&limit=250&api_key={key}"
    for v in json.loads(_get(url)).get("houseRollCallVotes", []):
        vid = f"us-house-{congress}-{session}-{v['rollCallNumber']}"
        con.execute("INSERT OR REPLACE INTO vote_event (id,body_id,date,roll_number,result,source_id) VALUES (?,?,?,?,?, 'congress-gov')",
                    (vid, "us-house", v.get("startDate"), v["rollCallNumber"], v.get("result")))


def voteview_rollcalls(con, csv_url="https://voteview.com/static/data/out/rollcalls/HSall_rollcalls.csv"):
    """Every congressional roll call since 1789 (Voteview, no key). Positions: HSall_votes.csv (large)."""
    for r in csv.DictReader(io.StringIO(_get(csv_url).decode())):
        body = "us-house" if r["chamber"] == "House" else "us-senate"
        vid = f"voteview-{r['congress']}-{r['chamber'][0]}-{r['rollnumber']}"
        con.execute("INSERT OR REPLACE INTO vote_event (id,body_id,date,roll_number,question,result,yea,nay,source_id) VALUES (?,?,?,?,?,?,?,?, 'voteview')",
                    (vid, body, r["date"], int(r["rollnumber"]), r.get("vote_question"), r.get("vote_result"), int(r["yea_count"] or 0), int(r["nay_count"] or 0)))


def federal_register(con, doc_type="PRESDOCU", per_page=100):
    """Executive orders (PRESDOCU) and proposed rules (PRORULE) — Federal Register API, no key."""
    q = urllib.parse.urlencode({"conditions[type][]": doc_type, "per_page": per_page, "order": "newest"})
    for d in json.loads(_get(f"https://www.federalregister.gov/api/v1/documents.json?{q}"))["results"]:
        if doc_type == "PRESDOCU":
            con.execute("INSERT OR REPLACE INTO executive_action (id,kind,number,title,published,fr_citation,url) VALUES (?,?,?,?,?,?,?)",
                        (d["document_number"], d.get("subtype") or "presidential document", d.get("executive_order_number"), d["title"], d["publication_date"], d.get("citation"), d["html_url"]))
        else:
            con.execute("INSERT OR REPLACE INTO agency_rule (id,title,stage,comment_close,url) VALUES (?,?,?,?,?)",
                        (d["document_number"], d["title"], "proposed", d.get("comments_close_on"), d["html_url"]))


def openstates_bills(con, state="in", session=None):
    """State bills via the Open States API v3 (key: OPENSTATES_API_KEY)."""
    key = os.environ["OPENSTATES_API_KEY"]
    q = urllib.parse.urlencode({"jurisdiction": state, "per_page": 20, **({"session": session} if session else {})})
    for b in json.loads(_get(f"https://v3.openstates.org/bills?{q}", {"X-API-KEY": key}))["results"]:
        con.execute("INSERT OR REPLACE INTO bill (id,session,identifier,title,status_text,url,source_id) VALUES (?,?,?,?,?,?, 'openstates')",
                    (b["id"], b["session"], b["identifier"], b["title"], b.get("latest_action_description"), b.get("openstates_url")))


def fec_totals(con, cycle=2026):
    """Candidate fundraising totals (key: FEC_API_KEY). Matches people by FEC id from congress-legislators."""
    key = os.environ["FEC_API_KEY"]
    for pid, fec_ids in con.execute("SELECT id, fec_ids FROM person WHERE fec_ids IS NOT NULL").fetchall():
        for cand in fec_ids.split(","):
            res = json.loads(_get(f"https://api.open.fec.gov/v1/candidate/{cand}/totals/?cycle={cycle}&api_key={key}")).get("results", [])
            for t in res:
                con.execute("INSERT INTO finance_summary (person_id,cycle,period,raised,spent,cash_on_hand,source_id) VALUES (?,?,?,?,?,?, 'fec')",
                            (pid, cycle, t.get("coverage_end_date"), t.get("receipts"), t.get("disbursements"), t.get("last_cash_on_hand_end_period")))


def courtlistener_scotus(con, token_env="COURTLISTENER_TOKEN"):
    """Recent Supreme Court opinions clusters from CourtListener (token)."""
    tok = os.environ[token_env]
    data = json.loads(_get("https://www.courtlistener.com/api/rest/v4/clusters/?docket__court=scotus&order_by=-date_filed", {"Authorization": f"Token {tok}"}))
    for c in data.get("results", []):
        con.execute("INSERT OR REPLACE INTO court_case (id,court_body_id,name,decided,url) VALUES (?,?,?,?,?)",
                    (f"cl-{c['id']}", "scotus", c.get("case_name"), c.get("date_filed"), "https://www.courtlistener.com" + c.get("absolute_url", "")))


def fjc_judges(con, csv_url="https://www.fjc.gov/sites/default/files/history/judges.csv"):
    """Every Article III judge since 1789 from the Federal Judicial Center (no key)."""
    for r in csv.DictReader(io.StringIO(_get(csv_url).decode("latin-1"))):
        pid = f"fjc-{r['nid']}"
        name = " ".join(x for x in [r.get("First Name"), r.get("Middle Name"), r.get("Last Name"), r.get("Suffix")] if x)
        con.execute("INSERT OR REPLACE INTO person (id,name,source_id) VALUES (?,?, 'fjc')", (pid, name))
