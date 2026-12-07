# State 277 City Planner

A shared city allocation board for Last Z: Survival Shooter, state 277. Everyone with the
link signs in with a name and an alliance and sees the same map. Alliance leaders add a
passcode and plan who takes which city and trade hub; every change shows up on every
screen within a fraction of a second.

It is modelled on the city planner at lastz.guide, which keeps its plan in one browser.
This one keeps the plan on a server so the whole state works on a single copy.

Unofficial planning aid made by state 277 players. Not affiliated with Last Z or its publisher.

## What it does

- **Map of the state**: 86 cities (levels 1 to 6 and the Capital) drawn as territories,
  coloured by the alliance that holds or plans to take them. Each label leads with the
  city's level (L1 to L6); the city's number sits beside it in small type and drops away
  when the whole map is on a phone screen. The Capital is a hexagon, as in the game. Pan,
  pinch and zoom on a phone.
- **Who is who**: under each city's label is the tag of the alliance whose colour the
  territory has (STRY, NMVM and so on), in the saved image too. A strip under the map
  lists every alliance with its colour, its power and its city count at the stage on
  screen; a tap on one picks it out on the map, and a second tap shows everyone again.
  The twelve alliances are all in view at once: three rows of four on a phone, two rows of
  six on a wide screen. With eight or fewer the strip is a row shorter, and a roster past
  twelve scrolls sideways inside it.
- **Alliance power**: written out beside each alliance (33.44B) in the alliance table, in
  the strip under the map and in the saved image. In the table it comes before the name,
  so a narrow screen cuts the name short and never the power. The built-in numbers are the
  game's Alliance Power board as last read; a roster saved with an earlier reading is
  brought up to date once, and a power an admin typed is left as it is. An admin changes
  them under **Alliances** > **Manage**.
- **Roster**: the top twelve alliances on the Alliance Power board, with power, colour and
  starting corner. STRY top right, SA01 bottom right, NMVM bottom left, EMBR top left. The
  roster began with the top eight; a plan saved then gains UbK, BLZF, SA0F and UP27 once,
  after the alliances it has, unless one with that tag is already there. An alliance an
  admin removed is not brought back.
- **City planning**: owner, planned owner, backup, status, priority, date, coordinates
  and notes for each city. A city two alliances want is flagged as contested.
- **Advance routes**: an animated path from each corner alliance towards the Capital
  through the cities it holds or plans to take.
- **Trade hubs**: the map starts with the ten hubs of state 277 (one level 3, three level 2,
  six level 1), read off in-game screenshots. Leaders plan a holder for each, and an animated
  line joins the hubs one alliance plans to hold. The admin can move, re-level, add or
  remove hubs.
- **Choose cities**: under the map the list is already on the alliance you signed in with.
  Press **Choose cities**, tap every city it should take (a second tap takes one off), then
  press **Save**. Each tap shows on the map at once, as proposed for that alliance and
  outlined; nothing is sent until Save, and Save sends every pick together: all of them
  are saved or none is. **Cancel** drops the picks. While choosing, Save stays at the
  bottom of the screen for as long as the map is in view.
- **City cap**: an alliance holds 6 cities, and alliance tech raises that to 7 or 8. A
  leader sets the cap for their alliance with the 6, 7 and 8 buttons beside the list; it is
  saved with the plan. Nobody can plan more cities for an alliance than its cap, and the
  roster shows each alliance's count against it, such as 5/6. The Capital does not count.
  All and each unlock stage keep their own cap: the buttons are for the stage on screen,
  and their label says which (for example `STRY city cap · L2`).
- **Draft from corners**: gives each alliance with a starting corner the open cities nearest
  its corner, up to its city cap. Every other city is left open.
- **Finalized cities and plan lock**: the admin can freeze one city or the whole plan.
- **Unlock stages**: the upper city levels open later in the season. The row of buttons
  under the map (All, then L1 to L6) shows the map at each stage, with the levels that are not
  open yet hatched out, so an alliance can hold lower cities for now and move up when the
  next level unlocks. See [Unlock stages](#unlock-stages).
- **Who is online**: names and the territory each person has open. On the map a small eye,
  in that person's alliance colour, sits on every territory someone else has open, and the
  open record names them.
- **Guide**: the **?** button at the top (it reads **Guide** on a wide screen) opens a
  short guide to the page. Each section has a **Show me** button that closes the guide,
  scrolls to the control it is about and outlines it for a few seconds.
- **Activity log**: the last 200 changes with who made them.
- **Export and import**: plan as a JSON file, map as a PNG image. Plans exported from the
  lastz.guide planner can be imported.

## Unlock stages

Cities open by level as the season goes on, and the game shows what is open on the season
screen ("Current attackable cities Lv.1 to Lv.2"). No day-by-day schedule for Last Z is
published, so the planner does not guess one: the admin types in when each level opens.

- **A stage is named by the highest level open.** L1 is level 1 only, L3 is levels 1 to 3,
  **All** is everything including the Capital. All is the full plan, the one the rest of the
  planner edits; its button comes first and is green, where the stages are yellow.
- **Seeing a stage.** Press a stage button. Territories of levels still locked are hatched
  and their labels faded. A territory held at that stage by someone other than its
  full-plan holder has a dashed label ("held for now"). Routes, counters, filters and the
  saved image all follow the stage on screen. Which stage is on screen is each person's own
  choice; it starts on All.
- **Planning a stage.** Press a stage, press **Choose cities**, tap the cities the alliance
  holds from that stage (tap again to take one off) and press **Save**. Choosing stays on
  after Save, so the next stage is one tap away; the stage cannot change while picks are
  waiting to be saved. What is set at a stage
  carries on through the later stages until it is set again, and the full plan always has
  the last word at All. With nothing set, the full plan's holder takes a city as soon as
  its level opens.
- **A city's own record.** With a stage on screen, the **Planned alliance** field of a city's
  record is who holds the city at that stage (its label says which, such as
  `Planned alliance · L1`). Saving it sets that stage only, held to that stage's cap, and
  leaves the full plan alone. The other fields are always the full plan. **Clear city** at a
  stage takes the city off at that stage only. A city whose level is still locked at the
  stage cannot be given an alliance there.
- **City cap.** Each stage is its own stretch of the season, with the alliance tech of that
  time, so each has its own cap. It is 6 until a leader sets it: press the stage, then 6, 7
  or 8. The cap of the full plan (All) does not carry over to the stages, and one stage's
  cap does not carry over to the next. An alliance cannot be given more cities than the cap
  of the stage being edited. A stage can still end up over its cap, when a higher city of
  the full plan opens while the alliance is holding a lower one for now, or when a stage
  before it was given a higher cap. That stage's button gets a red dot and the roster count
  turns red: take a city off at that stage, or raise that stage's cap.
- **Targets.** The line under the stage buttons counts what changes hands when the stage
  starts. The arrows step through those targets one at a time and outline each on the map;
  pressing the line lists them all.
- **Play.** The play button walks through the stages in order, every screen element moving
  together, and stops on the full plan.
- **Schedule.** In **Admin → Unlock schedule** the admin notes when each level opens
  ("Day 4", a date), and ticks "Opens with Level 3" (and so on) for a level that opens
  together with the next one, which removes that stage. **Clear every stage plan** takes
  off everything set at the earlier stages and leaves the full plan alone.

Stage plans are saved with the plan, exported and imported with it, and follow the same
rules as every other change: leaders set them, finalized cities and a locked plan are
admin-only, and removing an alliance removes it from every stage.

## Who can do what

The sign-in dialog opens first and stays until the person has given a name and an
alliance: one from the roster, or **Other alliance** with its name typed in. Nothing of
the plan is sent to a screen before that.

| Role | How you get it | Can |
| --- | --- | --- |
| Watching | Name and alliance, no passcode | See the plan (unless the admin set a viewing passcode) |
| Viewer | Name, alliance and the viewing passcode | See a plan that is private |
| Leader | Name, alliance and the leader passcode | Plan cities that are not finalized, at every unlock stage, set an alliance's city cap, and plan trade hubs |
| Admin | Name, alliance and the admin passcode | Everything: roster, adding, moving and removing hubs, moving cities, lock, the unlock schedule, passcodes, the sign-in log, import, wipe |

A device stays signed in for 30 days. The admin sees the leader passcode in **Admin** and
can change it at any time. Admin opens from the toolbar, or by tapping your own name at
the top, which is the quick way on a phone where the toolbar is folded away. Changing any passcode, or turning the viewing passcode on or
off, signs out everyone except the admin who made the change; they sign in again. Eight
wrong passcodes from one address block that address for ten minutes.

### The sign-in log

**Admin** > **Open the sign-in log** lists, newest first, every sign-in, every wrong
passcode and every return visit: when, the name and alliance given, what they signed in
as, the kind of device and browser, the country, and a short tag that is the same for
everyone on one network. Only an admin can read it, and it can be saved as a CSV file.

- A name and an alliance are whatever the person typed. The log shows who people say they
  are; only a passcode proves anything.
- The network tag is a salted hash cut to six characters. The address itself is not kept.
- Someone already signed in who opens the planner again is logged as a return visit, at
  most once every 30 minutes (`VISIT_GAP_MINUTES` on the Worker changes that).
- The log keeps the newest 2,000 entries and shows the latest 500.

Passcodes belong in alliance chat, not in this repository.

## Run it on your computer

```sh
npm install
npm run dev
```

Open the address it prints. The first visit asks you to choose the admin passcode.

## Put it on the internet (Cloudflare)

It runs on a free Cloudflare account: one Worker serves the page and one Durable Object
holds the plan. The Worker is called `vibe-code`, the `name` in `wrangler.jsonc`, and its
public address is `https://vibe-code.<your-account>.workers.dev`. That is the link to share.

The middle part of that link is the account's workers.dev subdomain, which Cloudflare
makes from the account's name. To share a link without it, open **Workers & Pages** in the
dashboard and select **Change** next to **Your subdomain**. The new subdomain applies to
every Worker on the account, the old link stops working, and people sign in again on the
new one. The plan itself is not touched.

### From the Cloudflare dashboard

1. **Workers & Pages** > **Create application** > **GitHub**, pick this repository and
   name the Worker `vibe-code`.
2. In the Worker's **Settings** > **Build**, set the branch to the one that holds this
   folder and the **Root directory** to `state277-city-planner`. The deploy command stays
   `npx wrangler deploy`.
3. Push to that branch. Every push to it is built and deployed. Saving the settings does
   not start a build, and a build that ran before the settings were changed cannot be
   retried, so the first deployment needs a push.

If the repository holds other projects on other branches, turn off preview builds in the
same **Branch control** section. A push to one of those branches would otherwise start a
build here that has nothing to build. When this folder is merged into `main`, set the
production branch back to `main`.

### From a command line

```sh
npx wrangler login                  # opens a browser to sign in to Cloudflare
npm run deploy
```

To deploy from a machine with no browser, set `CLOUDFLARE_API_TOKEN` (a token made from
the "Edit Cloudflare Workers" template) in place of `wrangler login`.

### The admin passcode

The first person to open the page is asked to choose the admin passcode, so open it
yourself before you share the link. An admin who is signed in can replace it in **Admin**. To fix the passcode in advance, add a secret called
`ADMIN_CODE` to the Worker: **Settings** > **Variables and Secrets** in the dashboard, or
`npx wrangler secret put ADMIN_CODE`.

## How it is built

```
public/           the page, served as static files
  index.html      markup
  styles.css      look
  core.js         cities, hubs, roster and the rules for every change (shared with the server)
  stores.js       where the plan lives: this server, a Claude artifact, or the browser
  app.js          drawing and input
  guide.js        the Guide and its Show me outlines
  guide.css       their look
  voronoi.js      territory shapes
  export-image.js PNG export
src/worker.js     the Worker and the Durable Object
test/             scenario tests and the multi-user simulator
```

Every edit is a small operation, such as "set the planned owner of C5 to STRY". The
browser sends it to the server, alone or, for the cities picked before a Save, several in
one request that is accepted or refused as a whole. The server checks it with the same `checkOp` the browser
used, applies it, gives it the next version number, stores it and sends it to everyone
connected over WebSocket. Two people editing different fields of the same city both keep
their change: an open form keeps the fields you edited and follows the plan in all the
others, so it always shows what Save will leave on the server. A browser that misses a
version reloads the whole plan.

## Tests

Both suites start their own local server with an empty database and drive real browsers.
They need Playwright with Chromium (`npm i --no-save playwright && npx playwright install chromium`).

```sh
npm run test:scenarios                               # 45 scripted scenarios, about 3 minutes
npm run simulate -- --minutes=10 --users=10 --seed=7117
npm test                                             # scenarios, then a 2-minute simulation
```

**Scenarios** (`test/scenarios.mjs`): four people share one plan, an admin and a leader on
desktops, a leader and someone watching on phones. Each scenario checks one promise: the
sign-in dialog that opens first and cannot be put away, the sign-in log only an admin can
read, live updates, two leaders on one city, a form that changes under its editor, choosing
cities (the list starting on your own alliance, picks, Save, Cancel, a swap at the cap, a batch
refused as a whole) up to a saved city cap, the mark on each territory someone has open, unlock stages
(their own holdings, locked levels, targets, play and the admin's schedule), finalized cities, plan lock, roster
changes, the Capital's hexagon, moving cities, planning hubs, adding and removing hubs,
upgrading a plan saved with an older hub list, offline and back, reload,
export and import, PNG export,
pinch and pan, a 320 px phone, tapping every hub on a small phone, the map staying put
for every role and name length, a tablet, keyboard use, the Guide (every Show me outlining
its control), the alliance tags on the map and the strip of colours under it, alliance
power in plain sight and the one-time update of a saved roster's power,
hostile text, malformed requests,
50 changes at once, passcode changes, server restart, return visits in the sign-in log,
the wrong-passcode block.

**Simulator** (`test/simulate.mjs`): up to ten people with different devices and jobs use
the planner at the same time at human pace. They move a pointer or a finger to a spot,
check nothing is covering it, press, type letter by letter, pinch to zoom, lose signal,
reload, sign out and in again, mistype passcodes. Leaders pick cities, save or cancel them, and set city caps.
Everyone looks at the unlock stages, steps through targets and plays them, and opens the
Guide and press a Show me. The admin locks the
plan, edits the roster, moves cities, adds, re-levels and removes trade hubs, imports a
plan, wipes it, edits the unlock schedule and changes passcodes under everyone. Alongside:

- a fuzzer sends broken, forged and oversized requests; any 5xx answer is a failure, and so
  is the plan or the sign-in log reaching someone who should not have it
- silent WebSocket viewers, signed in to watch, check that every version arrives once and
  in order
- at the end, everyone who used the planner must be in the sign-in log
- at each checkpoint everyone pauses and every screen is compared with the server:
  counters, the colour of each territory at the unlock stage that screen is showing,
  locked levels, finalized and contested marks, hubs, roster, title, latest change and
  lock state
- each page records how long changes take to arrive and whether the map, the Save button
  or the open record moved while the person was not touching anything

| Option | Meaning | Default |
| --- | --- | --- |
| `--minutes` | how long to run | 3 |
| `--users` | browsers, 2 to 10 | 8 |
| `--listeners` | silent viewers | 12 |
| `--seed` | replay a run | random |
| `--speed` | 2 means people act twice as fast | 1 |
| `--check` | seconds between comparisons | 25 |
| `--headed` | show the browsers | off |

The report is written to `test/out/simulate-report.json`, the action-by-action timeline to
`test/out/simulate-timeline.jsonl`, and a screenshot for each anomaly next to them. The
exit code is 0 only when there were no anomalies and no browser errors.

## Known limits

- **Trade hub positions are read off screenshots, not measured.** No public map shows where
  a state's hubs are. The ten on the map come from six in-game screenshots of state 277,
  each placed against the towns around it, so a hub can be a percent or two out. To correct
  one, open **Admin**, choose **Move cities and hubs on the map** and drag it. **Add hub**
  in the same place adds another (up to 40); a hub added that way has a dashed outline
  until it is dragged into place. The level 3 hub was first placed too low, level with E4
  and D6; it now sits just under the Capital's lower-left side, on the corner where F2, D6
  and E4 meet, and a plan saved before the correction has its level 3 hub moved there once.
- **City positions follow the lastz.guide layout**, which is a schematic of the state map
  and not an exact copy: in the screenshots a few towns sit a little differently (E4 and D7,
  for one pair). The admin can drag cities the same way. Hubs are placed relative to the
  cities on this layout, not by in-game coordinates.
- **One plan per deployment.** A second state needs a second deployment.
- Alliance power is typed in by the admin; nothing is read from the game.
