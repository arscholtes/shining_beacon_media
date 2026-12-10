# The broadcast system

How a Shining Beacon show gets from the record to air: the shows and their rundowns, episodes and their documents, the
on-air graphics the website serves to OBS, the lighthouse, the checks before a take, and the designs still waiting to
be built.

[![The broadcast system: frame, lower thirds, run of show](images/website/StreamSystem.png)](images/website/StreamSystem.png)

## The shows

The store holds six shows (`editorial.show`, seeded in `db/schema.sql`). Their slots are proposals, in Eastern time.

| Show | Covers | Proposed slot | Rundown | Design |
|---|---|---|---|---|
| Yea or Nay | One bill per episode | Tue (House) and Thu (Senate), 7 PM | Built: six segments | [Broadcast: Yea or Nay](Design-bx-yon.md) |
| The Whip Count | Vote nights, live | Mon 7 PM, and live on major votes | Not yet | [Broadcast: The Whip Count](Design-bx-wc.md), [After Hours](Design-bx-wcl.md) |
| Faithfully Executed | White House and agencies | Wed 7 PM | Not yet | [Broadcast: Faithfully Executed](Design-bx-fe.md) |
| So Ordered | The courts | Fri noon, and opinion days | Not yet | [Broadcast: So Ordered](Design-bx-so.md) |
| The Several States | Statehouses, local, territories | Sat 10 AM | Not yet | [Broadcast: The Several States](Design-bx-ss.md) |
| In Congress Assembled | History, from the Congressional Wiki | First Sunday, 6 PM | Not yet | [Broadcast: In Congress Assembled](Design-bx-ica.md) |

Two more identities are designed and not in the store: **Among Nations** (world affairs; [design](Design-bx-an.md))
and **After Hours**, The Whip Count's late mode after 9:00 PM Eastern on vote nights, with its own segments and a neon
sign in place of the lamp. Its jokes are about the process and never invented about a person (`docs/BUILD_BRIEF.md`
§7.4). Each show's identity, lockup and promo are on [Shows](Design-shows.md) and [Brand and system](Design-brand.md).

**Yea or Nay's rundown** (`editorial.show_segment`):

| # | Segment | Minutes | What it is |
|---|---|---|---|
| 1 | The Question | 2 | What the bill would do, in one sentence, the way the Clerk would read it |
| 2 | Bill Breakdown | 10 | Section by section: what changes, who it touches, when it takes effect |
| 3 | The Ledger | 4 | What it costs and who pays, with the estimate and its source on screen |
| 4 | For & Against | 8 | The strongest case each side makes, in its own words |
| 5 | Where They Stand | 5 | Who has said what, set next to how they have voted |
| 6 | Your Call | 3 | You vote. We show the result beside the real roll call |

## Episodes

An episode is written through `sbm_data/editorial.py` with `scripts/episodes.py`. Its rules are in
[SCHEMA.md](../../SCHEMA.md#an-episode), each one a test in `tests/test_episodes.py`:

1. It's a draft until a named editor publishes it, and a draft never appears on the site.
2. Publishing needs the editor's name, the video's YouTube id, and at least one source.
3. Its sources are listed in rundown order, and each names one of its show's segments.
4. A published episode is never redrafted. What it got wrong goes in the corrections log.
5. A segment holds at most three key facts, each tied to one of the episode's sources.
6. A segment's on-air document is the first of its sources Shining Beacon holds a saved copy of.

```bash
episodes.py draft ID --show yea-or-nay --edition house --bill us-119-hr-11142 --title "..." --question "..."
episodes.py source ID --segment "Bill Breakdown" --publisher GovInfo --title "..." --url URL
episodes.py fact ID --segment "Bill Breakdown" --text "..." --source 1
episodes.py kit ID --chapters "The Question=0:00, Bill Breakdown=2:05, ..." --out FOLDER
episodes.py thumbnail ID --out thumbnail.png
episodes.py publish ID --date 2026-12-08 --youtube VIDEO_ID
```

- **The prep sheet** (`scripts/rundown.py`): for an episode about one bill, what the store holds for each segment, each
  fact with its source, and blanks naming the documents a person must find. It reads the same views the site does.
- **The YouTube kit** (`sbm_data/publish_kit.py`): the title, the description with chapters, every source and the
  corrections promise, kept inside YouTube's published limits; and the thumbnail, taken by Chrome from the episode's
  Thumbnail scene.
- **Uploading** to YouTube is done by hand. There's no upload code, and no Twitch channel.
- **The script**: nothing writes a host's script yet.

## The on-air graphics

The website serves every graphic as a page, and OBS loads each one as a browser source. No page of the site links to
them. Each is drawn at 1920 by 1080 and doubled (`?scale=2`) for OBS's 4K canvas.

| Pages | What they are |
|---|---|
| `/broadcast/yea-or-nay/open`, `host`, `desk`, `end`, `thumb`, `document` | Yea or Nay's six scenes, each read from the episode's record (`?episode=yon-001&segment=...`). The host's name comes from `BROADCAST_HOST_NAME`, and is left out when that's unset |
| `/broadcast/yea-or-nay/document` | The segment's on-air document: Shining Beacon's saved copy, never the publisher's live page. It fails rather than show a copy that can't go on air. Only PDFs go on air for now |
| `/broadcast/saved/:fetchId` | Sends a saved file, and only one that `editorial.episode_document` puts on air |
| `/broadcast/lighthouse/:page` | The lighthouse at rest (`offline`) and one page per move. They draw an older design than the canvas's; see below |

**For air, the site runs as a production build** on this Mac: `npm run broadcast` (port 3213). The development server
adds its badge to every page and covers the page on an error, and both would be on air. The pre-flight fails when the
graphics come from the development server.

## The lighthouse

[![The lighthouse's seven show moves](images/website/LighthouseMoves.png)](images/website/LighthouseMoves.png)

The lighthouse is the co-anchor's body on screen, and the show's own ident. On the canvas it is **the United States
Capitol on its hill**, modelled at one unit to the foot, with the source of every figure named on the board: 751 feet
long, 288 feet to the top of Freedom, 616 of its windows placed. The light in its dome is a small sun, a disc with thirteen rays and a
glow. When the co-anchor joins, the sun leaves the dome and lands at the desk as the co-anchor's lens. Each framing, the
full frame and the co-anchor's panel, carries its own build of the model, so a new camera angle needs a new build rather
than a new transform. The [Lighthouse boards](Design-bx.md) hold the model, every window counted, the moves and their
storyboards; the moves and timings are the canvas's file
[`lighthouse/moves.json`](canvases/website/lighthouse/moves.json).

**The pages on air don't match this design yet.** They draw an older one, a tower with a lantern and a lamp, from an
older copy of that file in `web/lib/lighthouse-moves.json`. `web/lib/lighthouse.ts` works out what the stage shows at
each moment, the way the board does, and `components/broadcast/LighthouseStage.tsx` draws it. A page plays its move
once from when it loads, then holds where the move leaves the light. The moves' names and timings are the same in both.

| Move | Seconds | When it's used |
|---|---|---|
| Lighting up | 6.0 | The first seconds of a show: stars, the aurora, then the light in the dome |
| Out to the desk | 4.8 | The co-anchor joins: the sun leaves the dome, laps it once and lands at the desk as the co-anchor's lens |
| One lap | 3.4 | A beat between segments: out, once round the dome, back in |
| Shows its source | 4.0 | A figure is on screen: thirteen gilt rays open behind the lens for as long as the source is up |
| Shutters | 0.6 | The host cuts in: the light shuts off at once. The same move lets it back on |
| Home | 3.8 | The co-anchor is done: the lens becomes the sun again and flies back behind the dome into the tholos |
| Beam wipe | 1.6 | A change of scene: the beam sweeps the frame and leaves the next scene behind it |

Its rules, from the same file: a spoken line never waits for a move; a hold cuts any move short; **the lower third
saying it's an AI is up for the whole of any move that takes the light out of the dome, and for as long as the lens is
at the desk**; the lens's bezel and the rays behind it are gilt only while a source is on screen; and the sun never has a
face and never takes a vote colour. The lower third reads
"CO-ANCHOR · AI · MADE BY ANTHROPIC", under the name the boards use until an on-air name is chosen.

## OBS

`scripts/obs_setup.py --episode yon-001` writes the **Yea or Nay** scene collection and the **Shining Beacon 4K**
profile into OBS for one episode. It copies the camera, microphone and settings from an existing collection and
profile, writes beside them and never over them, and refuses while OBS is open. Recordings go to
`~/Movies/shining-beacon/takes`.

The collection's scenes, in show order:

1. **Offline**: the lighthouse at rest
2. **Before · 1 Lighting up**: the scene OBS opens on
3. **Before · 2 Out to the desk**
4. **Open**
5. For each segment, **Host · <segment>** (the camera under the host graphic) and **Desk · <segment>** (the desk
   graphic, the segment's document and the camera in its box)
6. **End**
7. **After · Home**, **Any time · One lap**, **At the desk · Shows its source**, **At the desk · Shutters**,
   **Between scenes · Beam wipe**

## The pre-flight

`scripts/preflight.py --episode yon-001` runs before every recording or live session. It prints one line per check
(PASS, FAIL, NOTE, or YOU for what only the host can check) and exits non-zero when anything fails:

- the collection is there and was made for this episode, and the 4K profile is there;
- while OBS runs, from OBS's own log: the profile and collection actually selected, a microphone OBS is waiting for,
  and any document stuck behind a bot check;
- every graphic loads from this machine's site, from a production build;
- the episode's record, and at least 50 GB free on the disk (an estimate until a real take measures it);
- for the host at the desk: the mic level with no clipping, the camera framing and light, the documents loading in
  their Desk scenes, and the overlays sitting above the camera.

## The control room

[![The control room: the desk](images/website/ControlRoom.png)](images/website/ControlRoom.png)

Designed on the [Control room](Design-control.md) page and **not built yet**: one desk with an inbox of events, a
rulebook, four lanes (air graphics, host script, website, alerts) and a log, plus what may run by itself and what
waits for a person, and a phone view for when something waits. The co-host's spec adds a fifth lane, voice.

## Designed, not built

- **Scene sets for every show.** Eight sets of eleven scenes (Open, Soon, Set, Host, Desk, Guest, Sig, Break, End, Thumb
  and a vertical Short), one per show and After Hours, and an election edition of each but Among Nations. Faithfully
  Executed's set adds a 3D logo and 3D models of the three buildings. Only Yea or Nay's six scenes are built.
  See the Broadcast pages from [Yea or Nay](Design-bx-yon.md) to [After Hours](Design-bx-wcl.md).
- **The shared broadcast kit** on [Broadcast: system and 3D](Design-bx.md): the frame, lower thirds and run of show,
  the CSS-only 3D pieces (medallion, prism, cube, orbit, drum, flip, sway), the network ident, and stream alerts.
- **Live states** across the site (an ON AIR lamp, open roll calls glowing) on [Brand and system](Design-brand.md).
  They need a `broadcast` record and a roll call's open and close times, which the store doesn't have yet.
- **Election night**: the [replayed 2026 election night](Design-replay.md), its big board and the phone view.
- **An always-on offline stream and replays.** Twitch doesn't support an animated offline banner, so a moving offline
  screen means actually streaming it (per the Dec 8 lighthouse plan). There are no recordings to replay yet.
- **The streamathon**: post designs on [Streamathon posts](Design-streamathon.md). It's an idea with no date.

## The earlier designs: Teleprompter

Before the shows were named, a separate canvas drew a teleprompter and a first set of show graphics. See
[Teleprompter](Design-Teleprompter.md):

- a dashboard of scripts with a prompter mode, where holding Space records a change note at the line being read;
- a 1920 by 1080 talk-show backdrop;
- a show open, a new-bill alert, a lower third and a stinger at three levels of intensity: Civic (a restrained
  newsroom), Prime Time (cable-news energy) and Full Eagle (maximum);
- a livery for each branch: Capitol Blue (legislative), Executive Red and Bench Black and Gold;
- **The New Class**, a Senate series: a segment open, a board of all 19 new senators, and one card per episode.

None of the Teleprompter canvas is built. The shows' own boards replaced it.
