# The website

[shiningbeaconmedia.com](https://shiningbeaconmedia.com) is a Next.js app in `web/` that reads the same Postgres store the
collectors fill. It reads `public_record` and `editorial` and never writes them. It owns `reader`, the accounts.

[![The front page, as designed](images/website/Main.png)](images/website/Main.png)

## How the site is put together

- **The site map** is `SITE_MAP` in `web/lib/routes.ts`: every address, grouped by the branch of work that builds it,
  marked `built` or `planned`. A planned address shows the "not built yet" page, so every link opens a page. A test
  checks that a page file exists exactly when a line says built.
- **Every query** lives in `web/lib/db/`, one file per section. Judgments (how far a bill has got, party-line votes,
  said-versus-voted) arrive from the store's views and are never worked out again in the site.
- **Real or sample.** A real person is shown only with real data from the store. Copy with nothing behind it comes from
  a section's own `lib/sample/<section>.ts` and carries a SAMPLE tag. Today that's the Explainers page and the About
  page's mission, standards, funding and contact. The front page has none: its top story and the carousel under it are
  published articles, its docket is the chambers' floor status and the next Congress, and its wiki panel is a roll call
  taken on today's date in an earlier year.
- **Portraits of officials** are linked from sources whose terms allow it, with their credit, and never copied to
  Shining Beacon's servers. Without one, a page shows the initials.
- **The look**: dark only, Newsreader and Libre Caslon Display for headlines, Inter for text, IBM Plex Mono for ids and
  numbers. Votes are never party colours: yea is blue `#4F7BFF`, nay is orange `#F28C38`. All motion stops under
  `prefers-reduced-motion`. The front page and the bill, vote, committee, White House, Cabinet, Statehouse and wiki
  pages close with an excerpt of the founding text behind them.
- **Link pictures**: a shared link shows a picture the site draws (`opengraph-image.tsx`), and a roll call's shows its
  own vote.

## Section by section

| Section | What a reader sees | What it reads | Route | State | Design |
|---|---|---|---|---|---|
| Front page, signed out | Floor status, the latest roll calls and bills, the record's counts, the six shows, find your representatives, sources. The top story, docket, explainers and wiki feature are SAMPLE | Floor status, latest votes and bills, counts (`lib/db/home.ts`) | `/` | Built | [Home](Design-site.md) |
| Front page, signed in ("For you") | The reader's own delegation and a feed for their people and districts | `lib/db/foryou.ts` | `/` | Built | [Your account](Design-web-you.md) |
| Sign up, sign in, get started | An account with an email and a password, then an optional passkey; a four-step start (address, representatives, alerts, shows) | `reader` | `/sign-up`, `/sign-in`, `/sign-in/confirm`, `/start` | Built | [Sign-in, onboarding, errors](Design-flows.md) |
| The Floor | Each chamber's seat map, seated state by state in the order the states joined the Union; the latest roll calls; the House's list for the week; the bill tracker | Who holds each seat on a day, the latest roll call, the week (`lib/db/floor.ts`) | `/floor` | Built | [The Floor](Design-web-floor.md) |
| A member | Who they are, four numbers from the record, every roll call they appear on | `lib/db/member.ts`, with party-line and said-not-voted from the views | `/members/:id` | Built | [The Floor](Design-web-floor.md) |
| A bill | The bill as its source gives it, how far it has got, its summary, its roll calls, every action | `lib/db/bill.ts`, with the step from `bill_status` | `/bills/:id` | Built | [The Floor](Design-web-floor.md) |
| A roll call | The vote as its source gives it and every member's answer | `lib/db/vote.ts` | `/votes/:id` | Built; no board of its own, drawn from the vote card and bill page | [The Floor](Design-web-floor.md) |
| A committee | The committee, its officers, roster and subcommittees. Bills, hearings and committee votes say none are held yet | `lib/db/committee.ts` | `/committees/:id` | Built | [The Floor](Design-web-floor.md) |
| A vote preview | A live whip count against the threshold | — | `/votes/:id/preview` | Not built yet | [The Floor](Design-web-floor.md) |
| The White House | Who holds the two offices, bills sent to the President, every veto and override vote in the bills held | `lib/db/whitehouse.ts` | `/white-house` | Built | [White House](Design-web-wh.md) |
| The Cabinet | A seat per executive department. Who leads each isn't loaded yet, and every seat says so | — | `/white-house/cabinet` | Built | [White House](Design-web-wh.md) |
| An executive action | | — | `/white-house/actions/:id` | Not built yet | [White House](Design-web-wh.md) |
| Agency rules | What the page will hold; rules and comment periods aren't loaded yet | — | `/rules` | Built | [White House](Design-web-wh.md) |
| The Courts | The Supreme Court bench with the justices sitting today; the docket says it isn't loaded yet | `lib/db/courts.ts` | `/courts` | Built | [Courts](Design-web-courts.md) |
| A justice | Their seat and their colleagues; opinions come once cases are loaded | `lib/db/courts.ts` | `/courts/justices/:id` | Built | [Courts](Design-web-courts.md) |
| The federal courts | The courts of appeals and what each covers, the reader's own circuit marked | `lib/db/courts.ts` | `/courts/federal` | Built | [Courts](Design-web-courts.md) |
| A case | | — | `/courts/cases/:id` | Not built yet | [Courts](Design-web-courts.md) |
| The statehouses | A state's chambers as seat maps, its statewide officers, its mayors. State bills and local votes aren't loaded yet | `lib/db/statehouse.ts` | `/statehouse` | Built | [Statehouses](Design-web-states.md) |
| My representatives | Everyone who holds a seat for the reader's districts | `reader.user_location`, then terms | `/my-reps` | Built | [Statehouses](Design-web-states.md) |
| Shows | The six shows, each with its page, slot and published episodes | `editorial.show`, `lib/db/onair.ts` | `/shows`, `/shows/:id` | Built | [Shows hub](Design-web-kit.md), [Shows](Design-shows.md) |
| Live | Says nothing of Shining Beacon's is on air yet, and points to the raw feeds | — | `/live` | Built | [Shows](Design-shows.md) |
| Capitol live | The official floor feeds, opened on their own sites, beside whether each chamber is sitting | Floor status, latest House actions | `/capitol-live` | Built | [Shows](Design-shows.md) |
| The Congressional Wiki | Every Congress from the First, its members and roll calls, and roll calls taken on today's date in years past. Written entries appear only once an editor has reviewed one | `lib/db/wiki.ts` | `/wiki`, `/wiki/:slug` | Built | [Wiki, explainers, about](Design-web-ref.md) |
| Explainers | A short course, topics and a glossary, all SAMPLE until an editor writes them | `lib/sample/explainers.ts` | `/explainers` | Built (SAMPLE copy) | [Wiki, explainers, about](Design-web-ref.md) |
| Topics | A sustained story an editor has opened: its dated fact, its bills and their roll calls. Each open topic gets a tab in the header | `editorial.topic`, then the record | `/topics/:id` | Built; no board of its own | — |
| Search | Members, bills and committees matching the words, a bill whose number matches first | `lib/db/search.ts` | `/search` | Built | [Home and shared pieces](Design-site.md) |
| Calendar | A week of the chambers' sittings and roll calls, and the House's list for the week | `lib/db/calendar.ts` | `/calendar` | Built | [The Floor](Design-web-floor.md) |
| Money and elections | The next federal election, the members-elect of the next Congress; campaign money says it isn't loaded yet | `lib/db/money.ts` | `/money` | Built | [The Floor](Design-web-floor.md) |
| Alerts and settings | The reader's districts, follows, alerts and shows, each changed through the step that set it | `reader` | `/settings` | Built | [Your account](Design-web-you.md) |
| Your page | The people, alerts and shows the reader follows, their passkeys, and the account itself | `reader` | `/you` | Built | [Your account](Design-web-you.md) |
| About and standards | The corrections log from the record; mission, standards, funding and contact are SAMPLE until the publisher writes them | `editorial.correction` | `/about` | Built (SAMPLE copy) | [Wiki, explainers, about](Design-web-ref.md) |
| Sources and methods | Every source loaded, its licence, what it gave and when it was last fetched | `lib/db/about.ts` | `/sources` | Built | [Sources and methods](Design-web-sources.md) |
| Entry types | The nine kinds of card the site shows, the built ones drawn from the latest real entry | | `/entries` | Built | [Home and shared pieces](Design-site.md) |
| Articles | A published article, its label, what each line rests on, and the fact sheet with a source link on every fact | `editorial.article` | `/articles/:id` | Not on `main`: in draft pull requests #101 and #102 | [Home and shared pieces](Design-site.md) |

### Pages no reader is sent to

| Page | What it is | Route | State | Design |
|---|---|---|---|---|
| Broadcast scenes | The on-air graphics OBS loads. See [the broadcast system](Broadcast-System.md) | `/broadcast/yea-or-nay/:scene`, `/broadcast/lighthouse/:page` | Built | [Broadcast: Yea or Nay](Design-bx-yon.md), [Broadcast: system and 3D](Design-bx.md) |
| The admin | Staff only, on its own address: where the record stands, each source's last request, the review queue's count, infrastructure links. It reads and writes nothing | `/admin` | Built | — |
| Health check | Answers "ok" once the database does. The one address open when the site is behind its password | `/up` | Built | — |

## Designed, not built

These are on the canvas with no route in the site yet:

- **The election-season pages**: an election edition of almost every page (the boards whose names start with `Elex`),
  on each website design page.
- **World and the War Monitor**: treaties, ambassadors, arms and aid, war powers. See [World and the War Monitor](Design-web-world.md).
- **Hover cards**: a member, committee, bill, vote, term, source or district card on hover or tap. See [Hover cards](Design-hover.md).
- **Alert emails, texts and push**: readers can choose alerts, and nothing sends them. See [Your account and alerts](Design-web-you.md).
- **The Floor Brief newsletter, social cards and the episode page**. See [Shows hub, newsletter, social](Design-web-kit.md).
- **The mobile layouts** as their own designs (`Mobile`, `MobileFloor`, `MobileShows`, `MobileLive`, `MobileSources`).
  None is built as a page of its own. How the built pages look at phone width isn't checked here.

## Accounts

A reader signs up at `/sign-up` with an email and a password (15 to 256 characters, refused when it's one many people use
or one anybody would guess for that reader, and stored as a scrypt hash). After any sign-in that used no passkey, a window offers one where the device has a built-in fingerprint, face or PIN check, naming the account it is for, with a "Don't ask again on this device" box. Nothing proves an address belongs to whoever
typed it, so a staff address never has a password and never signs in with one. Every refused sign-in gets the same
message. No mail is sent yet, so there's no password reset.

The rules are in `web/CLAUDE.md` under Accounts, and the tables in [SCHEMA.md](../../SCHEMA.md) under `reader`.
