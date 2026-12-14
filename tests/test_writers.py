"""The writers' fact sheet and the checker that reads a draft before a person does.

A writer is handed a fact sheet and has no other source of facts. The checker is plain code: a number, date, name or
quotation in a draft that the sheet does not hold fails the draft, on the first round and on every rewrite."""
import pytest

from test_roll_calls import load, people, site  # noqa: F401  (fixtures)

VOTE = "us-119-1-h-1"


@pytest.fixture
def sheet(people, site, tmp_path):
    from sbm_data import writers

    load(people, site, tmp_path)
    return writers.fact_sheet(people, VOTE)


def draft(**over):
    """A draft that says only what the sample vote's sheet holds."""
    base = {
        "writer": "made-up-writer",
        "headline": "The Example Roads Act fails in the House",
        "summary": "A vote of 1 to 1 was not enough.",
        "body": "On February 11, 2025, the House voted on passage of H.R. 1. The count was 1 yea and 1 nay, and the bill failed.",
        "sources": [{"says": "The count was 1 yea and 1 nay", "fact": "yea"}, {"says": "the bill failed", "fact": "result"}],
    }
    return {**base, **over}


def problems(sheet, **over):
    from sbm_data import writers

    return writers.check(draft(**over), sheet)


def test_a_roll_calls_fact_sheet_holds_the_vote_as_its_source_gives_it(sheet):
    facts = {fact["id"]: fact["value"] for fact in sheet["facts"]}
    assert sheet["story"] == {"kind": "roll_call", "id": VOTE}
    assert (facts["question"], facts["motion"], facts["result"]) == ("On Passage", "Example Roads Act", "Failed")
    assert (facts["yea"], facts["nay"], facts["present"], facts["not_voting"]) == (1, 1, 0, 0)
    assert (facts["bill"], facts["chamber"], facts["date"]) == ("H.R. 1", "U.S. House of Representatives", "February 11, 2025")


def test_every_fact_carries_the_link_to_its_source(sheet):
    assert sheet["facts"]
    assert all(fact["source"].startswith("http") for fact in sheet["facts"])


def test_the_sheet_names_each_member_and_their_answer_in_the_sources_word(sheet, people):
    held = {row[0]: row[1] for row in people.execute(
        "SELECT p.name, vp.option FROM vote_position vp JOIN person p ON p.id = vp.person_id WHERE vp.vote_event_id = %s", (VOTE,))}
    assert {person["name"]: person["answer"] for person in sheet["people"]} == held
    assert set(held.values()) == {"Yea", "Nay"}


def test_the_sheet_says_what_the_bill_does_and_where_it_stands_from_the_bills_own_page(people, site, tmp_path):
    from sbm_data import writers

    load(people, site, tmp_path)
    people.execute("""UPDATE bill SET summary = '<p><strong>Example Roads Act</strong></p><p>This bill repairs 12 made-up roads &amp; bridges.</p>',
                      status_text = 'Became Public Law No: 119-999.', law_number = '119-999', url = 'https://example.org/bill/hr1'
                      WHERE id = 'us-119-hr-1'""")
    facts = {fact["id"]: fact for fact in writers.fact_sheet(people, VOTE)["facts"]}
    assert facts["bill_summary"]["value"] == "Example Roads Act This bill repairs 12 made-up roads & bridges."
    assert (facts["bill_status"]["value"], facts["law_number"]["value"]) == ("Became Public Law No: 119-999.", "119-999")
    assert {facts[key]["source"] for key in ("bill_summary", "bill_status", "law_number")} == {"https://example.org/bill/hr1"}


def test_the_sheet_names_a_renamed_bill_by_its_current_title_and_says_what_it_was_introduced_as(people, site, tmp_path):
    from sbm_data import writers

    load(people, site, tmp_path)
    people.execute("""UPDATE bill SET title = 'Example Continuing Appropriations Act, 2027', short_title = 'Example Roads Act'
                      WHERE id = 'us-119-hr-1'""")
    facts = {fact["id"]: fact for fact in writers.fact_sheet(people, VOTE)["facts"]}
    assert facts["bill_title"]["value"] == "Example Continuing Appropriations Act, 2027"
    assert facts["bill_introduced_as"]["value"] == "Example Roads Act"
    assert facts["bill_introduced_as"]["label"] == "The name the bill was introduced under, before its title changed"


def test_a_bill_still_called_what_it_was_introduced_as_has_one_name_on_the_sheet(people, site, tmp_path):
    from sbm_data import writers

    load(people, site, tmp_path)
    people.execute("UPDATE bill SET title = 'Example Roads Act', short_title = 'Example Roads Act' WHERE id = 'us-119-hr-1'")
    facts = {fact["id"]: fact["value"] for fact in writers.fact_sheet(people, VOTE)["facts"]}
    assert facts["bill_title"] == "Example Roads Act"
    assert "bill_introduced_as" not in facts


def test_a_bill_whose_two_titles_differ_only_in_punctuation_or_capitals_has_one_name_on_the_sheet(people, site, tmp_path):
    from sbm_data import writers

    load(people, site, tmp_path)
    people.execute("UPDATE bill SET title = %s, short_title = %s WHERE id = 'us-119-hr-1'",
                   ("Example Veterans' Roads-Rail Act", "Example veterans’ Roads–Rail Act."))
    facts = {fact["id"]: fact["value"] for fact in writers.fact_sheet(people, VOTE)["facts"]}
    assert facts["bill_title"] == "Example Veterans' Roads-Rail Act"
    assert "bill_introduced_as" not in facts


def test_a_bill_the_record_has_no_summary_for_gets_none_on_the_sheet(sheet):
    assert not {"bill_summary", "bill_status", "law_number"} & {fact["id"] for fact in sheet["facts"]}


def test_the_sheet_counts_the_answers_within_each_party(sheet):
    from collections import Counter

    counted = Counter((person["answer"], person["party"]) for person in sheet["people"] if person["party"])
    facts = {fact["id"]: fact["value"] for fact in sheet["facts"]}
    assert counted
    for (answer, party), count in counted.items():
        assert facts[f"count_{answer}_{party}".lower().replace(" ", "_")] == count


def test_a_roll_call_the_record_does_not_hold_has_no_fact_sheet(people):
    from sbm_data import writers

    with pytest.raises(LookupError):
        writers.fact_sheet(people, "no-such-roll-call")


def test_a_draft_that_says_only_what_its_sheet_holds_passes(sheet):
    assert problems(sheet) == []


def test_a_number_that_is_not_on_the_sheet_fails_the_draft(sheet):
    found = problems(sheet, summary="A vote of 218 to 1 was not enough.")
    assert len(found) == 1 and "218" in found[0]


def test_a_number_written_as_a_word_is_checked_like_any_other(sheet):
    found = problems(sheet, summary="Only forty-three members answered.")
    assert found == ["The number forty-three is not on the fact sheet."]
    assert problems(sheet, summary="One member said yea and one said nay.") == []


def test_a_date_that_is_not_on_the_sheet_fails_the_draft(sheet):
    found = problems(sheet, body="On February 12, 2025, the House voted on passage of H.R. 1, and the bill failed.")
    assert any("February 12" in problem for problem in found)


def test_a_name_that_is_not_on_the_sheet_fails_the_draft(sheet):
    found = problems(sheet, body="The bill failed, and Zebulon Quartermaine was pleased.")
    assert len(found) == 1 and "Zebulon Quartermaine" in found[0]


def test_a_member_the_sheet_names_may_be_named(sheet):
    name = sheet["people"][0]["name"]
    assert problems(sheet, body=f"The bill failed. {name} answered the roll.") == []


def test_a_name_that_ends_a_sentence_is_not_joined_to_the_next_sentences_first_word(sheet):
    assert problems(sheet, body="The House voted on the Example Roads Act. The bill failed.") == []


def test_a_name_with_a_middle_initial_is_still_read_as_one_name(sheet):
    found = problems(sheet, body="The bill failed, and Zebulon Q. Quartermaine was pleased.")
    assert len(found) == 1 and "Zebulon Q Quartermaine" in found[0]


def test_a_party_the_sheet_names_may_be_written_in_the_plural(sheet):
    party = next(person["party"] for person in sheet["people"] if person["party"])
    assert problems(sheet, body=f"The bill failed. The {party}s answered the roll.") == []
    assert len(problems(sheet, body="The bill failed. The Quartermaines answered the roll.")) == 1


def test_a_name_the_sheet_holds_may_be_written_as_a_possessive(sheet):
    assert problems(sheet, body="The bill failed. The House's record holds the count, and so does the Senate’s.") == []
    assert len(problems(sheet, body="The bill failed. It was Quartermaine's doing.")) == 1


def test_a_quotation_that_is_not_on_the_sheet_fails_the_draft(sheet):
    found = problems(sheet, body="The bill failed. “We will try again in the spring,” the sponsor said.")
    assert any("We will try again in the spring" in problem for problem in found)


def test_words_the_sheet_holds_may_be_quoted(sheet):
    assert problems(sheet, body="The clerk's question was “On Passage” and the bill failed.") == []


def test_a_draft_without_its_source_list_is_refused(sheet):
    assert problems(sheet, sources=[]) == ["The draft has no source list."]
    missing = draft()
    del missing["sources"]
    from sbm_data import writers

    assert writers.check(missing, sheet) == ["The draft has no source list."]


@pytest.mark.parametrize("part", ["headline", "summary", "body"])
def test_a_draft_with_no_headline_summary_or_body_is_refused(sheet, part):
    assert problems(sheet, **{part: ""}) == [f"The draft has no {part}."]
    assert problems(sheet, **{part: "  "}) == [f"The draft has no {part}."]
    missing = draft()
    del missing[part]
    from sbm_data import writers

    assert writers.check(missing, sheet) == [f"The draft has no {part}."]


def test_a_source_line_must_point_at_a_fact_on_the_sheet(sheet):
    found = problems(sheet, sources=[{"says": "the bill failed", "fact": "no-such-fact"}])
    assert len(found) == 1 and "no-such-fact" in found[0]


def test_a_rewrite_is_checked_the_same_as_a_first_draft(sheet):
    first = problems(sheet, summary="A vote of 218 to 1 was not enough.")
    rewrite = problems(sheet, summary="A vote of 218 to 1 was not enough.", round=2, notes="The editor asked for a shorter summary.")
    assert rewrite == first != []


@pytest.mark.parametrize("quoted", ["‘a made-up triumph’", "'a made-up triumph'", "«a made-up triumph»", "„a made-up triumph“"])
def test_a_quotation_in_any_kind_of_quote_marks_is_checked(sheet, quoted):
    found = problems(sheet, body=f"The bill failed. One member called it {quoted}.")
    assert len(found) == 1 and "a made-up triumph" in found[0]


def test_an_apostrophe_is_not_taken_for_a_quote_mark(sheet):
    assert problems(sheet, body="The bill failed. The House's count stands, and so do the members' answers. It wasn't close.") == []


def test_a_district_number_does_not_vouch_for_that_number_elsewhere(sheet):
    stated = {str(fact["value"]) for fact in sheet["facts"]}
    place, number = next((person["place"], person["place"].split("-")[1]) for person in sheet["people"]
                         if person["place"] and "-" in person["place"] and person["place"].split("-")[1] not in stated)
    assert problems(sheet, body=f"The bill failed. The member from {place} answered the roll.") == []
    found = problems(sheet, body=f"The bill failed, and {number} members stayed home.")
    assert len(found) == 1 and number in found[0]


def test_a_draft_that_gives_the_opposite_result_fails(sheet):
    found = problems(sheet, headline="The Example Roads Act passes the House", body="The House voted on H.R. 1, and the bill passed.")
    assert found and all("Failed" in problem for problem in found)


def test_a_number_spelled_with_an_odd_letter_does_not_stop_the_check(sheet):
    assert isinstance(problems(sheet, body="The bill failed, and ſeven members and fıve more looked on."), list)

