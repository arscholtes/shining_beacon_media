"""States, DC, the five inhabited territories, and counties."""
import csv

from ..db import add_source, upsert

STATES = [  # (abbr, fips, name, type)
    ("AL","01","Alabama","state"),("AK","02","Alaska","state"),("AZ","04","Arizona","state"),("AR","05","Arkansas","state"),
    ("CA","06","California","state"),("CO","08","Colorado","state"),("CT","09","Connecticut","state"),("DE","10","Delaware","state"),
    ("DC","11","District of Columbia","federal_district"),("FL","12","Florida","state"),("GA","13","Georgia","state"),
    ("HI","15","Hawaii","state"),("ID","16","Idaho","state"),("IL","17","Illinois","state"),("IN","18","Indiana","state"),
    ("IA","19","Iowa","state"),("KS","20","Kansas","state"),("KY","21","Kentucky","state"),("LA","22","Louisiana","state"),
    ("ME","23","Maine","state"),("MD","24","Maryland","state"),("MA","25","Massachusetts","state"),("MI","26","Michigan","state"),
    ("MN","27","Minnesota","state"),("MS","28","Mississippi","state"),("MO","29","Missouri","state"),("MT","30","Montana","state"),
    ("NE","31","Nebraska","state"),("NV","32","Nevada","state"),("NH","33","New Hampshire","state"),("NJ","34","New Jersey","state"),
    ("NM","35","New Mexico","state"),("NY","36","New York","state"),("NC","37","North Carolina","state"),("ND","38","North Dakota","state"),
    ("OH","39","Ohio","state"),("OK","40","Oklahoma","state"),("OR","41","Oregon","state"),("PA","42","Pennsylvania","state"),
    ("RI","44","Rhode Island","state"),("SC","45","South Carolina","state"),("SD","46","South Dakota","state"),("TN","47","Tennessee","state"),
    ("TX","48","Texas","state"),("UT","49","Utah","state"),("VT","50","Vermont","state"),("VA","51","Virginia","state"),
    ("WA","53","Washington","state"),("WV","54","West Virginia","state"),("WI","55","Wisconsin","state"),("WY","56","Wyoming","state"),
    ("AS","60","American Samoa","territory"),("GU","66","Guam","territory"),("MP","69","Northern Mariana Islands","territory"),
    ("PR","72","Puerto Rico","territory"),("VI","78","U.S. Virgin Islands","territory"),
]
# Historical territories that once sent delegates to Congress (no current FIPS)
HISTORICAL = [("DK", None, "Dakota Territory", "territory"), ("OL", None, "Territory of Orleans", "territory"),
              ("PI", None, "Philippine Islands", "territory")]
US = "ocd-division/country:us"
OCD_KEY = {"state": "state", "federal_district": "district", "territory": "territory"}


def state_id(abbr):
    for a, _, _, t in STATES + HISTORICAL:
        if a == abbr:
            return f"{US}/{OCD_KEY[t]}:{a.lower()}"
    raise KeyError(abbr)


def load(con, fips_csv):
    add_source(con, "kjhealy-fips", "State and county FIPS master (kjhealy/fips-codes)", "https://github.com/kjhealy/fips-codes")
    upsert(con, "jurisdiction", {"id": US, "name": "United States", "type": "country", "abbr": "US", "fips": "00"}, ("id",))
    for a, f, n, t in STATES:
        upsert(con, "jurisdiction", {"id": state_id(a), "name": n, "type": t, "parent_id": US, "abbr": a, "fips": f}, ("id",))
    for a, f, n_, t in HISTORICAL:
        upsert(con, "jurisdiction", {"id": state_id(a), "name": n_ + " (historical)", "type": t, "parent_id": US, "abbr": a}, ("id",))
    n = 0
    for row in csv.DictReader(open(fips_csv)):
        st = row["state"]
        if st in ("NA", "") or st == "DC":
            continue
        fips = row["fips"].zfill(5)
        name = row["name"]
        slug = name.lower().replace(" ", "_").replace(".", "").replace("'", "~")
        upsert(con, "jurisdiction", {"id": f"{state_id(st)}/county:{slug}", "name": name, "type": "county",
                                     "parent_id": state_id(st), "abbr": st, "fips": fips, "source_id": "kjhealy-fips"}, ("id",))
        n += 1
    return n
