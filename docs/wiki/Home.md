# Shining Beacon Media

Shining Beacon Media is software first: a civic record, a website that reads it, and a broadcast kit that puts it on air.

- **The record.** Python collectors load the public record into one Postgres store: every member of Congress since 1789,
  the executive, the courts, the states and cities, bills since 2003, and every roll call back to the First Congress.
  They run on a schedule and are safe to run again at any time.
- **The website.** A Next.js app at [shiningbeaconmedia.com](https://shiningbeaconmedia.com) that reads the same store:
  the Floor, bills, votes, members, committees, the White House, the courts, the statehouses, the Congressional Wiki,
  search, a calendar, and reader accounts. A separate staff address serves the admin.
- **The journalism.** Writer agents draft an article from a fact sheet built from the record. A checker written in plain
  code refuses any figure, date, name or quote that isn't on the sheet. Nothing is published until a named editor publishes it.
- **The broadcast.** Six shows, with on-air graphics served by the website as pages OBS loads, an OBS scene collection
  written from an episode's record, and checks before every take.
- **The co-host.** An AI co-anchor (the `becs` repo) that says it is an AI, says only lines a rulebook in code passes,
  and voices nothing yet.

Every screen was designed first on a Claude Design canvas. This wiki holds every one of those designs as a picture,
alongside how the system works and how it's built.

## Pages

**How it works**

- [How it works](How-It-Works.md): the whole system end to end, from the public sources to the screen and to air
- [How it's built](How-Its-Built.md): the stack, the repo, hosting, the tests, and how a change moves
- [The website](Website.md): every section of the site, what it reads, and whether it's built
- [The broadcast system](Broadcast-System.md): the shows, the OBS graphics, the lighthouse, episodes and the pre-flight
- [The co-host](Cohost.md): the AI co-anchor, its cue format and its rulebook

**The designs: the Shining Beacon Media canvas**

[Designs](Designs.md) lists every design page with its board count and a link to each canvas.

- [Website: Home and shared pieces](Design-site.md)
- [Website: The Floor](Design-web-floor.md)
- [Website: White House](Design-web-wh.md)
- [Website: Courts](Design-web-courts.md)
- [Website: World and the War Monitor](Design-web-world.md)
- [Website: Statehouses and your reps](Design-web-states.md)
- [Website: Your account and alerts](Design-web-you.md)
- [Website: Wiki, explainers, about](Design-web-ref.md)
- [Website: Sources and methods](Design-web-sources.md)
- [Website: Shows hub, newsletter, social](Design-web-kit.md)
- [Hover cards](Design-hover.md)
- [Election night 2026 (replay)](Design-replay.md)
- [Control room](Design-control.md)
- [Shows](Design-shows.md)
- [Brand and system](Design-brand.md)
- [Sign-in, onboarding, errors](Design-flows.md)
- [Broadcast: system and 3D](Design-bx.md)
- [Broadcast: Yea or Nay](Design-bx-yon.md)
- [Broadcast: The Whip Count](Design-bx-wc.md)
- [Broadcast: Faithfully Executed](Design-bx-fe.md)
- [Broadcast: So Ordered](Design-bx-so.md)
- [Broadcast: The Several States](Design-bx-ss.md)
- [Broadcast: Among Nations](Design-bx-an.md)
- [Broadcast: In Congress Assembled](Design-bx-ica.md)
- [Broadcast: After Hours](Design-bx-wcl.md)
- [Streamathon posts](Design-streamathon.md)

**The designs: the other Shining Beacon canvases**

- [Logo and channel art](Design-Logo-and-Channel-Art.md): the profile mark, the lockup, the watermark and the YouTube banner
- [Teleprompter](Design-Teleprompter.md): the earlier prompter, the talk-show backdrop and three levels of show graphics
- [Congress Watch](Design-Congress-Watch.md): the 120th Congress seat map that came before the Floor

## How this wiki stays current

The design pages (`Designs.md` and every `Design-*.md`) are generated, not written by hand. Each canvas's index is
snapshotted into `canvases/<canvas>/canvas.json`, listing its pages, boards and notes, and each board's picture is
saved in `images/<canvas>/`. `scripts/design_wiki.py write` rewrites the design pages from those files, and
`scripts/design_wiki.py check` lists any board with no picture. When a canvas changes, take a new snapshot and run it
again; don't edit a design page by hand.

The other pages (this one, How it works, How it's built, the website, the broadcast system and the co-host) are kept
by hand. When a change makes one of them wrong, the same pull request fixes the page.

The wiki lives in `docs/wiki/` in the repository and reads in GitHub's file view. GitHub's own Wiki tab isn't available
for this repository: it's private, and on its current plan GitHub doesn't offer a wiki for a private repository.
`_Sidebar.md` is here so the folder can be copied to a Wiki tab unchanged if that changes.
