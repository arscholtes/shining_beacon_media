import urllib.error
import zipfile
from datetime import date

import pytest

from conftest import FIXTURES, ROSTER, SOURCES

TYPES = ("hr", "s", "hjres", "sjres", "hconres", "sconres", "hres", "sres")


def publish(served, edit=lambda name, xml: xml, congress=119, fixtures=FIXTURES / "billstatus"):
    """Write one Congress's eight zips where GovInfo keeps them, from the fixture files in `fixtures`.
    `edit` may change or drop (return None) a file."""
    for t in TYPES:
        folder = served / "bulkdata" / "BILLSTATUS" / str(congress) / t
        folder.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(folder / f"BILLSTATUS-{congress}-{t}.zip", "w") as z:
            for f in sorted((fixtures / t).glob("*.xml")):
                xml = edit(f.name, f.read_text())
                if xml is not None:
                    z.writestr(f.name, xml)


@pytest.fixture
def people(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    return con


def load(con, web, tmp_path, congress=119, **given):
    from sbm_data.loaders import govinfo_bills

    return govinfo_bills.load(con, tmp_path / "archive", congress, base_url=web[1], **given)


def test_every_file_in_the_zips_becomes_a_bill(people, web, tmp_path):
    publish(web[0])

    result = load(people, web, tmp_path)

    assert result == {"files": 3, "bills": 3}
    bills = people.execute("SELECT id, body_id, identifier, title, short_title, introduced, sponsor_id, law_number, url"
                           " FROM bill ORDER BY id").fetchall()
    assert bills[0] == ("us-119-hr-1", "us-house", "H.R. 1", "Example Roads Act of 2025", "Example Roads Act", "2025-01-09",
                        "R000001", None, "https://www.congress.gov/bill/119th-congress/house-bill/1")
    assert [(b[0], b[2], b[6], b[7]) for b in bills[1:]] == [("us-119-hr-2", "H.R. 2", "H000001", "119-7"),
                                                             ("us-119-s-1", "S. 1", "S000001", None)]
    assert people.execute("SELECT summary, status_text FROM bill WHERE id = 'us-119-hr-1'").fetchone() == (
        "<p>This bill funds example roads and bridges.</p>", "On passage Passed by the Yeas and Nays: 220 - 210 (Roll no. 31).")


def test_actions_and_cosponsors_are_loaded(people, web, tmp_path):
    publish(web[0])
    load(people, web, tmp_path)

    actions = people.execute("SELECT date, action_time, action_code, source_system, roll_call_url FROM bill_action"
                             " WHERE bill_id = 'us-119-hr-1' ORDER BY date, action_code").fetchall()
    assert actions == [("2025-01-09", None, "1000", "Library of Congress", None),
                       ("2025-02-11", "18:24:50", "8000", "Library of Congress", None),
                       ("2025-02-11", "18:24:50", "H37100", "House floor actions", "https://clerk.house.gov/evs/2025/roll031.xml")]
    assert people.execute("SELECT count(*) FROM bill_action").fetchone()[0] == 7
    assert people.execute("SELECT bill_id, person_id, date, original FROM bill_cosponsor").fetchall() == [
        ("us-119-hr-1", "H000001", "2025-01-09", True)]


def test_an_immediate_second_run_downloads_nothing_and_writes_nothing(people, web, tmp_path):
    from sbm_data import db

    publish(web[0])
    load(people, web, tmp_path)
    people.commit()
    db.changed.clear()

    load(people, web, tmp_path)

    assert dict(db.changed) == {}
    statuses = [r[0] for r in people.execute("SELECT status FROM fetch_log ORDER BY id")]
    assert statuses == [200] * 8 + [304] * 8


def test_an_unknown_sponsor_fails_the_run_and_is_named(people, web, tmp_path):
    publish(web[0], lambda name, xml: xml.replace("<bioguideId>S000001</bioguideId>", "<bioguideId>Z999999</bioguideId>"))

    with pytest.raises(ValueError, match="Z999999"):
        load(people, web, tmp_path)
    people.rollback()

    assert people.execute("SELECT count(*) FROM bill WHERE id = 'us-119-s-1'").fetchone()[0] == 0


def test_a_zip_whose_load_failed_is_loaded_on_the_next_run_without_a_new_download(people, web, tmp_path):
    from sbm_data import db

    publish(web[0])
    people.execute("DELETE FROM person_identifier WHERE scheme = 'bioguide' AND value = 'S000001'")
    people.commit()
    with pytest.raises(ValueError, match="S000001"):
        load(people, web, tmp_path)
    people.rollback()
    db.add_identifier(people, "bioguide", "S000001", "S000001", "congress-legislators")
    people.commit()

    assert load(people, web, tmp_path) == {"files": 3, "bills": 3}
    assert people.execute("SELECT count(*) FROM bill").fetchone()[0] == 3


def test_an_action_the_source_withdrew_is_removed(people, web, tmp_path):
    import os, time

    publish(web[0])
    load(people, web, tmp_path)
    people.commit()
    publish(web[0], lambda name, xml: xml.replace("Read twice and referred to the Committee on Examples.", "Read twice.")
            if name.endswith("s1.xml") else xml)
    later = time.time() + 5
    os.utime(web[0] / "bulkdata/BILLSTATUS/119/s/BILLSTATUS-119-s.zip", (later, later))

    load(people, web, tmp_path)

    texts = [r[0] for r in people.execute("SELECT description FROM bill_action WHERE bill_id = 'us-119-s-1' ORDER BY description")]
    assert texts == ["Introduced in Senate", "Read twice."]


BILLS_117 = FIXTURES / "billstatus-117"


def test_a_bill_whose_file_has_no_chamber_code_takes_its_chamber_from_origin_chamber(people, web, tmp_path):
    publish(web[0], congress=117, fixtures=BILLS_117)
    assert "originChamberCode" not in (BILLS_117 / "hconres/BILLSTATUS-117hconres1.xml").read_text()

    load(people, web, tmp_path, congress=117)

    assert people.execute("SELECT body_id, identifier, title, sponsor_id, status_text FROM bill WHERE id = 'us-117-hconres-1'").fetchone() == (
        "us-house", "H.Con.Res. 1", "Regarding consent to assemble outside the seat of government.", "H000001", "Received in the Senate.")


def test_a_bill_in_govinfos_older_layout_loads_with_its_type_and_number(people, web, tmp_path):
    publish(web[0], congress=117, fixtures=BILLS_117)

    assert load(people, web, tmp_path, congress=117) == {"files": 2, "bills": 2}

    assert people.execute("SELECT body_id, identifier, title, sponsor_id, introduced FROM bill WHERE id = 'us-117-hr-9'").fetchone() == (
        "us-house", "H.R. 9", "Reserved for the Speaker.", None, "2021-01-03")
    assert people.execute("SELECT count(*) FROM bill_action WHERE bill_id = 'us-117-hr-9'").fetchone()[0] == 2


def test_a_bill_with_no_origin_chamber_fails_the_run_naming_the_file(people, web, tmp_path):
    publish(web[0], lambda name, xml: xml.replace("<originChamber>House</originChamber>", "") if name == "BILLSTATUS-117hconres1.xml" else xml,
            congress=117, fixtures=BILLS_117)

    with pytest.raises(ValueError, match="BILLSTATUS-117hconres1.xml"):
        load(people, web, tmp_path, congress=117)


def test_a_congress_govinfo_has_not_published_loads_no_bills_and_passes_in_its_first_month(people, web, tmp_path):
    assert load(people, web, tmp_path, congress=120, today=date(2027, 1, 3)) == {"files": 0, "bills": 0, "not_published": list(TYPES)}


def test_a_kind_govinfo_has_not_published_is_left_out_while_the_others_load(people, web, tmp_path):
    publish(web[0], congress=120)
    (web[0] / "bulkdata/BILLSTATUS/120/sconres/BILLSTATUS-120-sconres.zip").unlink()
    assert not (web[0] / "bulkdata/BILLSTATUS/120/sconres/BILLSTATUS-120-sconres.zip").exists()

    result = load(people, web, tmp_path, congress=120, today=date(2027, 1, 10))

    assert result == {"files": 3, "bills": 3, "not_published": ["sconres"]}


def test_a_404_a_month_after_the_congress_convened_still_fails(people, web, tmp_path):
    with pytest.raises(urllib.error.HTTPError):
        load(people, web, tmp_path, congress=120, today=date(2027, 2, 3))


def test_a_404_for_a_past_congress_still_fails(people, web, tmp_path):
    with pytest.raises(urllib.error.HTTPError):
        load(people, web, tmp_path, congress=119, today=date(2027, 1, 4))


def test_another_error_in_a_congresss_first_month_still_fails(people, web, refuse, tmp_path):
    refuse["/bulkdata/BILLSTATUS/120/hr/BILLSTATUS-120-hr.zip"] = 500

    with pytest.raises(urllib.error.HTTPError) as raised:
        load(people, web, tmp_path, congress=120, today=date(2027, 1, 4))
    assert raised.value.code == 500


def test_a_kind_govinfo_published_that_then_answers_404_still_fails_in_the_first_month(people, web, tmp_path):
    publish(web[0], congress=120)
    assert load(people, web, tmp_path, congress=120, today=date(2027, 1, 5)) == {"files": 3, "bills": 3}
    (web[0] / "bulkdata/BILLSTATUS/120/sconres/BILLSTATUS-120-sconres.zip").unlink()

    with pytest.raises(urllib.error.HTTPError):
        load(people, web, tmp_path, congress=120, today=date(2027, 1, 6))
