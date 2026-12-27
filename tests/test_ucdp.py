"""UCDP's armed conflicts, the parties on each side, and its candidate events, read from its downloads page."""
import os
import zipfile

import pytest

from conftest import FIXTURES, ROOT

UCDP = FIXTURES / "ucdp"
ZIPS = (("ucdpprio/ucdp-prio-acd-261-csv.zip", "UcdpPrioConflict_v26_1.csv"), ("dyadic/ucdp-dyadic-261-csv.zip", "Dyadic_v26_1.csv"))
EVENT_FILES = ("GEDEvent_v26_01_26_09.csv", "GEDEvent_v26_0_10.csv", "GEDEvent_v26_0_11.csv")
DAVIES = ("Shawn Davies, Therése Pettersson, Magnus Öberg, Organized violence 1989–2025, and violent political protests,"
          " Journal of Peace Research, 2026. https://doi.org/10.1093/jopres/xjag046")
DEMSCORE = "UCDP is part of and funded by DEMSCORE, national research infrastructure grant 2021-00162 from the Swedish Research Council."
# One real event UCDP places in the United Arab Emirates (Iran's strike on Abu Dhabi, Feb. 28, 2026), cut from its January–September file.
UAE_EVENT = (UCDP / "uae_event_622606.csv").read_text(encoding="utf-8")
YEMEN_2025 = '14595,230,Yemen (North Yemen),Government of Yemen (North Yemen),123,"",Forces of the Presidential Leadership Council,6254,'


def publish(served, edit=lambda name, text: text, later=0):
    """Lay UCDP's downloads page and files out where ucdp.uu.se keeps them, from the fixtures.
    `edit` may change a file's text; `later` moves every file's time forward, as a new release would."""
    downloads = served / "downloads"
    for folder in ("ucdpprio", "dyadic", "candidateged"):
        (downloads / folder).mkdir(parents=True, exist_ok=True)
    written = [downloads / "index.html"]
    written[0].write_text(edit("downloads.html", (UCDP / "downloads.html").read_text(encoding="utf-8")), encoding="utf-8")
    for zipped, member in ZIPS:
        with zipfile.ZipFile(downloads / zipped, "w") as z:
            z.writestr(member, edit(member, (UCDP / member).read_text(encoding="utf-8")))
        written.append(downloads / zipped)
    for name in EVENT_FILES:
        (downloads / "candidateged" / name).write_text(edit(name, (UCDP / name).read_text(encoding="utf-8")), encoding="utf-8")
        written.append(downloads / "candidateged" / name)
    if later:
        for path in written:
            stamp = path.stat().st_mtime + later
            os.utime(path, (stamp, stamp))


def replaced(text, old, new):
    """`text` with `old` replaced once; fails the test when `old` is not there, so an edit that misses is seen."""
    assert text.count(old) == 1, f"expected one {old!r}"
    return text.replace(old, new)


def load(con, web, tmp_path):
    from sbm_data.loaders import ucdp

    return ucdp.load(con, tmp_path / "archive", base_url=web[1])


def with_uae_event(file):
    """An edit for publish() that adds the UAE event to one candidate events file."""
    return lambda name, text: text + UAE_EVENT if name == file else text


def states(con, conflict, year):
    return con.execute("SELECT side, name, role, state_code, flag FROM conflict_party WHERE conflict_id = %s AND year = %s"
                       " ORDER BY side, role, name", (conflict, year)).fetchall()


def parties(con, conflict, year):
    return con.execute("SELECT side, name, role FROM conflict_party WHERE conflict_id = %s AND year = %s ORDER BY side, role, name",
                       (conflict, year)).fetchall()


def test_each_conflict_and_each_of_its_years_load_from_the_yearly_file(con, web, tmp_path):
    publish(web[0])

    result = load(con, web, tmp_path)

    assert result == {"conflicts": 3, "conflict_years": 4, "parties": 20, "events": 8}
    assert con.execute("SELECT id, location, incompatibility, territory_name, start_date, start_prec, gwno_loc, region, source_id"
                       " FROM armed_conflict ORDER BY id").fetchall() == [
        ("228", "Egypt, Iraq, Israel, Jordan, Lebanon, Syria", "1", "Palestine", "1948-04-15", "1", "645, 651, 652, 660, 663, 666", "2", "ucdp"),
        ("230", "Yemen (North Yemen)", "2", None, "1948-03-15", "1", "678", "2", "ucdp"),
        ("410", "Guinea-Bissau", "2", None, "1998-06-07", "1", "404", "4", "ucdp")]
    assert con.execute("SELECT conflict_id, year, intensity_level, cumulative_intensity, type_of_conflict, start_date2, start_prec2,"
                       " ep_end, ep_end_date, ep_end_prec, version FROM armed_conflict_year ORDER BY conflict_id, year").fetchall() == [
        ("228", 1948, "2", "1", "2", "1948-04-15", "1", "0", None, None, "26.1"),
        ("230", 2024, "1", "1", "4", "2008-07-16", "1", "0", None, None, "26.1"),
        ("230", 2025, "1", "1", "4", "2008-07-16", "1", "0", None, None, "26.1"),
        ("410", 1998, "1", "0", "4", "1998-06-07", "1", "0", None, None, "26.1")]


def test_each_party_is_one_row_in_ucdps_own_name_with_its_side_and_whether_it_is_primary_or_secondary(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)

    assert parties(con, "230", 2025) == [
        ("A", "Government of Yemen (North Yemen)", "primary"),
        ("B", "Forces of the Presidential Leadership Council", "primary"),
        ("B", "Government of Bahrain", "secondary"),
        ("B", "Government of Saudi Arabia", "secondary"),
        ("B", "Government of United Arab Emirates", "secondary")]
    assert parties(con, "410", 1998) == [
        ("A", "Government of Guinea-Bissau", "primary"),
        ("A", "Government of Guinea", "secondary"),
        ("A", "Government of Senegal", "secondary"),
        ("B", "Military Junta for the Consolidation of Democracy, Peace and Justice", "primary")]
    assert parties(con, "228", 1948) == [
        ("A", "Government of Egypt", "primary"), ("A", "Government of Iraq", "primary"), ("A", "Government of Jordan", "primary"),
        ("A", "Government of Lebanon", "primary"), ("A", "Government of Syria", "primary"), ("B", "Government of Israel", "primary")]
    assert con.execute("SELECT DISTINCT source_id FROM conflict_party").fetchall() == [("ucdp",)]


def test_a_newer_release_replaces_a_years_parties_and_drops_the_years_and_conflicts_it_no_longer_lists(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)
    con.commit()

    def newer(name, text):
        if name == "Dyadic_v26_1.csv":
            line = next(line for line in text.splitlines() if line.startswith(YEMEN_2025) and ",2025," in line)
            text = replaced(text, line, replaced(replaced(line, "Government of Bahrain, ", ""), '"670, 692, 696"', '"670, 696"'))
        if name in ("Dyadic_v26_1.csv", "UcdpPrioConflict_v26_1.csv"):
            text = "\n".join(line for line in text.split("\n") if ",2024," not in line and "Guinea-Bissau" not in line)
        return text
    publish(web[0], newer, later=60)
    load(con, web, tmp_path)

    assert [p[1] for p in parties(con, "230", 2025) if p[2] == "secondary"] == ["Government of Saudi Arabia", "Government of United Arab Emirates"]
    assert con.execute("SELECT conflict_id, year FROM armed_conflict_year ORDER BY conflict_id, year").fetchall() == [("228", 1948), ("230", 2025)]
    assert con.execute("SELECT count(*) FROM conflict_party WHERE (conflict_id, year) IN (('230', 2024), ('410', 1998))").fetchone()[0] == 0
    assert [r[0] for r in con.execute("SELECT id FROM armed_conflict ORDER BY id")] == ["228", "230"]


def test_events_load_from_every_candidate_file_and_a_later_release_replaces_an_earlier_one(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)

    assert con.execute("SELECT id, release FROM conflict_event ORDER BY id").fetchall() == [
        ("638400", "v26_01_26_09"), ("638401", "v26_01_26_09"), ("643929", "v26_0_10"), ("643933", "v26_0_10"),
        ("647136", "v26_0_10"), ("647140", "v26_0_10"), ("651030", "v26_0_11"), ("651196", "v26_0_11")]
    assert con.execute("SELECT type_of_violence, code_status, conflict_id, side_a, side_b, date_start, date_end, date_prec,"
                       " country, country_id, adm_1, latitude, longitude, where_prec, deaths_a, deaths_b, deaths_civilians, deaths_unknown,"
                       " best, low, high, number_of_sources, source_id FROM conflict_event WHERE id = '643933'").fetchone() == (
        "1", "Check geography", "230", "Government of Yemen (North Yemen)", "Forces of the Presidential Leadership Council",
        "2026-10-01", "2026-10-01", "1", "Yemen (North Yemen)", "678", "Taiz governorate", 13.5, 44.0, "4", 63, 0, 0, 0,
        63, 63, 63, 3, "ucdp")
    assert con.execute("SELECT side_b FROM conflict_event WHERE id = '643929'").fetchone() == ("FRN",)
    assert con.execute("SELECT source_article FROM conflict_event WHERE id = '643933'").fetchone()[0].startswith(
        '"Anadolu Agency,2026-10-01,Yemeni army says over 100 Houthis killed in major clashes across Taiz over past 24 hours";"Barran Press,')


def test_an_immediate_second_run_downloads_nothing_and_writes_nothing(con, web, tmp_path):
    from sbm_data import db

    publish(web[0])
    load(con, web, tmp_path)
    con.commit()
    db.changed.clear()

    load(con, web, tmp_path)

    assert dict(db.changed) == {}
    statuses = [r[0] for r in con.execute("SELECT status FROM fetch_log ORDER BY id")]
    assert statuses == [200] * 6 + [304] * 6


def test_ucdp_is_one_source_with_its_licence_and_the_citations_its_downloads_page_asks_for(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)

    name, url, licence, citation = con.execute("SELECT name, url, license, citation FROM source WHERE id = 'ucdp'").fetchone()

    assert (name, url, licence) == ("Uppsala Conflict Data Program (UCDP)", "https://ucdp.uu.se/downloads/", "CC BY 4.0")
    assert citation.split("\n\n") == [
        "\n".join(["UCDP/PRIO Armed Conflict Dataset version 26.1", DAVIES,
                   "Gleditsch, Nils Petter, Peter Wallensteen, Mikael Eriksson, Margareta Sollenberg, and Håvard Strand (2002)"
                   " Armed Conflict 1946-2001: A New Dataset. Journal of Peace Research 39(5).", DEMSCORE]),
        "\n".join(["UCDP Dyadic Dataset version 26.1", DAVIES,
                   "Harbom, Lotta, Erik Melander & Peter Wallensteen (2008) Dyadic Dimensions of Armed Conflict, 1946-2007."
                   " Journal of Peace Research 45(5).", DEMSCORE]),
        "\n".join(["UCDP Candidate Events Dataset (UCDP Candidate) version 26.0.X",
                   "Hegre, Håvard, Mihai Croicu, Kristine Eck, and Stina Högbladh (July 2020) Introducing the UCDP Candidate Events Dataset."
                   " Research & Politics", DEMSCORE])]


def test_a_supporting_state_list_whose_names_and_codes_disagree_fails_the_run_naming_the_dyad(con, web, tmp_path):
    def disagree(name, text):
        if name != "Dyadic_v26_1.csv":
            return text
        line = next(line for line in text.splitlines() if line.startswith(YEMEN_2025) and ",2025," in line)
        return replaced(text, line, replaced(line, '"670, 692, 696"', '"670, 692"'))
    publish(web[0], disagree)

    with pytest.raises(ValueError, match="dyad 14595 in 2025"):
        load(con, web, tmp_path)


def test_a_conflict_whose_years_disagree_on_where_it_is_fails_the_run_naming_it(con, web, tmp_path):
    def disagree(name, text):
        if name != "UcdpPrioConflict_v26_1.csv":
            return text
        line = next(line for line in text.splitlines() if line.startswith("230,") and ",2024," in line)
        return replaced(text, line, replaced(line, "1948-03-15", "1948-03-16"))
    publish(web[0], disagree)

    with pytest.raises(ValueError, match="conflict 230.*start_date"):
        load(con, web, tmp_path)


def test_an_event_whose_date_carries_a_time_fails_the_run_naming_it(con, web, tmp_path):
    def timed(name, text):
        if name != "GEDEvent_v26_0_11.csv":
            return text
        return replaced(text, "2026-11-13 00:00:00.000,2026-11-13", "2026-11-13 06:00:00.000,2026-11-13")
    publish(web[0], timed)

    with pytest.raises(ValueError, match="651196"):
        load(con, web, tmp_path)


def test_a_downloads_page_missing_one_of_the_three_datasets_fails_the_run_naming_it(con, web, tmp_path):
    publish(web[0], lambda name, text: replaced(text, 'id="dyadic"', 'id="dyadic-moved"') if name == "downloads.html" else text)

    with pytest.raises(ValueError, match="dyadic"):
        load(con, web, tmp_path)


def test_each_government_carries_its_state_code_and_flag_and_an_armed_group_neither(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)

    assert states(con, "228", 1948) == [
        ("A", "Government of Egypt", "primary", 651, "eg"), ("A", "Government of Iraq", "primary", 645, "iq"),
        ("A", "Government of Jordan", "primary", 663, "jo"), ("A", "Government of Lebanon", "primary", 660, "lb"),
        ("A", "Government of Syria", "primary", 652, "sy"), ("B", "Government of Israel", "primary", 666, "il")]
    assert states(con, "410", 1998)[0] == ("A", "Government of Guinea-Bissau", "primary", 404, "gw")
    assert states(con, "410", 1998)[-1] == ("B", "Military Junta for the Consolidation of Democracy, Peace and Justice", "primary", None, None)


def test_a_supporting_state_takes_its_code_from_an_event_in_its_country_and_one_no_file_settles_has_none(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)

    assert states(con, "230", 2025)[2:] == [
        ("B", "Government of Bahrain", "secondary", None, None),
        ("B", "Government of Saudi Arabia", "secondary", 670, "sa"),
        ("B", "Government of United Arab Emirates", "secondary", None, None)]
    assert states(con, "410", 1998)[1:3] == [
        ("A", "Government of Guinea", "secondary", None, None), ("A", "Government of Senegal", "secondary", None, None)]


def test_the_one_code_a_supporting_list_leaves_belongs_to_the_one_state_it_leaves_uncoded(con, web, tmp_path):
    publish(web[0], with_uae_event("GEDEvent_v26_01_26_09.csv"))
    load(con, web, tmp_path)

    for year in (2024, 2025):
        assert states(con, "230", year)[2:] == [
            ("B", "Government of Bahrain", "secondary", 692, "bh"),
            ("B", "Government of Saudi Arabia", "secondary", 670, "sa"),
            ("B", "Government of United Arab Emirates", "secondary", 696, "ae")]


def test_a_supporting_states_code_fills_in_when_a_later_release_places_an_event_in_its_country(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)
    assert states(con, "230", 2025)[2][3:] == (None, None)
    publish(web[0], with_uae_event("GEDEvent_v26_0_11.csv"), later=60)

    load(con, web, tmp_path)

    assert [s[3:] for s in states(con, "230", 2025)[2:]] == [(692, "bh"), (670, "sa"), (696, "ae")]


def test_parties_stored_without_codes_get_them_on_the_next_run_though_no_file_changed(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)
    con.execute("UPDATE conflict_party SET state_code = NULL, flag = NULL")
    con.commit()

    load(con, web, tmp_path)

    statuses = [r[0] for r in con.execute("SELECT status FROM fetch_log ORDER BY id")]
    assert statuses == [200] * 6 + [304] * 6
    assert states(con, "228", 1948)[-1] == ("B", "Government of Israel", "primary", 666, "il")


def test_a_name_ucdp_gives_two_state_codes_fails_the_run_naming_it(con, web, tmp_path):
    publish(web[0], lambda name, text: replaced(text, '"651,  645,  663', '"651,  646,  663') if name == "Dyadic_v26_1.csv" else text)

    with pytest.raises(ValueError, match="Government of Iraq two state codes, 645 and 646"):
        load(con, web, tmp_path)


def test_a_supporting_list_without_the_code_of_a_state_it_names_fails_the_run_naming_the_dyad(con, web, tmp_path):
    def edit(name, text):
        if name == "Dyadic_v26_1.csv":
            return replaced(text, ',2025,1,4,2015-03-07,1,2015-03-24,1,678,"","","670, 692, 696"', ',2025,1,4,2015-03-07,1,2015-03-24,1,678,"","","670, 692, 697"')
        return with_uae_event("GEDEvent_v26_01_26_09.csv")(name, text)
    publish(web[0], edit)

    with pytest.raises(ValueError, match="dyad 14595 in 2025.*United Arab Emirates.*696"):
        load(con, web, tmp_path)


def test_a_government_list_whose_names_and_codes_differ_in_number_fails_the_run_naming_the_dyad(con, web, tmp_path):
    publish(web[0], lambda name, text: replaced(text, '"651,  645,  663,  660,  652"', '"651,  645,  663,  660"') if name == "Dyadic_v26_1.csv" else text)

    with pytest.raises(ValueError, match="dyad 454 in 1948 names 5 parties in side_a but gives 4 codes in gwno_a"):
        load(con, web, tmp_path)


def test_a_state_code_the_flag_table_does_not_hold_fails_the_run_naming_it(con, web, tmp_path):
    publish(web[0], lambda name, text: replaced(text, ',1,404,"433, 438"', ',1,999,"433, 438"') if name == "Dyadic_v26_1.csv" else text)

    with pytest.raises(ValueError, match="state code 999, for Government of Guinea-Bissau, has no entry"):
        load(con, web, tmp_path)


def test_every_flag_the_table_names_is_served_by_the_website_beside_flag_icons_licence():
    from sbm_data.loaders.ucdp import FLAGS

    served = ROOT / "web" / "public" / "flags"
    assert {p.stem for p in served.glob("*.svg")} == {f for f in FLAGS.values() if f}
    licence = (served / "LICENSE").read_text(encoding="utf-8")
    assert licence.startswith("The MIT License (MIT)") and "Copyright (c) 2013 Panayiotis Lipiridis" in licence


def test_flag_icons_is_a_source_with_its_licence_and_the_notice_that_licence_asks_for(con, web, tmp_path):
    publish(web[0])
    load(con, web, tmp_path)

    assert con.execute("SELECT name, url, license, citation FROM source WHERE id = 'flag-icons'").fetchone() == (
        "flag-icons 7.10.0", "https://github.com/lipis/flag-icons", "MIT", "Copyright (c) 2013 Panayiotis Lipiridis")
