"""Official photos of members of Congress from the unitedstates/images project: GPO Member Guide photos by Bioguide id,
linked where the project serves them. The project says the photos "are from the Government Printing Office, which has
assured us that all photos are public domain": https://github.com/unitedstates/images"""
import json
import re

from .. import db
from ..db import add_source, person_for, upsert
from ..fetch import fetch, mark_loaded

SOURCE = "unitedstates-images"
GITHUB_URL = "https://api.github.com"
PHOTOS = "https://unitedstates.github.io/images/congress"
SIZE = "450x550"
PHOTO = re.compile(rf"congress/{SIZE}/([A-Z]\d{{6}})\.jpg")
KEY = ("person_id", "source_id", "file")


def load(con, archive_dir, github_url=GITHUB_URL):
    """Link the official photo of each member we hold, and remove those the project no longer has.

    Returns {"photos": photos now held}. Raises ValueError naming every Bioguide id the project has a photo for and
    we hold no person for, and when GitHub cuts the file list short.
    """
    add_source(con, SOURCE, "unitedstates/images: official photos of members of Congress (GPO Member Guide)",
               "https://github.com/unitedstates/images", "public domain")
    got = fetch(con, SOURCE, f"{github_url}/repos/unitedstates/images/git/trees/gh-pages?recursive=1", archive_dir)
    tree = json.loads(got.path.read_text())
    if tree["truncated"]:
        raise ValueError("GitHub cut the photo list short, so photos missing from it cannot be told from photos removed")
    read, unknown = [], []
    for entry in tree["tree"]:
        match = PHOTO.fullmatch(entry["path"])
        if not match:
            continue
        bioguide = match[1]
        person = person_for(con, "bioguide", bioguide)
        if not person:
            unknown.append(bioguide)
            continue
        row = {"person_id": person, "source_id": SOURCE, "file": entry["path"], "url": f"{PHOTOS}/{SIZE}/{bioguide}.jpg",
               "page_url": "https://github.com/unitedstates/images", "license": "public domain", "license_url": None,
               "author": "U.S. Government Publishing Office", "attribution_required": False, "fetch_id": got.id}
        upsert(con, "portrait", row, KEY)
        read.append((person, SOURCE, entry["path"]))
    if unknown:
        raise ValueError(f"no person for Bioguide ids with an official photo: {', '.join(sorted(unknown))}")
    db.remove(con, "portrait", KEY, db.unread(con, "portrait", KEY, read, "source_id = %s", (SOURCE,)))
    mark_loaded(con, got.id)
    return {"photos": len(read)}
