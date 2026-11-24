import psycopg
import pytest

from conftest import ROSTER, SOURCES

SAID = {"person_id": "H000001", "bill_id": "us-119-hr-1", "position": "nay", "stated_at": "2025-02-01",
        "quote": "I will vote no on this bill.", "scope": "passage", "source_kind": "statement"}


@pytest.fixture
def record(con):
    """People, one bill, and one House passage vote on it: H000001 voted Yea, R000001 voted Nay."""
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES ('us-119-hr-1', 'us-house', '119', 'H.R. 1')")
    for vote, question in (("us-119-1-h-1", "On Passage"), ("us-119-1-h-9", "On Agreeing to the Amendment")):
        con.execute("INSERT INTO vote_event (id, body_id, bill_id, date, question, result) VALUES (%s, 'us-house', 'us-119-hr-1', '2025-02-11', %s, 'Passed')",
                    (vote, question))
        con.execute("INSERT INTO vote_position VALUES (%s, 'H000001', 'Yea'), (%s, 'R000001', 'Nay')", (vote, vote))
    con.commit()
    return con


@pytest.fixture
def page(web):
    (web[0] / "statement.html").write_text("<p>I will vote no on this bill.</p>")
    return f"{web[1]}/statement.html"


def said(con, archive, page, editor="editor one", **changes):
    """Propose a stated position and approve it. Returns the stated_position id."""
    from sbm_data import editorial

    item = editorial.propose_position(con, archive, {**SAID, **changes}, page, created_by="editor one")
    return editorial.approve(con, item, editor)


def flips(con):
    return con.execute("SELECT person_id, vote_event_id, said, voted FROM said_not_voted ORDER BY 1, 2").fetchall()


def test_a_proposal_waits_in_the_queue_with_a_saved_copy_of_its_source(record, page, tmp_path):
    from sbm_data import editorial

    item = editorial.propose_position(record, tmp_path / "archive", SAID, page, created_by="agent")

    kind, status, created_by, copy = record.execute(
        "SELECT r.kind, r.status, r.created_by, f.archive_path FROM review_item r JOIN fetch_log f ON f.id = r.source_fetch_id"
        " WHERE r.id = %s", (item,)).fetchone()
    assert (kind, status, created_by) == ("stated_position", "pending", "agent")
    assert open(copy).read() == "<p>I will vote no on this bill.</p>"
    assert record.execute("SELECT count(*) FROM stated_position").fetchone()[0] == 0
    assert flips(record) == []


def test_a_position_without_a_source_link_is_rejected(record, tmp_path):
    from sbm_data import editorial

    with pytest.raises(ValueError, match="source link"):
        editorial.propose_position(record, tmp_path / "archive", SAID, "", created_by="editor one")
    with pytest.raises(psycopg.errors.NotNullViolation):
        record.execute("INSERT INTO stated_position (person_id, bill_id, position) VALUES ('H000001', 'us-119-hr-1', 'nay')")


def test_a_source_that_cannot_be_fetched_stops_the_proposal(record, web, tmp_path):
    import urllib.error

    from sbm_data import editorial

    with pytest.raises(urllib.error.HTTPError):
        editorial.propose_position(record, tmp_path / "archive", SAID, f"{web[1]}/gone.html", created_by="editor one")
    record.rollback()
    assert record.execute("SELECT count(*) FROM review_item").fetchone()[0] == 0


def test_approving_needs_a_named_reviewer(record, page, tmp_path):
    from sbm_data import editorial

    item = editorial.propose_position(record, tmp_path / "archive", SAID, page, created_by="agent")
    with pytest.raises(ValueError, match="reviewer"):
        editorial.approve(record, item, "")
    with pytest.raises(psycopg.errors.CheckViolation):
        record.execute("UPDATE review_item SET status = 'approved' WHERE id = %s", (item,))


def test_said_nay_then_voted_yea_on_passage_is_a_flip(record, page, tmp_path):
    position = said(record, tmp_path / "archive", page)

    assert flips(record) == [("H000001", "us-119-1-h-1", "nay", "yea")]
    assert record.execute("SELECT r.status, r.decided_by FROM stated_position s JOIN review_item r ON r.id = s.review_item_id"
                          " WHERE s.id = %s", (position,)).fetchone() == ("approved", "editor one")


@pytest.mark.parametrize("changes", [
    {"position": "leaning_nay"},              # not a commitment
    {"stated_at": "2025-02-11"},              # the day of the vote is not before it
    {"stated_at": "2025-03-01"},              # after the vote
    {"position": "yea"},                      # said yea, voted yea
    {"scope": "amendment"},                   # about an amendment we cannot tell apart yet
    {"person_id": "S000001"},                 # did not vote in this roll call
])
def test_these_are_not_flips(record, page, tmp_path, changes):
    said(record, tmp_path / "archive", page, **changes)

    assert flips(record) == []


def test_a_position_nobody_approved_is_not_a_flip(record, page, tmp_path):
    from sbm_data import editorial

    editorial.propose_position(record, tmp_path / "archive", SAID, page, created_by="agent")
    record.execute("INSERT INTO stated_position (person_id, bill_id, position, stated_at, source_url)"
                   " VALUES ('H000001', 'us-119-hr-1', 'nay', '2025-02-01', 'https://example.org/x')")

    assert flips(record) == []


def test_a_change_of_mind_before_the_vote_is_not_a_flip(record, page, tmp_path):
    said(record, tmp_path / "archive", page)
    said(record, tmp_path / "archive", page, position="yea", stated_at="2025-02-05", quote="I have decided to support it.")

    assert flips(record) == []


def test_a_later_leaning_statement_withdraws_the_commitment(record, page, tmp_path):
    said(record, tmp_path / "archive", page)
    said(record, tmp_path / "archive", page, position="undecided", stated_at="2025-02-05")

    assert flips(record) == []


def test_not_voting_is_not_a_flip(record, page, tmp_path):
    record.execute("UPDATE vote_position SET option = 'Not Voting' WHERE person_id = 'H000001'")
    said(record, tmp_path / "archive", page)

    assert flips(record) == []


def test_a_rejected_proposal_never_becomes_a_position(record, page, tmp_path):
    from sbm_data import editorial

    item = editorial.propose_position(record, tmp_path / "archive", SAID, page, created_by="agent")
    editorial.reject(record, item, "editor one", "The quote is about a different bill.")

    assert record.execute("SELECT status, decided_by, decision_note FROM review_item").fetchone() == (
        "rejected", "editor one", "The quote is about a different bill.")
    assert record.execute("SELECT count(*) FROM stated_position").fetchone()[0] == 0
    with pytest.raises(ValueError, match="already rejected"):
        editorial.approve(record, item, "editor one")


def test_a_correction_is_kept_with_what_was_wrong_and_what_is_right(record):
    from sbm_data import editorial

    editorial.correct(record, "stated_position", "12", "Dated Feb. 1.", "The statement was made Feb. 3.", "editor one")

    assert record.execute("SELECT entity_type, entity_id, was, now_is, created_by, published_at IS NOT NULL FROM correction").fetchone() == (
        "stated_position", "12", "Dated Feb. 1.", "The statement was made Feb. 3.", "editor one", True)
