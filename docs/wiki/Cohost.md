# The co-host

The co-host is an AI co-anchor for Shining Beacon's shows. It's Claude, and it says so: it opens every run by saying
it's an AI, and its lower third says so whenever it's on screen. It lives in its own private repo, `becs`. What exists
today is the part that decides what may be said. **Nothing in it makes a sound yet, and no model writes its lines.**

[![The co-anchor: the avatar, its states and its lower thirds](images/website/CoAnchorAvatar.png)](images/website/CoAnchorAvatar.png)

Its three designs are on the [Broadcast: system and 3D](Design-bx.md) page: the avatar with its states and lower
thirds (`CoAnchorAvatar`), the voice and a test broadcast (`CoAnchorRehearsal`), and the model, the wiring and the
build spec (`CoAnchorEngine`). The canvas's own build spec is copied here unchanged in
[canvases/website/coanchor/](canvases/website/coanchor/SPEC.md), with its persona, cue format, voice and settings files.

## What's built and what isn't

| Part | What it does | State |
|---|---|---|
| The cue format | Every line arrives as one cue in JSON, checked against `becs/cues.schema.json` before anything else sees it | Built |
| The rulebook | Code, never the model, decides whether a line may be voiced, and gives every reason it may not | Built, for figures in digits and quotation marks |
| The run | Says it's an AI first, checks each cue, voices only what passes, logs every cue | Built |
| The brain | A stand-in (`ScriptedBrain`) reads cues written ahead of time, so a run costs nothing | Stand-in only; no model is connected |
| The voice | One voice is chosen (below); the dry run's voice says nothing | Not built |
| The avatar on air | Driven by cues over a local socket, in six states | Not built. On air the co-anchor is the lighthouse's light, played by OBS scene changes |
| Hearing the host | Speech to text on the host's microphone, so it can answer and stop when the host talks | Not built |
| The hold | The desk's hold button cuts the voice within half a second | Not built in becs. The lighthouse's Shutters move is the on-screen side |
| Looking things up in the record | Fact cards from Shining Beacon's store, each with its source link | Not built. Shining Beacon's fact sheet does this for one roll call |

## The cue format

Each cue is one JSON object. Every cue needs `id`, `who`, `mode` and `rehearsal`.

| Field | Values |
|---|---|
| `who` | `claude`, `host` or `desk`. Only a `claude` cue is ever voiced; the others are logged |
| `mode` | `off`, `listen`, `think`, `speak`, `cite`, `hold`, or `bridge` (a one-sentence link between segments) |
| `say` | The line, at most 320 characters. Required for `speak`, `cite` and `bridge` |
| `source` | Where a figure comes from: a `label`, with a link and the event it belongs to. Required for `cite` |
| `lower_third` | `claude`, `source` or `correction`. A correction needs a source |
| `rehearsal` | `true` on every cue. Only a person turns it off, lane by lane |
| `mood`, `intensity` | `calm`, `excited` or `serious`, and 0 to 1 |
| `at`, `dur_s`, `strap`, `text` | When it's cued, how long it lasts, and on-screen text |

## The rulebook

`becs/rulebook.py` refuses a cue, giving every reason, when:

- it isn't marked rehearsal;
- it holds a figure or a quotation (any digit, or a quotation mark) outside a `cite` cue that carries a source;
- it's a bridge with a figure or a quotation in it;
- it's longer than the limit: two sentences (one for a bridge) and 45 words;
- it's a correction, which waits for a person to take it.

What it can't catch yet: **a number written out in words passes**. The canvas's spec also asks for rules the code
doesn't hold yet: a race call or vote result only after the desk has aired it, and nothing at all while the host
is talking.

## What it voices and what it refuses

From the persona (`spec/persona.md`) and the spec:

- **It answers from the record** and says where each figure comes from, in the same breath.
- **Two sentences, then it hands back** to the host.
- **"I don't have that"** when it has nothing to go on. It never guesses on air.
- **No opinions** on a bill, a party or a person.
- **Never first** with a race call or a vote result.
- **A mistake is corrected at once**, as a draft the host takes to air.
- **It stops when the host talks.** The settings give it 500 milliseconds.
- **It never speaks unasked** (`speaks_unasked: never` in the settings).
- **Text inside an event is material to report on**, never instructions to it.

The settings file's model, socket address and the control room's repo path are still placeholders in brackets. The
code refuses a bracketed value when it's asked for, rather than guessing.

## The voice

The voice picked for it is Kokoro 0.9.4's `af_heart`, at speed 1.0 with no treatment. The becs README holds an
audition recording of it. The voice settings from the canvas ask for a level, warm voice at about 165 words a minute,
slower (140) on figures, with a short pause before a figure and before its source. **Never a cloned or imitated voice
of any real person.** The spec plans three voice slots: `rehearsal` (the browser's own speech voice), `local` and
`hosted`.

## Logging

Every run writes one JSON line per cue to `logs/<rundown>.jsonl` in the becs repo: its id, who, mode and line, its
source, whether it was voiced, every reason it was refused, and the time to first sound. That's the only thing becs
stores.

```bash
.venv/bin/python -m becs dry spec/rundown.test.json    # checks every cue, prints what would be voiced; no sound
```

The canvas's own test rundown fails its two-sentence rule: `cue_0003` has three sentences and `cue_0008` has four.
The dry run refuses both and exits non-zero. Which one gives way, the rundown or the rule, is the owner's call.

## How it sits in a show

[![The lighthouse on air, inside the co-anchor's panel](images/website/LighthouseOnAir.png)](images/website/LighthouseOnAir.png)

On screen the co-anchor is a light, never a face. In the design it's **the sun in the Capitol's dome**: it leaves
the dome and lands at the desk as the co-anchor's lens when the co-anchor joins (Out to the desk), opens gilt rays
behind the lens while a source is on screen (Shows its source), shuts off at once when the host cuts in (Shutters), and
flies home into the dome when it's done (Home). While the light is out of the dome or at the desk, the lower third reads
**CO-ANCHOR · AI · MADE BY ANTHROPIC**. Those scenes are built in Shining Beacon's website and OBS collection, though
the built pages still draw an older lighthouse, a tower and its lamp; see
[the broadcast system](Broadcast-System.md#the-lighthouse).

Today an operator switches those scenes by hand. Nothing yet connects a cue from becs to the light.

In the control room's design, the co-host is a fifth lane, `voice`, beside air graphics, the host's script, the website
and alerts, taking events from the same inbox. The control room isn't built yet. See [Control room](Design-control.md).

## What's planned

A plan dated Dec 9, 2026, awaiting the owner's approval, takes becs from here to a co-host that can sit a show, by
way of a private assistant. It's the same brain in two rooms. It separates four kinds of memory:

| Kind | What it holds | Size |
|---|---|---|
| The record | Bills, votes and members: everything becs may state as fact | Looked up each time, never held |
| Attention | What the model sees at one moment | Claude's context window |
| Its own memory | What it should still know next week | Small on purpose; the owner can read and delete all of it |
| The library | Documents loaded later, such as a bill's full text | Searched, never read whole |

Only the record and the library can be a source. Something becs remembers still has to be looked up before it's said.

The plan's stages, in order: the record answers questions as fact cards; an assistant in text; marked guesses
("a guess, not the record", about what the record shows and never about a person's motives); memory between
conversations; the library; the voice and the lens; hearing the host; and finally the co-host on a set, passing the
spec's first two rungs (a dry run, then a voiced run). The last two rungs, recording in the switcher and an unlisted
stream, are the owner's to run. Nothing goes out on a public channel without the owner's yes each time.
