# web: the website

A Next.js app that reads the same Postgres database the collectors fill. The app itself is
being built on its own branch; this file holds the rules that are already settled. Add the
commands and conventions here when that branch lands.

Before writing Next.js code, read the guides in `node_modules/next/dist/docs/`. This
version differs from older ones.

## Data

- The web app owns the `reader` schema and is its only writer.
- It reads `public_record` and `editorial` and never writes them.
- Judgments arrive as data. Bill status, whether a chamber is sitting and whether a member
  voted against what they said come from the database views. Do not work them out again here.
- Keep the least we can about a reader: an email and district ids. A street address is used
  once to find districts and is not stored or logged.
- A real person is shown only with real data from the database. Anything else is a placeholder.
- A portrait of an official is shown only from a source whose terms allow it: linked, never
  downloaded or copied to our servers, and with the credit its licence asks for.
  `public_record.person_portrait` picks the one a page shows; without one, the page shows the
  initials avatar. Load it with a plain `<img referrerPolicy="no-referrer">`: Next's image
  component would fetch and keep a copy on our server.

## Broadcast

OBS loads the `/broadcast` pages as graphics from `localhost:3213`. For recording or going live, the site runs as a
production build: `npm run broadcast`. The development server adds its badge to every page and covers the page when an
error happens, and both would be on air. The pre-flight (`scripts/preflight.py`) fails when the graphics come from the
development server.

The lighthouse (`/broadcast/lighthouse/<page>`) is the design canvas's LighthouseMoves board: the tower at rest
(`offline`) and one page per move in `lib/lighthouse-moves.json`, the canvas's own file. `lib/lighthouse.ts` works out what
the stage shows at each moment the way the board does, and `LighthouseStage.tsx` is the board's drawing. A page plays its
move once from when it loads, then holds where the move leaves the lamp. The lower third saying the co-anchor is an AI is
up whenever the lamp is out of the lantern.

A Backstage skit is filmed from `/broadcast/skit/<date>` with becs' `film` command: an opening card, the skit as the show pages
play it, and a closing card with what is real in it. A skit plays by its beats (`beats` in `lib/backstage.ts`): the wide shot first
and last, the camera in on two people when a line is said to someone, everyone's eyes on the speaker, the others' reactions
from `lib/reactions.json`, and a line cut off giving way at once. It finds nothing before a strip's day, except on a Mac running with
`SKITS_AHEAD=1` to film a week early. The live site never sets it.

A Desk scene's document is our saved copy of it, never the publisher's page. `/broadcast/yea-or-nay/document` shows it,
and `/broadcast/saved/[fetchId]` sends the file, but only a download that `editorial.episode_document` puts on air.
Only PDFs go on air for now.

## Admin

The staff-only part of the site lives under `app/admin/` and answers only on `ADMIN_URL`, a different address from
`SITE_URL`. `proxy.ts` keeps each address to its own pages, and every admin page calls `requireStaff()` (`lib/site.ts`)
itself, since a proxy matcher can miss a route. Staff are the addresses in `ADMIN_STAFF`. On the admin's address a
sign-in link goes to staff only and passkeys are made for that address, so neither works on the public site. The rules
are in `lib/admin.ts`; the infrastructure links are in `admin-links.json` and hold addresses only, never a key or token.
The admin reads `public_record` and `editorial` and writes nothing.

## Accounts

A reader makes an account at `/sign-up` with an email and a password and signs in with them. After any sign-in or
sign-up that used no passkey, the layout draws a window offering one (`PasskeyOffer`) for the signed-in address. It opens
only where the browser reports a built-in authenticator that checks who is holding the device (a fingerprint, face or
device PIN), and asks the browser for that authenticator alone; the server does not enforce the kind, since a device
reports it itself. It shows once per sign-in (a ten-minute cookie), and
its "Don't ask again on this device" box stops it on that browser for a year, by a cookie in that browser. A
passkey is accepted only when the device checked who was holding it, when it is made and every time it signs in. The
rules for a password are in `lib/password.ts` (15 to 256 characters, a blocklist compared against
the whole password, a scrypt hash) and the account functions in `lib/db/accounts.ts`. Nothing proves an address belongs
to whoever types it, so a staff address never has a password and never signs in with one (`mayUsePassword` in
`lib/admin.ts`), and sign-up refuses an address that already has an account. Every refused sign-in gets the same
message. Every sign-in marks the browser as known to that reader for a year (`sbm_browser`, which outlasts signing out).
A known browser has ten wrong passwords of its own and is never kept waiting by anyone else's. Every other browser shares
the account's count: after ten wrong passwords in a row each try waits, from 30 seconds doubling to an hour, and after a
hundred only a known browser, a passkey or a sign-in link gets in. The emailed link is offered on the public site only
where it can reach a reader (`linkOffered` in `lib/mail.ts`). No mail is sent, so there is no password reset.

Two things to do by hand until an address can be proved:

- Before adding an address to `ADMIN_STAFF`, delete any account already on it. Its sessions and passkeys were made by
  whoever registered it, and a session is not tied to the address it was started on.
- Before turning on real mail, decide what a sign-in link does to an account that has a password nobody proved. Today
  the link signs its reader into that same account, beside whoever set the password.

## The password in front of the site

`SITE_ACCESS` is `open` or `password`, and has no default: `lib/access.ts` throws on anything else, so a copy of the
site that is not told how it is reached does not serve. With `password`, `proxy.ts` answers 401 to every request that
does not carry `SITE_PASSWORD` (the browser's own prompt, HTTP Basic; the user name is ignored), script and image files
included. `/up` is the one address outside it: it answers "ok" once the database does. It sits in front of sign-in and
the admin rules and changes neither. Nothing limits guesses, so the value must be long and random.

## Link pictures

A link to the site shows a picture the site draws: `app/opengraph-image.tsx` for every page, and a page's own
`opengraph-image.tsx` beside it where it has one (roll calls do). `lib/preview.ts` holds the words and numbers,
`components/PreviewFrame.tsx` the shared ground, `lib/mark.ts` the mark. The drawer lays out with flex only and has one
typeface until the site's own are added as files. A picture reads as little as it can: a roll call's reads the vote's one
row and no member's, because crawlers fetch pictures in bulk. With `SITE_ACCESS=password` the pictures are behind the
password too, so link cards are blank.

## Production image

`Dockerfile.production` is the image that serves the live site, and `fly.toml` is Fly's settings for it. A setting the
site cannot run without is added to the image's start command, so a container missing it stops instead of serving.
`npm run db:migrate:env` migrates the database the environment names; `db:migrate` reads `.env.local`.
`docs/DEVELOPMENT.md` has the commands.

## Design

The design canvas is the source of truth for every screen:
https://claude.ai/artifact/62XmwwQSMLQFDmrTDRPVau. `docs/BUILD_BRIEF.md` maps each route to
its artboard and lists the shared components to build first.

- Dark only. Ground `#070B16`, cards `#0D1322`, lines `#1E2842`, text `#E8ECF7`, muted `#9AA6C3`.
- Brand blue `#2E5BFF` for buttons, link blue `#9DB2FF`.
- Votes are never party colours: yea `#4F7BFF`, nay `#F28C38`, not voting `#3A4462`.
  Party colours appear only in the seat map's Party mode and on avatar rings.
- Type: Newsreader for headlines, Inter for interface and body, IBM Plex Mono for ids,
  numbers and kickers.
- All motion is off under `prefers-reduced-motion`.
- Accessibility: real buttons and links, 44px targets, 4.5:1 contrast, a label on every input.
- Every link opens a page. A route in the site map that is not built shows the "not built yet" page (`lib/routes.ts`).
- Copy with no data behind it comes from a section's own `lib/sample/<section>.ts`, and is shown with a SAMPLE tag.
  Never attach sample copy to a real person.

## Building a section on its own branch

Sections are built on separate branches that must merge in any order. A section branch:

- adds files only in its own folders: `app/<route>/`, `lib/<section>.ts`, `lib/db/<section>.ts`,
  `lib/sample/<section>.ts`, `components/<Name>.tsx` it creates, and `tests/<section>*.test.ts`;
- keeps its styles in a CSS Module, `app/<route>/<section>.module.css`, and reuses the shared classes in
  `globals.css` without changing that file. Next keeps a page's plain global stylesheet loaded after navigation, so
  page-level styles go in modules (`node_modules/next/dist/docs/01-app/01-getting-started/11-css.md`);
- changes only its own group's lines in `SITE_MAP` (`lib/routes.ts`), from planned to built;
- never edits a shared component, `tests/helpers/`, `db/schema.sql`, `SCHEMA.md` or the docs. A change
  one of those needs is its own branch.

## Topics

A topic is a sustained story an editor has opened (`editorial.topic`, written by `scripts/topics.py`). Each open topic
gets a tab in the header after the fixed sections, and a page at `/topics/[id]`: its dated fact, the board of its bills
and every roll call on them. The page reads the bills and votes from the record; only which bills belong is the topic's.
A closed topic loses its tab and keeps its page.

A topic can hold timed facts (`editorial.topic_fact`): what happened, who says so and the link, then what is not known. Its
page lists them, and so does the War Monitor for an open topic with a fact that U.S. forces entered hostilities. That fact
starts the War Powers clock (`warPowersClock` in `lib/topic.ts`): 48 hours to report to Congress, then 60 days. The clock
stops when an editor adds the fact that the report was made.

A topic with `watch_words` also lists the government notices whose title holds one (`editorial.topic_notice` decides), with
when each office last answered. These need no review, so the heading always says they are the government's own words.

## Articles

An article is a writer agent's draft a named editor has published (`editorial.article`, written by `scripts/articles.py`).
It has a page at `/articles/[id]`: the article under its label, what each line rests on, and the fact sheet it was
published on with a link to the source of every fact. `ArticlesAbout` puts its card on the page of its roll call, its
bill and each member it names. `lib/db/article.ts` returns published articles only, so a draft has no page and no card. The
front page's lead is chosen by `lib/front.ts` from what `lib/db/front.ts` reads: the last 30 days of roll calls, new laws and
published articles, each with its step from `editorial.importance`. Items on one bill make one event. An event's score is its
best item's step plus that item's time in days, so a step outweighs a day; only an event from the last three days with a step
of 2 or more, and a bill or an article, may lead. The article about an event's latest roll call heads its card, or the
record does when there is none. When nothing may lead, the docket leads (`quietLead`). Three cards and up to six text lines
follow (`FrontList`), and nothing on the page moves until a reader reloads; the gavel there changes once a minute. The
server logs each change of lead, so the window and decay can be set again from the site's own record.

