"""Tests of the geography loader: the day each state joined the Union, as CRS report R47747 gives it."""
from conftest import SOURCES

# Table 1 of the report, in its order: by date, North Dakota before South Dakota on the day they share.
REPORT_ORDER = ["DE", "PA", "NJ", "GA", "CT", "MA", "MD", "SC", "NH", "VA", "NY", "NC", "RI", "VT", "KY", "TN", "OH",
                "LA", "IN", "MS", "IL", "AL", "ME", "MO", "AR", "MI", "FL", "TX", "IA", "WI", "CA", "MN", "OR", "KS",
                "WV", "NV", "NE", "CO", "ND", "SD", "MT", "WA", "ID", "WY", "UT", "OK", "NM", "AZ", "AK", "HI"]


def _load(con):
    """Run the geography loader on the sample FIPS file."""
    from sbm_data.loaders import geo

    geo.load(con, SOURCES / "fips.csv")


def test_every_state_has_the_day_it_joined_the_union_as_the_report_gives_it(con):
    _load(con)
    admitted = dict(con.execute("SELECT abbr, admitted FROM jurisdiction WHERE type = 'state'").fetchall())
    assert len(admitted) == 50 and None not in admitted.values()
    assert [admitted[s] for s in ("DE", "OH", "ND", "SD", "HI")] == ["1787-12-07", "1803-03-01", "1889-11-02", "1889-11-02", "1959-08-21"]


def test_the_states_in_the_order_they_joined_match_the_report(con):
    _load(con)
    order = [abbr for (abbr,) in con.execute("SELECT abbr FROM jurisdiction WHERE type = 'state' ORDER BY admitted, abbr")]
    assert order == REPORT_ORDER


def test_dc_and_the_territories_have_no_day_they_joined(con):
    _load(con)
    rows = con.execute("SELECT abbr, admitted FROM jurisdiction WHERE type IN ('federal_district', 'territory')").fetchall()
    assert {abbr for abbr, _ in rows} >= {"DC", "PR", "GU", "VI", "AS", "MP"}
    assert [abbr for abbr, admitted in rows if admitted] == []


def test_the_days_are_recorded_as_coming_from_the_report(con):
    _load(con)
    assert con.execute("SELECT url FROM source WHERE id = 'crs-r47747'").fetchone() == ("https://www.congress.gov/crs-product/R47747",)
