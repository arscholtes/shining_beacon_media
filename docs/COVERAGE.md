# Coverage — what's filled, what's next

## Filled now
- **Federal legislature:** all members since 1789, terms, districts, parties; current committees;
  120th Congress roster from congress-watch (10 House races were uncalled on Nov 16, 2026).
- **Executive:** every president and vice president; 15 departments as bodies.
- **Judicial:** Supreme Court (9 justices as of mid-2026 — verify), 13 courts of appeals,
  94 district/territorial courts with the states and territories each covers.
- **States:** 50 states + DC + Puerto Rico legislators (current and retired), governors,
  lieutenant governors, AGs, secretaries of state; state committees and memberships. The day each
  state joined the Union, from Table 1 of CRS report R47747 (no licence stated; cited).
- **Local:** 1,831 cities from Open States with mayors where listed. Counties as jurisdictions.
- **Federal bills and roll calls:** bills, actions and cosponsors from GovInfo's bill status files,
  and roll calls from the Clerk of the House and the Senate. The current Congress is collected on a
  schedule; past ones by `collect.py history`: bills and House roll calls from 2003, Senate roll calls
  from 1989 (see the README's History section). A House roll call past 999, which has no XML file,
  is read from its page on the Clerk's site. Roll calls before those, back to 1789, come from
  Voteview's files, voters matched by ICPSR id or Voteview's Bioguide id (no licence stated; cited).
- **Floor status:** whether the House and the Senate are sitting, and when each returns. The House from the Clerk's
  day file (live.house.gov, undocumented); the Senate from senate.gov's session days, which record a sitting once it
  is over, and while it sits from the Senate Periodical Press Gallery's floor log (dailypress.senate.gov, a Senate
  office's work with no licence notice), typed by hand and some minutes behind the floor.
- **Territories:** Guam, USVI, American Samoa and CNMI as jurisdictions, their legislatures
  as bodies with seat counts; their delegates to Congress are in. **Their legislators are not
  yet sourced** (no open dataset covers them).
- **Portraits:** members of Congress, presidents and Supreme Court justices, linked and never stored. Official photos from unitedstates/images
  (GPO's Member Guide, public domain on GPO's word); others from Wikimedia Commons through Wikidata's image
  property, each with its own licence and credit; a president or justice with no Bioguide id by the Wikidata item
  holding the same office from the same start day. State and local officials have none yet: Open States links
  their legislatures' photos, but nothing states the rights to them.
- **Armed conflicts worldwide:** every state-based armed conflict since 1946 from UCDP (Uppsala Conflict Data
  Program, CC BY 4.0): where, over what, its intensity each year, and who fought on each side, warring parties and the
  states sending troops to support them; and this year's events from UCDP's monthly candidate release, with deaths,
  place and the news reports each was coded from. Each dataset's citation is read from UCDP's downloads page. Each
  state on a side carries its code and its flag (flag-icons, MIT, served from `web/public/flags/`). A supporting state's
  code comes from UCDP's own pairings, since its file lists those codes in a different order from the names; 138 of
  the 146 supporting states have one, and the other eight get theirs once UCDP's event history is loaded.
- **U.S. government notices:** the title, time and link of what the White House, the War Department, the State
  Department and its embassy in Havana publish, and the travel advisories, from their own RSS feeds every 15 minutes
  (works of the U.S. government). Titles only, word for word. No other government's or newsroom's feed is loaded:
  each needs terms that allow it.

## Next, in order (needs keys or a network that reaches these hosts)
| Data | Source | Key | Loader |
|---|---|---|---|
| Bills before 2003 | api.congress.gov | free key | not built yet |
| Executive orders, proposed rules, comment deadlines | federalregister.gov API | none | not built yet |
| State bills & votes | v3.openstates.org | free key | not built yet |
| Campaign finance | api.open.fec.gov | free key | not built yet |
| Supreme Court opinions | CourtListener | free token | not built yet |
| Every federal judge since 1789 | fjc.gov judges.csv | none | not built yet |
| County/city councils & school boards nationwide | no complete free source — Census of Governments lists the governments; officials need Ballotpedia/Cicero (paid) or our own collection | — | — |
| Puerto Rico municipios, territorial county-equivalents | Census | none | — |
| Stated positions ("said") | our reporters + member social posts | — | editorial workflow |
| Social posts | each platform's API (terms vary — check before storing/restyling posts) | varies | — |

The build machine used on 2026-11-23 could reach GitHub only, so everything above is
written against the public docs but untested.
