# Coverage — what's filled, what's next

## Filled now
- **Federal legislature:** all members since 1789, terms, districts, parties; current committees;
  120th Congress roster from congress-watch (10 House races were uncalled on Nov 16, 2026).
- **Executive:** every president and vice president; 15 departments as bodies.
- **Judicial:** Supreme Court (9 justices as of mid-2026 — verify), 13 courts of appeals,
  94 district/territorial courts with the states and territories each covers.
- **States:** 50 states + DC + Puerto Rico legislators (current and retired), governors,
  lieutenant governors, AGs, secretaries of state; state committees and memberships.
- **Local:** 1,831 cities from Open States with mayors where listed. Counties as jurisdictions.
- **Territories:** Guam, USVI, American Samoa and CNMI as jurisdictions, their legislatures
  as bodies with seat counts; their delegates to Congress are in. **Their legislators are not
  yet sourced** (no open dataset covers them).

## Next, in order (needs keys or a network that reaches these hosts)
| Data | Source | Key | Loader |
|---|---|---|---|
| Federal bills, actions, cosponsors | api.congress.gov | free key | `apis.congress_gov_bills` |
| House/Senate roll calls (current) | api.congress.gov / senate.gov XML | free key | `apis.house_roll_calls` |
| Every roll call since 1789 + member positions | voteview.com CSVs | none | `apis.voteview_rollcalls` |
| Executive orders, proposed rules, comment deadlines | federalregister.gov API | none | `apis.federal_register` |
| State bills & votes | v3.openstates.org | free key | `apis.openstates_bills` |
| Campaign finance | api.open.fec.gov | free key | `apis.fec_totals` |
| Supreme Court opinions | CourtListener | free token | `apis.courtlistener_scotus` |
| Every federal judge since 1789 | fjc.gov judges.csv | none | `apis.fjc_judges` |
| County/city councils & school boards nationwide | no complete free source — Census of Governments lists the governments; officials need Ballotpedia/Cicero (paid) or our own collection | — | — |
| Puerto Rico municipios, territorial county-equivalents | Census | none | — |
| Stated positions ("said") | our reporters + member social posts | — | editorial workflow |
| Social posts | each platform's API (terms vary — check before storing/restyling posts) | varies | — |

The build machine used on 2026-11-23 could reach GitHub only, so everything above is
written against the public docs but untested.
