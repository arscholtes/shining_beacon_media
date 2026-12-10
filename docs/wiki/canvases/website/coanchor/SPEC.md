# Co-anchor: build spec

For Claude Code. Read this, then `persona.md`, `cues.schema.json`, `rundown.test.json`, `voice.json` and `config.json` beside it. The look and behaviour are fixed by three artboards on the canvas page "Broadcast: system and 3D": `CoAnchorAvatar`, `CoAnchorRehearsal`, `CoAnchorEngine`.

## Goal

A co-anchor that can sit a full test broadcast: it hears the host, drafts short sourced lines, speaks them through the avatar, and stops the instant it is held.

## Context

- The control room already has an inbox, a rulebook, four lanes (air graphics, host script, website, alerts) and a log. See the canvas page "Control room".
- This adds a fifth lane, `voice`. It takes the same events from the same inbox.
- The co-anchor is Claude. On screen it is a lens mark, never a face, and its lower third always says it is an AI.
- Where the control room code lives: [REPO PATH]. Find it before planning.

## Requirements

1. **Engine** (`coanchor/`): a long-lived Claude session (Claude Agent SDK) that receives an event, the running count, the rundown and the last few transcript lines, and returns exactly one cue as JSON.
2. **Cue schema and validator**: `cues.schema.json`. Every cue is validated before anything else sees it.
3. **Rulebook check on the server**: the rows under "What it may say" below. The model never decides whether a line may be voiced.
4. **Voice adapter**: one interface, `speak(text, settings) -> { audio, words: [{ text, start_ms, end_ms }] }`. Three slots: `rehearsal` (the browser's own speech voice), `local`, `hosted`. Build `rehearsal` first.
5. **Avatar browser source**: 1920 x 1080, clear ground, driven by cues over a local socket. Six states: off, listen, think, speak, cite, hold. The tick ring follows the real audio level. Draws its own lower third and live caption from the cue.
6. **Speech to text on the host microphone**: so it can answer the host and knows when the host is talking.
7. **Hold**: the desk's existing hold button cuts the voice and sets the avatar to hold.
8. **Test runner**: one command per rung (below).
9. **Log**: every cue, its source, time to first audio, whether it was voiced, and who stopped it.

## What it may say

| Kind of line | Rule |
| --- | --- |
| A figure, a count, a quote | Only when the event carries a source. Cue mode is `cite`, and `source` is required. |
| A race call or a vote result | Only restates an event the desk has already taken to air. Never first. |
| An answer to the host | From the event, the count and the site's own data. Otherwise it says it does not have it and hands back. |
| An opinion on a bill, a party or a person | Never. |
| A correction to something it said | Drafted at once, voiced only when a person takes it. |
| Anything while the host is talking | Nothing. If the host cuts in, it stops inside `hold_stop_ms`. |

## Constraints

- The server applies the rulebook, not the model.
- No cue in `cite` mode without a source.
- Corrections always wait for a person.
- `rehearsal: true` is the default on every cue. Only a person turns it off, per lane.
- At most two sentences per turn.
- No cloned or imitated voice of any real person.
- The agent cannot change the rulebook, the lane switches, the log, or send on any other lane.
- Bracketed values in `config.json` are the owner's to fill. Ask; do not guess.

## Done when

- **Rung 01, dry**: one command runs `rundown.test.json`, prints the cues, and every cue passes the schema and the rulebook check.
- **Rung 02, voiced**: the same run plays with sound and a moving avatar in a browser, and the audio is saved to disk.
- **Hold**: stops the voice inside `hold_stop_ms`, ten times out of ten.
- Rungs 03 (closed, in the switcher, recording only) and 04 (unlisted stream with the REHEARSAL lamp) are run by the owner, not by the agent.

## Plan before code

Write a plan first: where this sits in the control room code, the process layout, what you will build for rung 01, and what you need from the owner. No code until the owner has read it.
