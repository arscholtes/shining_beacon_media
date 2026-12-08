# Election night runbook

This is what we do on an election night: when prod may change, what gets scaled up and in what
order, what each step costs, and how each one is undone. **Nothing in it has been done yet.**
Every step that costs money waits for the site's owner to say go on the night. A person runs
each command by hand.

## The two rules

1. **Prod is updated only late at night**, inside a window we have not fixed yet (proposed:
   1:00 to 5:00 AM Eastern).
2. **Prod is never updated on an election night**, from noon Eastern on election day until noon
   Eastern the next day. That covers deploys, schema changes and new jobs. Scaling up or down
   under this runbook is the one exception.

Only people enforce these rules today: nothing stops a `fly deploy` outside the window. A
nightly deploy job that checks both rules is planned and not yet built.

## Which nights count

| Elections | Where the dates come from | Checked |
|---|---|---|
| Federal: primaries, generals, runoffs, special elections | FEC API `GET /v1/election-dates/` (fields `election_date`, `election_state`, `election_type_full`, `office_sought`) | Dec 8, 2026: from then to the end of 2027 it lists only the Louisiana House and Senate runoffs on Sat, Dec 12, 2026 |
| Indiana's own elections, state and local | The Indiana Election Division's election calendar | Not yet checked |

The owner decides whether a given night counts. A distant runoff may not need anything
scaled, but the freeze still applies to it.

## What runs today

Measured Dec 8, 2026 with `fly machine list` and `fly mpg list`. Prices are from
[Fly's pricing page](https://docs.fly.io/about/pricing) and
[Managed Postgres plans](https://docs.fly.io/mpg).

| Piece | Size | Price |
|---|---|---|
| Website, app `shining-beacon-media` | 1 Machine, `shared-cpu-1x`, 1 GB, `iad` | $6.70 a month |
| Collectors, app `shining-beacon-collectors` | 1 Machine, `shared-cpu-1x`, 1 GB, `iad` | $6.70 a month |
| Database, `shining-beacon-db` | Managed Postgres **Basic**: shared-2x, 1 GB | $38.00 a month, plus storage at $0.28 per GB |

The website's `fly.toml` sets no `concurrency` section. Fly's default is then a soft limit of 20
connections per Machine and no hard limit
([configuration reference](https://docs.fly.io/reference/configuration)).

**Known weak spot.** On Dec 8, 2026 the home page took 111 to 120 seconds to answer. The same
day, the five-minute floor job took a median of 5 seconds alone and 451 seconds while the
`history` backfill ran beside it. Both point at the database. Neither is proven. Until the home
page answers in a few seconds on an ordinary night, more website Machines will not help. Fix
that first.

## Before the night

| When | What | Cost |
|---|---|---|
| Two weeks before | Confirm the date from its source above. Agree which steps below we expect to use. | $0 |
| Two weeks before, a quiet late night | Rehearse W1 and its undo, and the pause below, so the night is not the first time. Needs the owner's yes. | A few cents, from W1's price below |
| The night before, in the deploy window | The last deploy before the freeze. | $0 |

## The night: steps in order of cost

Machines are billed by the second while they run
([pricing](https://docs.fly.io/about/pricing)). Each hourly figure below is the monthly price
divided by 730 hours unless Fly's page gives the hourly price itself.

### P · Pause the `history` backfill: $0

`history` slows every other job that touches the database (see "Known weak spot" above). It has
no on/off switch yet, but `scripts/run_job.py` skips any run whose lock is held. So holding the
lock pauses it without a deploy:

```bash
fly ssh console -a shining-beacon-collectors -C "sh -c 'setsid nohup python3 -c \"import fcntl,time; f=open(\\\"/app/data/history.lock\\\",\\\"w\\\"); fcntl.flock(f, fcntl.LOCK_EX); time.sleep(30*3600)\" >/dev/null 2>&1 &'"
```

The hold ends by itself after 30 hours. **Undo early** with `fly machine restart` on the
collectors' Machine. A run already going when you start waits until it finishes. Tried on a
Mac on Dec 8, 2026: the quoting held, and a second process asking for the lock the way
`run_job.py` does was refused. `setsid` is on the collectors' image. It **has not been run
on the collectors yet**; the rehearsal is where it gets tried.

### W1 · Three website Machines instead of one: about $0.02 an hour

```bash
fly scale count 3 -a shining-beacon-media
```

This adds two Machines the size of today's one: 2 × $6.70 ÷ 730 ≈ $0.018 an hour, about $0.44
for 24 hours ([scale count](https://docs.fly.io/launch/scale-count)). **Undo:**
`fly scale count 1 -a shining-beacon-media`. **Not yet checked:** whether the site keeps any
state in one Machine's memory that two others would not see.

### W2 · Bigger website Machines: about $0.28 an hour for three

```bash
fly scale vm performance-2x -a shining-beacon-media
```

`performance-2x` with 4 GB is $0.0917 an hour per Machine ([pricing](https://fly.io/pricing.md)).
Three of them cost $0.28 an hour, about $6.60 for 24 hours. **Undo:**
`fly scale vm shared-cpu-1x -a shining-beacon-media`, then `fly scale memory 1024`. Fly's docs
say `fly.toml`'s VM settings win at the next deploy
([scale machine](https://docs.fly.io/launch/scale-machine)). Ours sets none, so undo by hand
before the freeze ends.

### D1 · Database to Starter (2 GB) or Launch (8 GB): the expensive step

Done in Fly's dashboard: the cluster's **Settings** tab, choose the plan, **Update
Configuration** ([changing your MPG plan](https://docs.fly.io/postgres/cluster-configuration)).
Fly says the database nodes restart and "you may see a brief period of downtime". So do this
**in the afternoon, before the first polls close**, never during the count.

| Plan | Size | Monthly | Over Basic |
|---|---|---|---|
| Starter | shared-2x, 2 GB | $72.00 | +$34.00 a month |
| Launch | performance-2x, 8 GB | $282.00 | +$244.00 a month |

**Not known yet; ask Fly before the first election night:**

- whether a plan change is charged by the hour or for the whole month;
- whether a cluster can go back down from Starter or Launch to Basic. The docs only say a
  cluster cannot move down to Developer.

Until Fly answers, assume the worst case: the extra monthly amount above, in full.

### What stays as it is

- The collectors' Machine. Its jobs are small apart from `history`, which P pauses.
- The live floor and vote jobs. On a night Congress sits, they keep the status current.

## After the night

At noon Eastern the next day, in this order:

1. Undo W2, then W1.
2. Undo D1, if Fly allows it.
3. Release P.
4. Lift the freeze.
5. Add a row below.

## Log

One row per election night: what was scaled, for how long, what it cost on Fly's invoice, and
what went wrong.

| Night | Steps used | Hours | Cost | What went wrong |
|---|---|---|---|---|
| None yet | | | | |

## Not built yet

Each of these needs its own approved plan:

- the nightly deploy job that enforces both rules;
- a proper pause switch for `history`, to replace the lock trick in step P;
- election dates loaded into the database from the sources above, so the freeze knows its own
  nights;
- page caching, so most readers never reach the database;
- election results. We load none today, so on an election night readers find their
  representatives and the record, not the count.
