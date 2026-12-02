"""Tests of the portrait loaders: official photos from unitedstates/images, Commons images found through Wikidata, and the one a page shows."""
import json
import os
import time

import pytest

from conftest import FIXTURES, ROSTER, SOURCES

PORTRAITS = FIXTURES / "portraits"
TREE = "repos/unitedstates/images/git/trees/gh-pages"
ALLISON = "ALLISON, William Boyd B & W (Biographical Dictionary of America, vol. 1).png"


@pytest.fixture
def people(con):
    """The test members, built from the sample sources."""
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    return con


def serve(web, later=False, tree=None, wikidata=None, commons=None):
    """Put the three answers where the loaders ask for them. `tree`, `wikidata` and `commons` may each change the parsed
    answer first; `later` gives the files a later modified time, so the server sends them again rather than "not modified"."""
    for path, name, edit in ((TREE, "gh-pages-tree.json", tree), ("sparql", "wikidata.json", wikidata), ("w/api.php", "commons.json", commons)):
        answer = json.loads((PORTRAITS / name).read_text())
        if edit:
            edit(answer)
        target = web[0] / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(answer))
        if later:
            stamp = time.time() + 5
            os.utime(target, (stamp, stamp))


def load_photos(con, web, tmp_path):
    from sbm_data.loaders import congress_photos

    return congress_photos.load(con, tmp_path / "archive", github_url=web[1])


def load_commons(con, web, tmp_path):
    from sbm_data.loaders import commons_portraits

    return commons_portraits.load(con, tmp_path / "archive", wikidata_url=web[1], commons_url=web[1], pause=0)


def portraits(con, bioguide):
    """Each portrait row held for the member with this Bioguide id, by source then file."""
    return con.execute("""SELECT pt.source_id, pt.file, pt.url, pt.page_url, pt.license, pt.license_url, pt.author, pt.attribution_required
                          FROM portrait pt JOIN person_identifier i ON i.person_id = pt.person_id
                          WHERE i.scheme = 'bioguide' AND i.value = %s ORDER BY pt.source_id, pt.file""", (bioguide,)).fetchall()


def with_offices(answer):
    """Add the office entries from the real answer: Roberts as Chief Justice, Thomas as Associate Justice, Trump as President."""
    answer["results"]["bindings"] += json.loads((PORTRAITS / "wikidata-offices.json").read_text())["results"]["bindings"]


def shown_for(con, person_id):
    """The (source, file) of the one portrait a page shows for this person, or None."""
    return con.execute("SELECT source_id, file FROM person_portrait WHERE person_id = %s", (person_id,)).fetchone()


def shown(con, bioguide):
    """The (source, file) of the one portrait a page shows for this member, or None."""
    return con.execute("""SELECT pp.source_id, pp.file FROM person_portrait pp JOIN person_identifier i ON i.person_id = pp.person_id
                          WHERE i.scheme = 'bioguide' AND i.value = %s""", (bioguide,)).fetchone()


def test_a_members_official_photo_is_linked_as_public_domain(people, web, tmp_path):
    serve(web)

    assert load_photos(people, web, tmp_path) == {"photos": 1}
    assert portraits(people, "H000001") == [("unitedstates-images", "congress/450x550/H000001.jpg",
                                             "https://unitedstates.github.io/images/congress/450x550/H000001.jpg",
                                             "https://github.com/unitedstates/images", "public domain", None,
                                             "U.S. Government Publishing Office", False)]


def test_a_photo_for_a_bioguide_id_we_hold_no_person_for_stops_the_run_naming_it(people, web, tmp_path):
    def add_stranger(answer):
        photo = next(e for e in answer["tree"] if e["path"].startswith("congress/450x550/"))
        answer["tree"].append({**photo, "path": "congress/450x550/Z000099.jpg"})

    serve(web, tree=add_stranger)

    with pytest.raises(ValueError, match="Z000099"):
        load_photos(people, web, tmp_path)


def test_each_commons_image_keeps_the_licence_and_author_commons_gives(people, web, tmp_path):
    serve(web)

    load_commons(people, web, tmp_path)

    assert portraits(people, "O000001") == [("wikimedia-commons", "Fisher Ames.jpg",
                                             "https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/Fisher%20Ames.jpg&width=450",
                                             "https://commons.wikimedia.org/wiki/File:Fisher_Ames.jpg", "CC BY 2.0",
                                             "https://creativecommons.org/licenses/by/2.0", "Gilbert Stuart", True)]
    assert portraits(people, "S000001")[0][6] == "World Economic Forum from Cologny, Switzerland"


def test_a_licence_link_that_is_not_a_web_address_is_not_kept(people, web, tmp_path):
    def script_link(answer):
        page = next(p for p in answer["query"]["pages"] if p["title"] == "File:Fisher Ames.jpg")
        page["imageinfo"][0]["extmetadata"]["LicenseUrl"]["value"] = "javascript:alert(document.cookie)"

    serve(web, commons=script_link)
    load_commons(people, web, tmp_path)

    row = portraits(people, "O000001")[0]
    assert row[4] == "CC BY 2.0"
    assert row[5] is None


def test_bioguide_ids_wikidata_gives_that_we_hold_no_person_for_are_counted_not_loaded(people, web, tmp_path):
    serve(web)

    assert load_commons(people, web, tmp_path) == {"images": 5, "unmatched": 1, "office_unmatched": 10}
    assert people.execute("SELECT count(DISTINCT person_id) FROM portrait").fetchone() == (4,)


def test_an_image_commons_gives_no_licence_for_is_kept_unshown_and_noted_for_review(people, web, tmp_path):
    from sbm_data import editorial

    def drop_ames_licence(answer):
        page = next(p for p in answer["query"]["pages"] if p["title"] == "File:Fisher Ames.jpg")
        del page["imageinfo"][0]["extmetadata"]["LicenseShortName"]

    serve(web, commons=drop_ames_licence)
    load_commons(people, web, tmp_path)

    assert portraits(people, "O000001")[0][4] is None
    assert shown(people, "O000001") is None
    assert editorial.note_oddities(people) == {"portrait_no_license": 1}


def test_the_page_shows_the_official_photo_first_then_the_first_commons_file_by_name(people, web, tmp_path):
    serve(web)
    load_photos(people, web, tmp_path)
    load_commons(people, web, tmp_path)

    assert shown(people, "H000001") == ("unitedstates-images", "congress/450x550/H000001.jpg")
    assert shown(people, "R000001") == ("wikimedia-commons", ALLISON)
    assert shown(people, "V000001") is None


def test_an_image_the_sources_stop_giving_is_removed(people, web, tmp_path):
    serve(web)
    load_photos(people, web, tmp_path)
    load_commons(people, web, tmp_path)

    def drop_photo(answer):
        answer["tree"] = [e for e in answer["tree"] if "H000001" not in e["path"]]

    def drop_brady(answer):
        answer["results"]["bindings"] = [r for r in answer["results"]["bindings"] if "Brady-Handy" not in r["img"]["value"]]

    serve(web, later=True, tree=drop_photo, wikidata=drop_brady)
    load_photos(people, web, tmp_path)
    load_commons(people, web, tmp_path)

    assert [row[1] for row in portraits(people, "R000001")] == [ALLISON]
    assert [row[0] for row in portraits(people, "H000001")] == ["wikimedia-commons"]


def test_a_second_run_on_the_same_answers_writes_nothing(people, web, tmp_path):
    from sbm_data import db

    serve(web, wikidata=with_offices)
    load_photos(people, web, tmp_path)
    load_commons(people, web, tmp_path)
    people.commit()
    db.changed.clear()

    load_photos(people, web, tmp_path)
    load_commons(people, web, tmp_path)

    assert dict(db.changed) == {}


def test_a_president_and_justices_with_no_bioguide_id_get_the_portrait_of_the_item_holding_their_office_from_their_start_day(people, web, tmp_path):
    serve(web, wikidata=with_offices)

    result = load_commons(people, web, tmp_path)

    assert shown_for(people, "scotus-roberts") == ("wikimedia-commons", "Official roberts CJ.jpg")
    assert shown_for(people, "scotus-thomas") == ("wikimedia-commons", "Clarence Thomas official SCOTUS portrait.jpg")
    pat = people.execute("SELECT person_id FROM term WHERE body_id = 'us-president'").fetchone()[0]
    assert shown_for(people, pat)[1] == "Official Presidential Portrait of President Donald J. Trump (2025) (3x4).jpg"
    assert result["office_unmatched"] == 7


def test_an_item_holding_the_office_from_another_day_is_not_matched(people, web, tmp_path):
    def thomas_a_day_late(answer):
        with_offices(answer)
        for row in answer["results"]["bindings"]:
            if row.get("item", {}).get("value", "").endswith("/Q11142"):
                row["start"]["value"] = "1991-10-24T00:00:00Z"

    serve(web, wikidata=thomas_a_day_late)
    load_commons(people, web, tmp_path)

    assert shown_for(people, "scotus-thomas") is None


def test_a_person_whose_terms_match_two_items_stops_the_run_naming_them(people, web, tmp_path):
    def two_thomases(answer):
        with_offices(answer)
        thomas = next(r for r in answer["results"]["bindings"] if r.get("item", {}).get("value", "").endswith("/Q11142"))
        answer["results"]["bindings"].append({**thomas, "item": {**thomas["item"], "value": "http://www.wikidata.org/entity/Q11153"}})

    serve(web, wikidata=two_thomases)

    with pytest.raises(ValueError, match="scotus-thomas"):
        load_commons(people, web, tmp_path)


def test_a_person_with_a_bioguide_id_is_not_matched_by_office(people, web, tmp_path):
    people.execute("INSERT INTO person_identifier (scheme, value, person_id) VALUES ('bioguide', 'T999999', 'scotus-thomas')")
    serve(web, wikidata=with_offices)

    load_commons(people, web, tmp_path)

    assert shown_for(people, "scotus-thomas") is None
