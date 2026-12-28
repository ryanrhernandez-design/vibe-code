// Shared plan logic for the State 277 city planner.
// Runs unchanged in the browser and in the Cloudflare Worker, so the server
// validates and applies exactly the same operations the page shows.

export const STATE_NUMBER = 277;

// The map is drawn in a 1000 x 750 box; city positions are stored as percentages of it.
export const MAP_W = 1000;
export const MAP_H = 750;

export const STATUSES = [
  "Unassigned",
  "Proposed",
  "Reserved",
  "Confirmed",
  "Planned Transfer",
  "Contested",
  "Protected",
  "Do Not Attack",
];

export const PRIORITIES = ["normal", "high", "critical"];

export const CORNERS = { tl: "Top left", tr: "Top right", bl: "Bottom left", br: "Bottom right" };

export const LEVEL_LABELS = { 1: "Level 1", 2: "Level 2", 3: "Level 3", 4: "Level 4", 5: "Level 5", 6: "Level 6", 7: "Capital" };

// id, level, x%, y%. Letter = level tier (A = level 1 ... F = level 6), matching the
// labelling leaders already use for the standard state map.
const CITY_ROWS = [
  ["A1", 1, 70.58, 4.79], ["A2", 1, 25.48, 4.4], ["A3", 1, 36.74, 4.7], ["A4", 1, 13.12, 4.88],
  ["A5", 1, 62.29, 4.97], ["A6", 1, 5.2, 4.4], ["A7", 1, 94.8, 7.83], ["A8", 1, 42.13, 13.44],
  ["A9", 1, 19.34, 13.54], ["A10", 1, 31.29, 13.54], ["A11", 1, 82.8, 13.44], ["A12", 1, 65.19, 15.19],
  ["A13", 1, 5.2, 14.92], ["A14", 1, 93.44, 24.49], ["A15", 1, 5.2, 24.59], ["A16", 1, 84.19, 32.69],
  ["A17", 1, 13.74, 34.62], ["A18", 1, 91.37, 35.73], ["A19", 1, 5.2, 35.27], ["A20", 1, 93.51, 45.58],
  ["A21", 1, 14.23, 55.34], ["A22", 1, 94.8, 56.17], ["A23", 1, 5.2, 61.51], ["A24", 1, 88.47, 65.65],
  ["A25", 1, 79.97, 73.94], ["A26", 1, 94.8, 70.72], ["A27", 1, 5.66, 73.48], ["A28", 1, 13.05, 80.94],
  ["A29", 1, 94.8, 84.25], ["A30", 1, 5.2, 82.41], ["A31", 1, 35.08, 84.53], ["A32", 1, 81.15, 86.46],
  ["A33", 1, 5.2, 94.38], ["A34", 1, 24.38, 88.49], ["A35", 1, 51.93, 88.77], ["A36", 1, 93.03, 95.6],
  ["A37", 1, 60.43, 95.6], ["A38", 1, 12.91, 94.94], ["A39", 1, 30.66, 95.6], ["A40", 1, 42.82, 95.6],
  ["A41", 1, 74.52, 95.6],
  ["B1", 2, 52.9, 6.72], ["B2", 2, 72.93, 14.09], ["B3", 2, 12.91, 24.03], ["B4", 2, 77.56, 23.39],
  ["B5", 2, 49.45, 23.02], ["B6", 2, 22.72, 22.65], ["B7", 2, 68.79, 31.03], ["B8", 2, 24.24, 32.78],
  ["B9", 2, 76.93, 33.89], ["B10", 2, 83.22, 45.58], ["B11", 2, 8.49, 46.69], ["B12", 2, 80.04, 62.43],
  ["B13", 2, 13.26, 65.84], ["B14", 2, 22.45, 68.69], ["B15", 2, 31.29, 75.78], ["B16", 2, 38.61, 77.81],
  ["B17", 2, 52.0, 79.65], ["B18", 2, 70.93, 81.86], ["B19", 2, 44.48, 83.7], ["B20", 2, 60.84, 83.89],
  ["C1", 3, 58.08, 21.46], ["C2", 3, 32.6, 22.74], ["C3", 3, 42.33, 23.76], ["C4", 3, 70.58, 41.16],
  ["C5", 3, 22.86, 42.82], ["C6", 3, 78.18, 52.03], ["C7", 3, 31.7, 62.52], ["C8", 3, 60.36, 73.3],
  ["C9", 3, 69.27, 69.8], ["C10", 3, 42.33, 70.63], ["C11", 3, 21.2, 78.91],
  ["D1", 4, 57.25, 33.33], ["D2", 4, 33.01, 36.28], ["D3", 4, 66.78, 52.49], ["D4", 4, 22.93, 52.86],
  ["D5", 4, 70.03, 61.23], ["D6", 4, 40.82, 61.42], ["D7", 4, 53.25, 70.35],
  ["E1", 5, 42.2, 34.25], ["E2", 5, 61.46, 43.37], ["E3", 5, 32.87, 49.36], ["E4", 5, 48.27, 62.71],
  ["F1", 6, 49.66, 43.09], ["F2", 6, 41.58, 50.92], ["F3", 6, 56.98, 55.62],
  ["Capital", 7, 50.21, 51.57],
];

export const CITIES = CITY_ROWS.map(([id, level, x, y]) => ({ id, level, x, y }));
// Lookup tables with no prototype, so a hostile id such as "constructor" finds nothing.
const lookup = (list) => Object.freeze(Object.assign(Object.create(null), Object.fromEntries(list.map((item) => [item.id, item]))));
export const CITY_BY_ID = lookup(CITIES);

// State 277 roster. Power figures are from the in-game Alliance Power board and are editable.
export const DEFAULT_ALLIANCES = [
  { id: "sa01", tag: "SA01", name: "Strong Alliance", color: "#8fc1f2", power: 33438225762, corner: "br" },
  { id: "embr", tag: "EMBR", name: "House Phoenix", color: "#d8412f", power: 32361451012, corner: "tl" },
  { id: "stry", tag: "STRY", name: "SA Royal", color: "#2346c4", power: 32031661686, corner: "tr" },
  { id: "nmvm", tag: "NMVM", name: "Nemovavadem", color: "#d3c7a0", power: 27388800897, corner: "bl" },
  { id: "st3m", tag: "ST3M", name: "CELESTIAL FIRE", color: "#8e5bd8", power: 24899026953, corner: "" },
  { id: "pyr0", tag: "PyR0", name: "BloodBound", color: "#cf3f97", power: 23285843675, corner: "" },
  { id: "sa03", tag: "SA03", name: "Hunters of SVS", color: "#f08a24", power: 22412012672, corner: "" },
  { id: "sdk1", tag: "SDK1", name: "Simons Army", color: "#2fa7a0", power: 17191500422, corner: "" },
  // Places 9 to 12 on the board. Their colours were picked to stay apart from the eight above,
  // from an open territory and from the signal yellow, at every strength a status fills a territory with.
  { id: "ubk", tag: "UbK", name: "UNBROKEN", color: "#debad0", power: 16350309371, corner: "" },
  { id: "blzf", tag: "BLZF", name: "Blaze Farms", color: "#5fa630", power: 13015033763, corner: "" },
  { id: "sa0f", tag: "SA0F", name: "Stäte Färms", color: "#bda60f", power: 12504845482, corner: "" },
  { id: "up27", tag: "UP27", name: "UnknownPeace27", color: "#cbf6f3", power: 8485995569, corner: "" },
];

// Earlier readings of the Alliance Power board, in the order the roster was built in with them.
// A saved power still equal to the reading its roster was saved with has never been typed over.
const BOARDS = [
  { sa01: 33428039443, embr: 32005321687, stry: 31542725749, nmvm: 26643507355, st3m: 24779374622, pyr0: 23372940125, sa03: 23113099687, sdk1: 17827768746 },
  { sa01: 33438225762, embr: 32361451012, stry: 32003978747, nmvm: 27388800897, st3m: 24899026953, pyr0: 23785679240, sa03: 23700464882, sdk1: 18105681172 },
];
const JOINED_THIRD = ["ubk", "blzf", "sa0f", "up27"]; // not on the roster before the third reading
// Goes up whenever DEFAULT_ALLIANCES is brought up to date. Kept in storage as `powerSeed`, its first name.
export const ROSTER_SEED = 3;

/**
 * Brings a saved roster up to DEFAULT_ALLIANCES. `from` is the reading the roster was saved
 * with. Returns true if the plan changed.
 *
 * Power: only a value still equal to the one built in at that reading is replaced, so nothing
 * an admin typed is undone.
 *
 * Alliances the board gained since are added at the end, unless the roster already has one
 * with that tag or is full. An alliance an admin removed is not brought back.
 */
export function upgradeRoster(plan, from = 1) {
  let changed = false;
  plan.alliances ||= [];
  const was = BOARDS[from - 1];
  for (const a of was ? plan.alliances : []) {
    const now = DEFAULT_ALLIANCES.find((d) => d.id === a.id);
    if (!now || a.power !== was[a.id] || a.power === now.power) continue;
    a.power = now.power;
    changed = true;
  }
  if (from < 3) {
    for (const id of JOINED_THIRD) {
      const add = DEFAULT_ALLIANCES.find((d) => d.id === id);
      const tag = add.tag.toLowerCase();
      if (plan.alliances.length >= 40 || plan.alliances.some((a) => a.id === id || String(a.tag).toLowerCase() === tag)) continue;
      plan.alliances.push({ ...add });
      changed = true;
    }
  }
  return changed;
}

// How many cities one alliance can hold. Every alliance starts at 6 and alliance tech raises
// it, to 8 at most. The Capital is won separately and does not use up a place.
export const CAP_MIN = 6;
export const CAP_MAX = 8;
export const CAPS = [6, 7, 8];

export function capOf(alliance) {
  const n = Math.round(Number(alliance?.cap));
  return Number.isFinite(n) && n >= CAP_MIN && n <= CAP_MAX ? n : CAP_MIN;
}

/**
 * The city cap at an unlock stage. Each stage is its own stretch of the season, with the
 * alliance tech of that time, so it has its own cap: 6 until someone sets it, whatever the
 * cap of the full plan is. Kept on the alliance as `caps`, e.g. { "2": 7 }, sparse.
 */
export function capAt(alliance, stage) {
  if (!(stage >= 1 && stage < FULL_STAGE)) return capOf(alliance);
  const n = Math.round(Number(alliance?.caps?.[stage]));
  return Number.isFinite(n) && n >= CAP_MIN && n <= CAP_MAX ? n : CAP_MIN;
}

/** `caps` as it may be stored: stages 1 to 6, values above 6 only. Null when nothing is left. */
function cleanCaps(caps) {
  if (!caps || typeof caps !== "object" || Array.isArray(caps)) return null;
  const out = {};
  for (let stage = 1; stage < FULL_STAGE; stage++) {
    const n = Math.round(Number(caps[stage]));
    if (Number.isFinite(n) && n > CAP_MIN && n <= CAP_MAX) out[stage] = n;
  }
  return Object.keys(out).length ? out : null;
}

// Trade hubs. No public map shows where a state's hubs are, so the plan keeps its own list:
// it starts with the hubs read off the game, and an admin can add, move, re-level or remove
// them. Ids come from a fixed pool so an id can always be checked.
export const HUB_LIMIT = 40;
export const HUB_IDS = Array.from({ length: HUB_LIMIT }, (_, i) => `H${i + 1}`);
export const HUB_BY_ID = lookup(HUB_IDS.map((id) => ({ id })));
export const HUB_LEVELS = [0, 1, 2, 3]; // 0: level not known yet

// The ten hubs of state 277 (one level 3, three level 2, six level 1), read off five in-game
// screenshots. This map is a schematic of the game's, so each hub is placed against the towns
// around it rather than at a measured coordinate; expect a percent or two of slack.
const SEED_HUBS = {
  H1: { level: 1, x: 73.1, y: 51.2 }, // east: between D3 and C6
  H2: { level: 1, x: 73.9, y: 68.6 }, // south-east: between C9 and B12
  H3: { level: 2, x: 61.5, y: 64.4 }, // south-east of the Capital: between F3 and C8
  H4: { level: 3, x: 45.1, y: 56.7 }, // just under the Capital's lower-left side, on the corner where F2, D6 and E4 meet
  H5: { level: 2, x: 56.3, y: 46.2 }, // north-east of the Capital: between F1, E2 and F3
  H6: { level: 2, x: 35.2, y: 58.0 }, // west: between E3, F2, D6 and C7
  H7: { level: 1, x: 54.4, y: 30.0 }, // north: above D1, between B5 and C1
  H8: { level: 1, x: 36.6, y: 33.0 }, // north-west: between D2 and E1
  H9: { level: 1, x: 21.1, y: 63.9 }, // west: above B14
  H10: { level: 1, x: 46.1, y: 77.9 }, // south: between B19 and B17
};

// Plans saved before all ten were known hold the first list: three hubs, marked approximate.
// The second list had the level 3 hub too low, level with E4 and D6.
export const HUB_SEED = 3; // goes up whenever SEED_HUBS changes
const FIRST_SEED = { H1: [73.5, 51.6], H2: [74.1, 68.9], H3: [62.7, 64.2] };

/**
 * Brings the hubs of a saved plan up to the current list. `from` is the list the plan was saved
 * with. Returns true if the plan changed.
 *
 * From the first list: nothing an admin did is undone. A hub they moved, re-levelled or removed
 * stays as they left it, and a hub they already added where a new one belongs is kept.
 *
 * From the second list: the level 3 hub goes to its corrected place under the Capital, wherever
 * it is now, because the plan's owner reported it as misplaced. What is planned for it stays.
 * Nothing else is touched, so a hub an admin removed since is not brought back.
 */
export function upgradeHubs(plan, from = 1) {
  let changed = false;
  plan.hubs ||= {};
  if (from < 2) {
    for (const [id, seed] of Object.entries(SEED_HUBS)) {
      const saved = plan.hubs[id];
      const first = FIRST_SEED[id];
      if (first) {
        if (!saved || !saved.approx || saved.x !== first[0] || saved.y !== first[1]) continue;
        const { approx, ...rest } = saved;
        plan.hubs[id] = { ...rest, x: seed.x, y: seed.y, level: saved.level || seed.level };
        changed = true;
      } else if (!saved && !Object.values(plan.hubs).some((h) => Math.hypot(h.x - seed.x, h.y - seed.y) < 3)) {
        plan.hubs[id] = { ...seed };
        changed = true;
      }
    }
  }
  if (from < 3) {
    const seed = SEED_HUBS.H4;
    const threes = Object.keys(plan.hubs).filter((id) => plan.hubs[id].level === 3);
    // H4 if it is still the level 3 hub; otherwise the only level 3 hub on the map, if there is just one.
    const id = plan.hubs.H4?.level === 3 ? "H4" : threes.length === 1 ? threes[0] : "";
    const hub = id && plan.hubs[id];
    if (hub && (hub.x !== seed.x || hub.y !== seed.y)) {
      const { approx, ...rest } = hub;
      plan.hubs[id] = { ...rest, x: seed.x, y: seed.y };
      changed = true;
    }
  }
  return changed;
}

export function emptyHub() {
  return { holder: "", coords: "", notes: "" };
}

/** A hub with its plan wiped: where it is and what level it is, nothing else. */
export function bareHub(hub) {
  return { level: HUB_LEVELS.includes(hub.level) ? hub.level : 0, x: hub.x, y: hub.y, ...(hub.approx ? { approx: true } : {}) };
}

export function emptyCity() {
  return {
    owner: "",
    planned: "",
    backup: "",
    status: "Unassigned",
    priority: "normal",
    date: "",
    notes: "",
    coords: "",
    locked: false,
  };
}

export function defaultMeta() {
  return { title: "State 277 City Plan", locked: false, note: "" };
}

export function defaultPlan() {
  return {
    meta: defaultMeta(),
    alliances: DEFAULT_ALLIANCES.map((a) => ({ ...a })),
    cities: {}, // sparse: a missing city is emptyCity()
    layout: {}, // sparse: a missing entry uses the built-in position
    hubs: Object.fromEntries(Object.entries(SEED_HUBS).map(([id, hub]) => [id, { ...hub }])), // { level, x, y, approx?, holder, coords, notes }
  };
}

/** A hub is on the map once it has a position. */
export function hubExists(plan, id) {
  const saved = plan.hubs && plan.hubs[id];
  return isHub(id) && !!saved && Number.isFinite(saved.x) && Number.isFinite(saved.y);
}

/** The hub's record, or null if there is no such hub on the map. */
export function hubOf(plan, id) {
  if (!hubExists(plan, id)) return null;
  const saved = plan.hubs[id];
  return {
    ...emptyHub(),
    ...saved,
    id,
    level: HUB_LEVELS.includes(saved.level) ? saved.level : 0,
    placed: !saved.approx,
  };
}

/** Every hub on the map, in id order. */
export function hubsOf(plan) {
  return HUB_IDS.filter((id) => hubExists(plan, id)).map((id) => hubOf(plan, id));
}

/**
 * The id a new hub would get, or "" when the map is full. Numbers above the highest in use go
 * first, so a hub that was just removed does not hand its name straight to a new one.
 */
export function freeHubId(plan) {
  const used = HUB_IDS.filter((id) => hubExists(plan, id));
  const next = HUB_IDS[used.length ? HUB_IDS.indexOf(used[used.length - 1]) + 1 : 0];
  return next || HUB_IDS.find((id) => !hubExists(plan, id)) || "";
}

export function cityOf(plan, id) {
  return { ...emptyCity(), ...(plan.cities[id] || {}) };
}

export function positionOf(plan, id) {
  const moved = plan.layout[id];
  const base = CITY_BY_ID[id];
  return moved ? { x: moved.x, y: moved.y } : { x: base.x, y: base.y };
}

export function allianceOf(plan, id) {
  return plan.alliances.find((a) => a.id === id) || null;
}

/** How many cities are planned for an alliance, the Capital aside. */
export function citiesOf(plan, allianceId) {
  let n = 0;
  for (const city of CITIES) if (city.level !== 7 && plan.cities[city.id]?.planned === allianceId) n += 1;
  return n;
}

const fullMessage = (a, have) => `${a.tag} already has ${have} of ${capOf(a)} cities. Take one off first, or raise its city cap.`;

// ------------------------------------------------------------ unlock stages
//
// The game opens cities by level as a season goes on, so an alliance holds lower cities for a
// while and trades up when the next level opens. A stage is named by the highest city level
// that is open: 1 to 6, and 7 once the Capital is open too. Stage 7 is the full plan, the
// `planned` field of every city. An earlier stage shows the full plan's cities that are open
// by then, changed by what was set for that stage or an earlier one: `stages` on a city's
// record, { "3": "stry", "5": "" }, reads "STRY holds it from the Level 3 unlock, nobody from
// the Level 5 unlock". A setting lasts through the later stages until another one replaces
// it; the full plan always has the last word.

export const FULL_STAGE = 7;
export const STAGES = [1, 2, 3, 4, 5, 6, 7];

/** The stages in use. Levels that open together share one: the admin switches the lower one off. */
export function stagesOf(plan) {
  return STAGES.filter((s) => s === FULL_STAGE || !plan.meta.unlock?.[s]?.off);
}

/** "Level 1", "Levels 1 to 3", "Everything": what is open at a stage. */
export const stageOpen = (s) => (s >= FULL_STAGE ? "Everything" : s === 1 ? "Level 1" : `Levels 1 to ${s}`);
/** "the Level 3 unlock": the moment a stage starts. */
export const stageUnlock = (s) => (s >= FULL_STAGE ? "the Capital unlock" : `the Level ${s} unlock`);

/** Who holds a city at a stage: an alliance id, or "" for nobody (or still locked). */
export function holderAt(plan, id, stage) {
  const record = plan.cities[id];
  if (stage >= FULL_STAGE) return record?.planned || "";
  const level = CITY_BY_ID[id].level;
  if (level > stage) return "";
  const set = record?.stages;
  if (set) {
    for (let s = stage; s >= level; s--) {
      if (typeof set[s] !== "string" || plan.meta.unlock?.[s]?.off) continue;
      return set[s] && allianceOf(plan, set[s]) ? set[s] : "";
    }
  }
  return record?.planned || "";
}

/** How many cities an alliance holds at a stage, the Capital aside. */
export function citiesAt(plan, allianceId, stage) {
  let n = 0;
  for (const city of CITIES) if (city.level !== 7 && holderAt(plan, city.id, stage) === allianceId) n += 1;
  return n;
}

/**
 * The plan as it stands at a stage, in the shape of a plan: `planned` is who holds each city
 * then. A city whose level is still locked is `sealed`; one held by someone other than the
 * full plan's alliance is `interim`. Stage 7 is the plan itself.
 */
export function planAt(plan, stage) {
  if (stage >= FULL_STAGE) return plan;
  const cities = {};
  for (const city of CITIES) {
    const record = cityOf(plan, city.id);
    const holder = holderAt(plan, city.id, stage);
    if (city.level > stage) cities[city.id] = { ...record, planned: "", status: "Unassigned", priority: "normal", sealed: true };
    else if (holder === record.planned) cities[city.id] = record;
    else cities[city.id] = { ...record, planned: holder, status: holder ? "Proposed" : "Unassigned", priority: "normal", interim: true };
  }
  return { ...plan, cities };
}

/**
 * What changes hands when a stage starts: every city whose holder differs from the stage
 * before. Returns [{ id, level, from, to }] with alliance ids, highest level first.
 */
export function stageTargets(plan, stage) {
  const list = stagesOf(plan);
  const before = list[list.indexOf(stage) - 1] || 0;
  const out = [];
  for (const city of CITIES) {
    const from = before ? holderAt(plan, city.id, before) : "";
    const to = holderAt(plan, city.id, stage);
    if (from !== to) out.push({ id: city.id, level: city.level, from, to });
  }
  return out.sort((a, b) => b.level - a.level || a.id.localeCompare(b.id, "en", { numeric: true }));
}

/** The alliances that hold more than their city cap at a stage: [{ id, have, cap }]. */
export function overCapAt(plan, stage) {
  const out = [];
  for (const a of plan.alliances) {
    const have = citiesAt(plan, a.id, stage);
    if (have > capAt(a, stage)) out.push({ id: a.id, have, cap: capAt(a, stage) });
  }
  return out;
}

/** The admin's notes on when each level opens: { "3": { when: "Day 11", off: true } }, kept sparse. */
function cleanUnlock(raw) {
  const out = {};
  if (!isRecord(raw)) return out;
  for (const s of STAGES) {
    const row = isRecord(raw[s]) ? raw[s] : {};
    const when = oneLine(row.when, 24);
    const off = s !== FULL_STAGE && !!row.off;
    if (when || off) out[s] = { ...(when ? { when } : {}), ...(off ? { off: true } : {}) };
  }
  return out;
}

/** A city's stage settings from a file: only real stages the city is open at, only roster alliances. */
function cleanStages(raw, level, ids) {
  const out = {};
  if (!isRecord(raw)) return out;
  for (const s of STAGES) {
    if (s >= FULL_STAGE || s < level || typeof raw[s] !== "string") continue;
    const v = raw[s].toLowerCase();
    if (!v || ids.has(v)) out[s] = v;
  }
  return out;
}

export function isEmptyCity(c) {
  const e = emptyCity();
  return Object.keys(e).every((k) => c[k] === e[k]) && !Object.keys(c.stages || {}).length;
}

// ---------------------------------------------------------------- sanitising

const clean = (v, max) =>
  String(v ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .slice(0, max);
const oneLine = (v, max) => clean(v, max).replace(/\s+/g, " ").trim();
const isColor = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isId = (v) => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,31}$/.test(v);
const clampPct = (v) => Math.min(99, Math.max(1, Math.round(Number(v) * 100) / 100));
const isCity = (id) => typeof id === "string" && id in CITY_BY_ID;
const isHub = (id) => typeof id === "string" && id in HUB_BY_ID;
const isRecord = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isNumber = (v) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v));

function cleanCityPatch(patch, plan, role, errors) {
  const out = {};
  if (!isRecord(patch)) return out;
  const ids = new Set(plan.alliances.map((a) => a.id));
  for (const key of ["owner", "planned", "backup"]) {
    if (key in patch) {
      const v = patch[key] ?? "";
      if (typeof v !== "string" || (v && !ids.has(v))) errors.push("That alliance is no longer on the roster.");
      else out[key] = v;
    }
  }
  if ("status" in patch) {
    if (STATUSES.includes(patch.status)) out.status = patch.status;
    else errors.push("Unknown status.");
  }
  if ("priority" in patch) {
    if (PRIORITIES.includes(patch.priority)) out.priority = patch.priority;
    else errors.push("Unknown priority.");
  }
  if ("date" in patch) {
    if (!patch.date) out.date = "";
    else if (isDate(patch.date)) out.date = patch.date;
    else errors.push("Dates must look like 2026-12-31.");
  }
  if ("notes" in patch) out.notes = clean(patch.notes, 600).trim();
  if ("coords" in patch) out.coords = oneLine(patch.coords, 24);
  if ("locked" in patch && role === "admin") out.locked = !!patch.locked;
  return out;
}

function cleanAlliance(a, errors) {
  if (!isRecord(a)) {
    errors.push("Missing alliance details.");
    return null;
  }
  const tag = oneLine(a.tag, 8);
  const name = oneLine(a.name, 40);
  if (!isId(a.id)) errors.push("Bad alliance id.");
  if (!tag || !name) errors.push("Enter both an alliance tag and a name.");
  if (!isColor(a.color)) errors.push("Pick a map colour.");
  const power = Math.max(0, Math.min(1e15, Math.round(Number(a.power) || 0)));
  const corner = typeof a.corner === "string" && Object.hasOwn(CORNERS, a.corner) ? a.corner : "";
  const out = { id: a.id, tag, name, color: String(a.color).toLowerCase(), power, corner };
  if (isNumber(a.cap)) out.cap = capOf(a); // left out when the caller is not changing it
  const caps = cleanCaps(a.caps); // the same for the caps of the unlock stages
  if (caps) out.caps = caps;
  return out;
}

/**
 * Checks an operation against the plan and the caller's role.
 * Returns { op } with a cleaned copy, or { error } with a message for the person.
 * Roles: "viewer" < "editor" < "admin".
 */
export function checkOp(op, plan, role) {
  const errors = [];
  if (!isRecord(op)) return { error: "Nothing to save." };
  if (role !== "editor" && role !== "admin") return { error: "Sign in with a leader passcode to make changes." };
  const admin = role === "admin";
  const adminOnly = () => ({ error: "Only an admin can do that." });

  switch (op.t) {
    case "city": {
      if (!isCity(op.id)) return { error: "Unknown city." };
      if (plan.meta.locked && !admin) return { error: "The plan is locked. Ask an admin to unlock it." };
      if (cityOf(plan, op.id).locked && !admin) return { error: `${op.id} is finalized. Only an admin can change it.` };
      const patch = cleanCityPatch(op.patch, plan, role, errors);
      if (errors.length) return { error: errors[0] };
      if (!Object.keys(patch).length) return { error: "Nothing to save." };
      if (patch.planned && patch.planned !== cityOf(plan, op.id).planned && CITY_BY_ID[op.id].level !== 7) {
        const a = allianceOf(plan, patch.planned);
        const have = citiesOf(plan, a.id);
        if (have >= capOf(a)) return { error: fullMessage(a, have) };
      }
      return { op: { t: "city", id: op.id, patch } };
    }
    case "cities": {
      if (!admin) return adminOnly();
      const patches = {};
      for (const [id, patch] of Object.entries(isRecord(op.patches) ? op.patches : {})) {
        if (!isCity(id)) return { error: "Unknown city." };
        const p = cleanCityPatch(patch, plan, role, errors);
        if (Object.keys(p).length) patches[id] = p;
      }
      if (errors.length) return { error: errors[0] };
      if (!Object.keys(patches).length) return { error: "Nothing to change." };
      // No alliance may be taken past its city cap by the change as a whole.
      for (const a of plan.alliances) {
        let after = 0;
        for (const city of CITIES) {
          if (city.level === 7) continue;
          const planned = patches[city.id] && "planned" in patches[city.id] ? patches[city.id].planned : plan.cities[city.id]?.planned;
          if (planned === a.id) after += 1;
        }
        if (after > capOf(a) && after > citiesOf(plan, a.id)) return { error: `${a.tag} would have ${after} cities, more than its city cap of ${capOf(a)}.` };
      }
      return { op: { t: "cities", patches, label: oneLine(op.label, 80) || "Updated several cities" } };
    }
    case "stage": {
      if (!isCity(op.id)) return { error: "Unknown city." };
      const s = Math.round(Number(op.s));
      if (!isNumber(op.s) || s < 1 || s >= FULL_STAGE) return { error: "Unknown unlock stage." };
      if (plan.meta.unlock?.[s]?.off) return { error: "That unlock stage is switched off." };
      const city = CITY_BY_ID[op.id];
      if (city.level > s) return { error: `${op.id} is ${city.level === 7 ? "the Capital" : `a Level ${city.level} city`}: still locked at ${stageUnlock(s)}.` };
      if (plan.meta.locked && !admin) return { error: "The plan is locked. Ask an admin to unlock it." };
      if (cityOf(plan, op.id).locked && !admin) return { error: `${op.id} is finalized. Only an admin can change it.` };
      const holder = op.holder ?? "";
      if (typeof holder !== "string" || (holder && !allianceOf(plan, holder))) return { error: "That alliance is no longer on the roster." };
      if (holder === holderAt(plan, op.id, s)) return { error: "Nothing to change.", noop: true };
      if (holder) {
        const a = allianceOf(plan, holder);
        const have = citiesAt(plan, a.id, s);
        if (have >= capAt(a, s)) return { error: `${a.tag} already holds ${have} of ${capAt(a, s)} cities at ${stageUnlock(s)}. Take one off there first, or raise its city cap for that stage.` };
      }
      return { op: { t: "stage", s, id: op.id, holder } };
    }
    case "stageClear": {
      if (!admin) return adminOnly();
      const s = Math.round(Number(op.s));
      if (!isNumber(op.s) || s < 0 || s >= FULL_STAGE) return { error: "Unknown unlock stage." };
      const any = Object.values(plan.cities).some((c) => (s ? typeof c.stages?.[s] === "string" : Object.keys(c.stages || {}).length));
      if (!any) return { error: "Nothing is set there." };
      return { op: { t: "stageClear", s } };
    }
    case "alliance": {
      if (!admin) return adminOnly();
      const a = cleanAlliance(op.a, errors);
      if (errors.length) return { error: errors[0] };
      const exists = plan.alliances.some((x) => x.id === a.id);
      if (!exists && plan.alliances.length >= 40) return { error: "The roster is full (40 alliances)." };
      return { op: { t: "alliance", a } };
    }
    case "allianceRemove": {
      if (!admin) return adminOnly();
      if (typeof op.id !== "string" || !allianceOf(plan, op.id)) return { error: "That alliance is already gone." };
      return { op: { t: "allianceRemove", id: op.id } };
    }
    case "cap": {
      // A leader knows their own alliance's tech, so leaders set this, not only admins.
      const a = typeof op.id === "string" ? allianceOf(plan, op.id) : null;
      if (!a) return { error: "That alliance is no longer on the roster." };
      if (plan.meta.locked && !admin) return { error: "The plan is locked. Ask an admin to unlock it." };
      const cap = Math.round(Number(op.cap));
      if (!isNumber(op.cap) || cap < CAP_MIN || cap > CAP_MAX) return { error: `A city cap is ${CAP_MIN} to ${CAP_MAX}.` };
      const have = citiesOf(plan, a.id);
      if (cap < have && cap < capOf(a)) return { error: `${a.tag} has ${have} cities planned. Take some off before lowering its cap to ${cap}.` };
      return { op: { t: "cap", id: op.id, cap } };
    }
    case "stageCap": {
      // The cap of one unlock stage. The full plan's cap is the "cap" operation above.
      const a = typeof op.id === "string" ? allianceOf(plan, op.id) : null;
      if (!a) return { error: "That alliance is no longer on the roster." };
      const s = Math.round(Number(op.s));
      if (!isNumber(op.s) || s < 1 || s >= FULL_STAGE) return { error: "Unknown unlock stage." };
      if (plan.meta.unlock?.[s]?.off) return { error: "That unlock stage is switched off." };
      if (plan.meta.locked && !admin) return { error: "The plan is locked. Ask an admin to unlock it." };
      const cap = Math.round(Number(op.cap));
      if (!isNumber(op.cap) || cap < CAP_MIN || cap > CAP_MAX) return { error: `A city cap is ${CAP_MIN} to ${CAP_MAX}.` };
      if (cap === capAt(a, s)) return { error: "Nothing to change.", noop: true };
      const have = citiesAt(plan, a.id, s);
      if (cap < have && cap < capAt(a, s)) return { error: `${a.tag} holds ${have} cities at ${stageUnlock(s)}. Take some off there before lowering its cap to ${cap}.` };
      return { op: { t: "stageCap", id: op.id, s, cap } };
    }
    case "move": {
      if (!admin) return adminOnly();
      if (!isCity(op.id)) return { error: "Unknown city." };
      if (!isNumber(op.x) || !isNumber(op.y)) return { error: "Bad position." };
      return { op: { t: "move", id: op.id, x: clampPct(op.x), y: clampPct(op.y) } };
    }
    case "moveReset": {
      if (!admin) return adminOnly();
      return { op: { t: "moveReset" } };
    }
    case "hub": {
      if (!hubExists(plan, op.id)) return { error: "That trade hub is no longer on the map." };
      if (plan.meta.locked && !admin) return { error: "The plan is locked. Ask an admin to unlock it." };
      const p = isRecord(op.patch) ? op.patch : {};
      const patch = {};
      if ("level" in p) {
        if (!admin) return adminOnly();
        if (!isNumber(p.level) || !HUB_LEVELS.includes(Number(p.level))) return { error: "Bad hub level." };
        patch.level = Number(p.level);
      }
      if ("holder" in p) {
        const v = p.holder ?? "";
        if (typeof v !== "string" || (v && !allianceOf(plan, v))) return { error: "That alliance is no longer on the roster." };
        patch.holder = v;
      }
      if ("coords" in p) patch.coords = oneLine(p.coords, 24);
      if ("notes" in p) patch.notes = clean(p.notes, 300).trim();
      if (!Object.keys(patch).length) return { error: "Nothing to save." };
      return { op: { t: "hub", id: op.id, patch } };
    }
    case "hubMove": {
      if (!admin) return adminOnly();
      if (!hubExists(plan, op.id)) return { error: "That trade hub is no longer on the map." };
      if (!isNumber(op.x) || !isNumber(op.y)) return { error: "Bad position." };
      return { op: { t: "hubMove", id: op.id, x: clampPct(op.x), y: clampPct(op.y) } };
    }
    case "hubAdd": {
      if (!admin) return adminOnly();
      if (!isHub(op.id)) return { error: "Unknown trade hub." };
      if (hubExists(plan, op.id)) return { error: "Someone else just added a hub. Try again." };
      if (!isNumber(op.level) || !HUB_LEVELS.includes(Number(op.level))) return { error: "Bad hub level." };
      if (!isNumber(op.x) || !isNumber(op.y)) return { error: "Bad position." };
      return { op: { t: "hubAdd", id: op.id, level: Number(op.level), x: clampPct(op.x), y: clampPct(op.y) } };
    }
    case "hubRemove": {
      if (!admin) return adminOnly();
      if (!hubExists(plan, op.id)) return { error: "That trade hub is already gone." };
      return { op: { t: "hubRemove", id: op.id } };
    }
    case "meta": {
      if (!admin) return adminOnly();
      const patch = {};
      const p = isRecord(op.patch) ? op.patch : {};
      if ("title" in p) patch.title = oneLine(p.title, 60) || defaultMeta().title;
      if ("locked" in p) patch.locked = !!p.locked;
      if ("note" in p) patch.note = clean(p.note, 300).trim();
      if ("unlock" in p) patch.unlock = cleanUnlock(p.unlock);
      if (!Object.keys(patch).length) return { error: "Nothing to save." };
      return { op: { t: "meta", patch } };
    }
    case "reset": {
      if (!admin) return adminOnly();
      return { op: { t: "reset" } };
    }
    case "import": {
      if (!admin) return adminOnly();
      const plan2 = normalizeImport(op.plan);
      if (!plan2) return { error: "That file is not a city plan." };
      // A file with no trade hubs (a lastz.guide export, say) leaves the map's hubs where they
      // are, with nothing planned for them.
      if (!Object.keys(plan2.hubs).length) {
        for (const hub of hubsOf(plan)) plan2.hubs[hub.id] = bareHub(hub);
      }
      return { op: { t: "import", plan: plan2 } };
    }
    default:
      return { error: "Unknown change." };
  }
}

/** A city's stage settings with one alliance taken out, or null if it was not in them. */
export function withoutAlliance(stages, allianceId) {
  if (!stages || !Object.values(stages).includes(allianceId)) return null;
  return Object.fromEntries(Object.entries(stages).filter(([, v]) => v !== allianceId));
}

/** Applies a checked operation in place. `stamp` = { by, at } is recorded on changed cities. */
export function applyOp(plan, op, stamp = {}) {
  const touch = (id, patch) => {
    const next = { ...cityOf(plan, id), ...patch };
    if (stamp.by) next.by = stamp.by;
    if (stamp.uid) next.uid = stamp.uid;
    if (stamp.at) next.at = stamp.at;
    plan.cities[id] = next;
  };
  switch (op.t) {
    case "city":
      touch(op.id, op.patch);
      break;
    case "cities":
      for (const [id, patch] of Object.entries(op.patches)) touch(id, patch);
      break;
    case "stage": {
      const record = cityOf(plan, op.id);
      const stages = { ...(record.stages || {}) };
      delete stages[op.s];
      // Only a setting that differs from what the stage would show anyway is worth keeping.
      const without = holderAt({ ...plan, cities: { ...plan.cities, [op.id]: { ...record, stages } } }, op.id, op.s);
      if (op.holder !== without) stages[op.s] = op.holder;
      touch(op.id, { stages });
      if (!Object.keys(stages).length) delete plan.cities[op.id].stages;
      break;
    }
    case "stageClear":
      for (const [id, c] of Object.entries(plan.cities)) {
        if (!c.stages) continue;
        const stages = { ...c.stages };
        if (op.s) delete stages[op.s];
        const next = { ...c, stages };
        if (!op.s || !Object.keys(stages).length) delete next.stages;
        plan.cities[id] = next;
      }
      break;
    case "alliance": {
      const i = plan.alliances.findIndex((a) => a.id === op.a.id);
      if (op.a.corner) {
        for (const other of plan.alliances) if (other.id !== op.a.id && other.corner === op.a.corner) other.corner = "";
      }
      // Editing the roster row does not touch the city cap, which is set on its own.
      const kept = {};
      if (i >= 0) for (const key of ["cap", "caps"]) if (!(key in op.a) && key in plan.alliances[i]) kept[key] = plan.alliances[i][key];
      if (i >= 0) plan.alliances[i] = { ...op.a, ...kept };
      else plan.alliances.push({ ...op.a });
      break;
    }
    case "cap": {
      const a = allianceOf(plan, op.id);
      if (a) a.cap = op.cap;
      break;
    }
    case "stageCap": {
      const a = allianceOf(plan, op.id);
      if (!a) break;
      const caps = cleanCaps({ ...(a.caps || {}), [op.s]: op.cap });
      if (caps) a.caps = caps;
      else delete a.caps;
      break;
    }
    case "allianceRemove":
      plan.alliances = plan.alliances.filter((a) => a.id !== op.id);
      for (const [id, c] of Object.entries(plan.cities)) {
        const patch = {};
        for (const key of ["owner", "planned", "backup"]) if (c[key] === op.id) patch[key] = "";
        const stages = withoutAlliance(c.stages, op.id);
        if (stages) patch.stages = stages;
        if (!Object.keys(patch).length) continue;
        plan.cities[id] = { ...c, ...patch };
        if (stages && !Object.keys(stages).length) delete plan.cities[id].stages;
      }
      for (const [id, h] of Object.entries(plan.hubs || {})) {
        if (h.holder === op.id) plan.hubs[id] = { ...h, holder: "" };
      }
      break;
    case "move":
      plan.layout[op.id] = { x: op.x, y: op.y };
      break;
    case "moveReset":
      plan.layout = {}; // cities only: a hub has no standard position to go back to
      break;
    case "hub":
      plan.hubs = plan.hubs || {};
      plan.hubs[op.id] = { ...(plan.hubs[op.id] || {}), ...op.patch };
      if (stamp.by) plan.hubs[op.id].by = stamp.by;
      if (stamp.uid) plan.hubs[op.id].uid = stamp.uid;
      if (stamp.at) plan.hubs[op.id].at = stamp.at;
      break;
    case "hubMove": {
      plan.hubs = plan.hubs || {};
      const { approx, ...rest } = plan.hubs[op.id] || {};
      plan.hubs[op.id] = { ...rest, x: op.x, y: op.y }; // an admin put it here: no longer approximate
      break;
    }
    case "hubAdd":
      plan.hubs = plan.hubs || {};
      plan.hubs[op.id] = { level: op.level, x: op.x, y: op.y, approx: true }; // until an admin drags it into place
      if (stamp.by) plan.hubs[op.id].by = stamp.by;
      if (stamp.uid) plan.hubs[op.id].uid = stamp.uid;
      if (stamp.at) plan.hubs[op.id].at = stamp.at;
      break;
    case "hubRemove":
      if (plan.hubs) delete plan.hubs[op.id];
      break;
    case "meta":
      plan.meta = { ...plan.meta, ...op.patch };
      break;
    case "reset":
      plan.cities = {};
      // The hubs stay on the map; only what was planned for them goes.
      for (const id of Object.keys(plan.hubs || {})) {
        if (hubExists(plan, id)) plan.hubs[id] = bareHub(plan.hubs[id]);
        else delete plan.hubs[id];
      }
      break;
    case "import":
      plan.meta = { ...defaultMeta(), ...op.plan.meta };
      plan.alliances = op.plan.alliances;
      plan.cities = op.plan.cities;
      plan.layout = op.plan.layout;
      plan.hubs = op.plan.hubs || {};
      break;
  }
  return plan;
}

/** One-line description of a checked operation for the activity log. */
export function describeOp(plan, op) {
  const tag = (id) => allianceOf(plan, id)?.tag || "nobody";
  switch (op.t) {
    case "city": {
      const before = cityOf(plan, op.id);
      const p = op.patch;
      const parts = [];
      if ("planned" in p && p.planned !== before.planned) parts.push(p.planned ? `planned for ${tag(p.planned)}` : "plan cleared");
      if ("owner" in p && p.owner !== before.owner) parts.push(p.owner ? `held by ${tag(p.owner)}` : "owner cleared");
      if ("backup" in p && p.backup !== before.backup) parts.push(p.backup ? `backup ${tag(p.backup)}` : "backup cleared");
      if ("status" in p && p.status !== before.status) parts.push(p.status.toLowerCase());
      if ("priority" in p && p.priority !== before.priority) parts.push(`${p.priority} priority`);
      if ("date" in p && p.date !== before.date) parts.push(p.date ? `date ${p.date}` : "date cleared");
      if ("locked" in p && p.locked !== before.locked) parts.push(p.locked ? "finalized" : "reopened");
      if ("notes" in p && p.notes !== before.notes) parts.push("notes updated");
      if ("coords" in p && p.coords !== before.coords) parts.push("coordinates updated");
      return `${op.id}: ${parts.length ? parts.join(", ") : "saved"}`;
    }
    case "cities":
      return `${op.label} (${Object.keys(op.patches).length} cities)`;
    case "stage":
      return `${op.id}: ${op.holder ? `${tag(op.holder)} holds it` : "nobody holds it"} from ${stageUnlock(op.s)}`;
    case "stageClear":
      return op.s ? `Cleared what was set for ${stageUnlock(op.s)}` : "Cleared every unlock stage";
    case "alliance":
      return allianceOf(plan, op.a.id) ? `Updated alliance ${op.a.tag}` : `Added alliance ${op.a.tag}`;
    case "allianceRemove":
      return `Removed alliance ${tag(op.id)}`;
    case "cap":
      return `${tag(op.id)}: city cap set to ${op.cap}`;
    case "stageCap":
      return `${tag(op.id)}: city cap at ${stageUnlock(op.s)} set to ${op.cap}`;
    case "move":
      return `Moved ${op.id} on the map`;
    case "moveReset":
      return "Restored the standard city positions";
    case "hub": {
      const before = hubOf(plan, op.id) || emptyHub();
      const p = op.patch;
      const parts = [];
      if ("level" in p && p.level !== before.level) parts.push(p.level ? `level ${p.level}` : "level not known");
      if ("holder" in p && p.holder !== before.holder) parts.push(p.holder ? `planned for ${tag(p.holder)}` : "plan cleared");
      if ("coords" in p && p.coords !== before.coords) parts.push("coordinates updated");
      if ("notes" in p && p.notes !== before.notes) parts.push("notes updated");
      return `Trade hub ${op.id}: ${parts.length ? parts.join(", ") : "saved"}`;
    }
    case "hubMove":
      return `Moved trade hub ${op.id} on the map`;
    case "hubAdd":
      return `Added trade hub ${op.id}${op.level ? `, level ${op.level}` : ""}`;
    case "hubRemove":
      return `Removed trade hub ${op.id}`;
    case "meta":
      if ("locked" in op.patch && op.patch.locked !== plan.meta.locked) return op.patch.locked ? "Locked the plan" : "Unlocked the plan";
      if ("unlock" in op.patch && JSON.stringify(op.patch.unlock) !== JSON.stringify(plan.meta.unlock || {})) return "Updated the unlock schedule";
      return "Updated the plan title or notice";
    case "reset":
      return "Cleared every city assignment";
    case "import":
      return "Imported a plan from a file";
    default:
      return "Changed the plan";
  }
}

// ------------------------------------------------------------ import / export

export function exportPlan(plan) {
  return {
    app: "state-city-planner",
    version: 1,
    state: STATE_NUMBER,
    exportedAt: new Date().toISOString(),
    meta: plan.meta,
    alliances: plan.alliances,
    cities: plan.cities,
    layout: plan.layout,
    hubs: plan.hubs || {},
  };
}

/**
 * Accepts this app's export, and also the JSON that the lastz.guide planner exports
 * (currentOwner / plannedAlliance / backupAlliance field names). Returns null if unusable.
 */
export function normalizeImport(raw) {
  if (!isRecord(raw) || !isRecord(raw.cities)) return null;
  const errors = [];
  const alliances = [];
  const seen = new Set();
  for (const a of Array.isArray(raw.alliances) ? raw.alliances.slice(0, 40) : []) {
    const id = String(a?.id ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+/, "")
      .slice(0, 32);
    const cleaned = cleanAlliance({ ...a, id, color: isColor(a?.color) ? a.color : "#888888" }, errors);
    if (cleaned && isId(id) && cleaned.tag && cleaned.name && !seen.has(id)) {
      seen.add(id);
      alliances.push(cleaned);
    }
  }
  const takenCorners = new Set();
  for (const a of alliances) {
    if (a.corner && takenCorners.has(a.corner)) a.corner = "";
    if (a.corner) takenCorners.add(a.corner);
  }
  const shell = { alliances, meta: defaultMeta(), cities: {}, layout: {}, hubs: {} };
  const cities = {};
  for (const [id, c] of Object.entries(raw.cities)) {
    if (!isCity(id) || !isRecord(c)) continue;
    const ref = (v) => (seen.has(String(v ?? "").toLowerCase()) ? String(v).toLowerCase() : "");
    const patch = cleanCityPatch(
      {
        owner: ref(c.owner ?? c.currentOwner),
        planned: ref(c.planned ?? c.plannedAlliance),
        backup: ref(c.backup ?? c.backupAlliance),
        status: STATUSES.includes(c.status) ? c.status : "Unassigned",
        priority: PRIORITIES.includes(c.priority) ? c.priority : "normal",
        date: isDate(c.date) ? c.date : "",
        notes: c.notes ?? "",
        coords: c.coords ?? "",
        locked: !!c.locked,
      },
      shell,
      "admin",
      [],
    );
    const record = { ...emptyCity(), ...patch };
    const stages = cleanStages(c.stages, CITY_BY_ID[id].level, seen);
    if (Object.keys(stages).length) record.stages = stages;
    if (!isEmptyCity(record)) cities[id] = record;
  }
  const layout = {};
  for (const [id, p] of Object.entries(isRecord(raw.layout) ? raw.layout : {})) {
    if (isCity(id) && isRecord(p) && isNumber(p.x) && isNumber(p.y)) {
      layout[id] = { x: clampPct(p.x), y: clampPct(p.y) };
    }
  }
  const hubs = {};
  for (const [id, h] of Object.entries(isRecord(raw.hubs) ? raw.hubs : {})) {
    // A hub without a position is not on the map, so there is nothing to bring in.
    if (!isHub(id) || !isRecord(h) || !isNumber(h.x) || !isNumber(h.y)) continue;
    const record = { level: isNumber(h.level) && HUB_LEVELS.includes(Number(h.level)) ? Number(h.level) : 0, x: clampPct(h.x), y: clampPct(h.y) };
    if (h.approx) record.approx = true;
    const holder = String(h.holder ?? "").toLowerCase();
    if (seen.has(holder)) record.holder = holder;
    if (h.coords) record.coords = oneLine(h.coords, 24);
    if (h.notes) record.notes = clean(h.notes, 300).trim();
    hubs[id] = record;
  }
  const meta = defaultMeta();
  if (isRecord(raw.meta)) {
    if (raw.meta.title) meta.title = oneLine(raw.meta.title, 60);
    if (raw.meta.note) meta.note = clean(raw.meta.note, 300).trim();
    const unlock = cleanUnlock(raw.meta.unlock);
    if (Object.keys(unlock).length) meta.unlock = unlock;
  }
  return { meta, alliances, cities, layout, hubs };
}

// --------------------------------------------------------------------- stats

/** `stage` is the unlock stage `plan` shows (see planAt), so each alliance gets that stage's cap. */
export function planStats(plan, stage = FULL_STAGE) {
  let assigned = 0;
  let contested = 0;
  let finalized = 0;
  // total counts the Capital; cities does not, and is what the city cap is measured against.
  const perAlliance = Object.fromEntries(plan.alliances.map((a) => [a.id, { total: 0, cities: 0, cap: capAt(a, stage), levels: {} }]));
  let openCities = 0;
  let sealed = 0;
  for (const city of CITIES) {
    const c = cityOf(plan, city.id);
    if (c.sealed) sealed += 1; // a stage's view of the plan: this level has not opened yet
    else if (c.planned) {
      assigned += 1;
      const row = perAlliance[c.planned];
      if (row) {
        row.total += 1;
        if (city.level !== 7) row.cities += 1;
        row.levels[city.level] = (row.levels[city.level] || 0) + 1;
      }
    } else if (city.level !== 7) openCities += 1;
    if (c.status === "Contested") contested += 1;
    if (c.locked) finalized += 1;
  }
  return {
    regular: CITIES.length - 1,
    capital: 1,
    alliances: plan.alliances.length,
    assigned,
    unassigned: CITIES.length - assigned - sealed,
    sealed,
    openCities,
    contested,
    finalized,
    perAlliance,
  };
}

/**
 * Draft split: each alliance with a starting corner gets the open cities nearest its corner,
 * as many as its city cap still has room for. Cities that are planned or finalized, and the
 * Capital, are left alone.
 */
export function draftFromCorners(plan) {
  const cornerPoint = { tl: [0, 0], tr: [100, 0], bl: [0, 100], br: [100, 100] };
  const homes = plan.alliances.filter((a) => a.corner).map((a) => ({ id: a.id, p: cornerPoint[a.corner], room: capOf(a) - citiesOf(plan, a.id) }));
  const patches = {};
  if (!homes.length) return patches;
  const wants = [];
  for (const city of CITIES) {
    if (city.level === 7) continue;
    const c = cityOf(plan, city.id);
    if (c.planned || c.locked) continue;
    const pos = positionOf(plan, city.id);
    let best = null;
    for (const h of homes) {
      // Compare in map units so the wider-than-tall map does not skew the split.
      const dx = ((pos.x - h.p[0]) / 100) * MAP_W;
      const dy = ((pos.y - h.p[1]) / 100) * MAP_H;
      const d = dx * dx + dy * dy;
      if (!best || d < best.d) best = { home: h, d };
    }
    wants.push({ id: city.id, ...best });
  }
  wants.sort((a, b) => a.d - b.d);
  for (const want of wants) {
    if (want.home.room <= 0) continue;
    want.home.room -= 1;
    patches[want.id] = { planned: want.home.id, status: "Proposed" };
  }
  return patches;
}

const CORNER_POINT = { tl: [0, 0], tr: [100, 0], bl: [0, 100], br: [100, 100] };

/**
 * Advance routes: for each alliance with a starting corner, the shortest set of legs
 * that links the corner to every city planned for it (a minimum spanning tree grown
 * outward from the corner). Returns [{ alliance, legs: [[from, to], ...] }] in map units.
 */
export function advanceRoutes(plan) {
  const routes = [];
  for (const a of plan.alliances) {
    if (!a.corner) continue;
    const [cx, cy] = CORNER_POINT[a.corner];
    const targets = [];
    for (const city of CITIES) {
      if (cityOf(plan, city.id).planned !== a.id) continue;
      const pos = positionOf(plan, city.id);
      targets.push({ x: (pos.x / 100) * MAP_W, y: (pos.y / 100) * MAP_H });
    }
    if (!targets.length) continue;
    const tree = [{ x: (cx / 100) * MAP_W, y: (cy / 100) * MAP_H }];
    const legs = [];
    const left = targets.slice();
    while (left.length) {
      let best = null;
      for (let i = 0; i < left.length; i++) {
        for (const node of tree) {
          const d = (left[i].x - node.x) ** 2 + (left[i].y - node.y) ** 2;
          if (!best || d < best.d) best = { d, i, node };
        }
      }
      const next = left.splice(best.i, 1)[0];
      legs.push([best.node, next]);
      tree.push(next);
    }
    routes.push({ alliance: a, legs });
  }
  return routes;
}

/**
 * Lines between the hubs one alliance plans to hold: each alliance's hubs joined into a single
 * web, always reaching for the nearest hub not yet joined. Says nothing about game rules.
 * Returns [from, to, allianceId] with positions in map units.
 */
export function tradeRoutes(plan) {
  const groups = {};
  for (const hub of hubsOf(plan)) {
    if (!hub.holder || !allianceOf(plan, hub.holder)) continue;
    (groups[hub.holder] ||= []).push({ id: hub.id, x: (hub.x / 100) * MAP_W, y: (hub.y / 100) * MAP_H });
  }
  const legs = [];
  for (const [holder, list] of Object.entries(groups)) {
    const joined = [list[0]];
    const rest = list.slice(1);
    while (rest.length) {
      let best = null;
      for (const a of joined) {
        for (const b of rest) {
          const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
          if (!best || d < best.d) best = { d, a, b };
        }
      }
      legs.push([best.a, best.b, holder]);
      joined.push(best.b);
      rest.splice(rest.indexOf(best.b), 1);
    }
  }
  return legs;
}

export function formatPower(n) {
  const v = Number(n) || 0;
  if (!v) return "";
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`; // two places: the top alliances are a few hundredths apart
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  return v.toLocaleString("en-US");
}
