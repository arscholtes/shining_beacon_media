import zipfile

import pytest

from conftest import FIXTURES, ROSTER, SOURCES

TYPES = ("hr", "s", "hjres", "sjres", "hconres", "sconres", "hres", "sres")


def publish(served, edit=lambda name, xml: xml):
    """Write the eight zips where GovInfo keeps them. `edit` may change or drop (return None) a file."""
    for t in TYPES:
        folder = served / "bulkdata" / "BILLSTATUS" / "119" / t
        folder.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(folder / f"BILLSTATUS-119-{t}.zip", "w") as z:
            for f in sorted((FIXTURES / "billstatus" / t).glob("*.xml")):
                xml = edit(f.name, f.read_text())
                if xml is not None:
                    z.writestr(f.name, xml)


@pytest.fixture
def people(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    return con


def load(con, web, tmp_path):
    from sbm_data.loaders import govinfo_bills

    return govinfo_bills.load(con, tmp_path / "archive", 119, base_url=web[1])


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
    assert people.execute("SELECT count(*) FROM bill_action").fetchone()[0] == 6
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
    db.add_source(people, "govinfo-billstatus", "placeholder so the person can be removed and restored", None)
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
