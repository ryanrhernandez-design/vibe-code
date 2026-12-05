// State 277 City Planner: the page. Draws the map, edits records, and keeps
// everything in step with whichever store (server, Claude, local) is in use.

import {
  STATE_NUMBER,
  MAP_W,
  MAP_H,
  STATUSES,
  CORNERS,
  LEVEL_LABELS,
  CITIES,
  CITY_BY_ID,
  HUB_BY_ID,
  HUB_LIMIT,
  cityOf,
  hubOf,
  hubsOf,
  freeHubId,
  positionOf,
  allianceOf,
  capAt,
  CAP_MAX,
  citiesOf,
  FULL_STAGE,
  stagesOf,
  stageOpen,
  stageUnlock,
  holderAt,
  citiesAt,
  planAt,
  stageTargets,
  overCapAt,
  checkOp,
  applyOp,
  emptyCity,
  planStats,
  draftFromCorners,
  advanceRoutes,
  tradeRoutes,
  exportPlan,
  formatPower,
} from "./core.js";
import { territories, ringsPath } from "./voronoi.js";
import { createStore } from "./stores.js";
import { renderPlanImage } from "./export-image.js";
import { initGuide } from "./guide.js";

const SVG = "http://www.w3.org/2000/svg";
const $ = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "style") for (const [p, val] of Object.entries(v)) node.style.setProperty(p, val);
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k === "value") node.value = v;
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c);
  return node;
}

function s(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v);
  for (const c of children) if (c) node.append(c);
  return node;
}

const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : "#888888");
const CORNER_GLYPH = { tl: "\u25E4", tr: "\u25E5", bl: "\u25E3", br: "\u25E2" };

// ---------------------------------------------------------------- ui state

const ui = {
  selected: "",
  filters: { alliance: "", level: "", status: "" },
  colorBy: "planned",
  labels: true,
  hubs: true,
  routes: true,
  paint: "",
  stage: FULL_STAGE, // the unlock stage on screen; the last one is the full plan
  target: -1, // which of the stage's targets the stepper is on, or -1
  playing: false,
  moveMode: false,
  savingCity: false,
  view: { x: 0, y: 0, w: MAP_W, h: MAP_H },
  booted: false,
  // An open form: `Base` is the record as last drawn, `Touched` the fields this person has
  // edited since, `Dirty` whether there are any, `Merged` whether others changed the record meanwhile.
  cityDirty: false,
  cityBase: "",
  cityStage: 0, // the unlock stage the open record was last drawn for
  cityTouched: {},
  cityMerged: false,
  hubDirty: false,
  hubBase: "",
  hubTouched: {},
  tempPos: null, // { id, x, y } while an admin drags a marker
  sending: 0, // changes on their way to the server
  claim: null, // who the bar under the map is about; null means the alliance this person signed in with
  claimKey: "", // whose bar that is
  savingPicks: false,
};

let store;
const svg = $("map");
const stage = $("map-stage");
const layer = {};
const cellEls = {};
const markerEls = {};
const whoEls = {}; // under each city's label: the tag of the alliance whose colour the territory has
const whoAbove = new Set(); // cities on the bottom edge of the map, whose tag goes over the label instead
const labelParts = {}; // city id -> the pieces of its label
let labelsCompact = null;
const hubEls = {};
let cellRings = {}; // city id -> the rings of its territory
let geometryKey = "";
let routesKey = "";
let tradeKey = "";
let optionsKey = "";

const plan = () => store.plan;
// Cities picked while choosing and not saved yet: city id -> who should hold it ("" for nobody).
const picks = new Map();
// The plan with those picks in it, which is what Save would leave. Worked out once a draw.
let draftPlan = null;
const drafted = () => draftPlan || plan();
// The plan as the map shows it: picks included, at the unlock stage on screen. Worked out once a draw.
let view = null;
const shown = () => view || drafted();
const staged = () => ui.stage < FULL_STAGE;
/** Who holds a city in `p` at the stage on screen. */
const holderIn = (p, id) => (staged() ? holderAt(p, id, ui.stage) : cityOf(p, id).planned || "");
/** How many cities an alliance holds at the stage on screen, picks included. */
const heldNow = (allianceId) => (staged() ? citiesAt(drafted(), allianceId, ui.stage) : citiesOf(drafted(), allianceId));
const canEdit = () => store.canEdit;
const isAdmin = () => store.isAdmin;

// ------------------------------------------------------------- map: build

function buildMap() {
  svg.setAttribute("viewBox", `0 0 ${MAP_W} ${MAP_H}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  const grid = s("g", { class: "grid" });
  for (let x = 50; x < MAP_W; x += 50) grid.append(s("line", { x1: x, y1: 0, x2: x, y2: MAP_H }));
  for (let y = 50; y < MAP_H; y += 50) grid.append(s("line", { x1: 0, y1: y, x2: MAP_W, y2: y }));
  // Hatching for the territories whose level has not opened yet at the stage on screen.
  const hatch = s("pattern", { id: "sealed-hatch", width: 9, height: 9, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
  hatch.append(s("rect", { width: 9, height: 9, fill: "#14181c" }), s("line", { x1: 0, y1: 0, x2: 0, y2: 9, stroke: "#39424b", "stroke-width": 3 }));
  const defs = s("defs");
  defs.append(hatch);
  layer.cells = s("g", { id: "cells" });
  layer.routes = s("g", { id: "routes" });
  layer.trades = s("g", { id: "trades" });
  layer.selection = s("path", { class: "selection", d: "" });
  layer.pings = s("g", { id: "pings" });
  layer.hubs = s("g", { id: "hubs" });
  layer.markers = s("g", { id: "markers" });
  layer.watch = s("g", { id: "watchers" });
  layer.scan = s("rect", { class: "scan", x: 0, y: 0, width: 5, height: MAP_H });
  // Hubs sit above the city labels: a label over a hub would leave no way to tap the hub, while a
  // city under a hub can still be opened by its territory.
  svg.append(defs, grid, layer.cells, layer.routes, layer.trades, layer.selection, layer.pings, layer.markers, layer.hubs, layer.watch, layer.scan);

  for (const city of CITIES) {
    const cell = s("path", { class: `cell${city.level === 7 ? " capital-cell" : ""}`, "data-id": city.id, "data-kind": "city" });
    cellEls[city.id] = cell;
    layer.cells.append(cell);

    const marker = s("g", { class: `marker${city.level === 7 ? " capital" : ""}`, "data-id": city.id, "data-kind": "city", tabindex: "0", role: "button" });
    if (city.level === 7) {
      const hex = [];
      for (let i = 0; i < 6; i++) hex.push(`${(Math.cos((Math.PI / 3) * i) * 17).toFixed(1)},${(Math.sin((Math.PI / 3) * i) * 17).toFixed(1)}`);
      marker.append(s("circle", { class: "ring", r: 23 }), s("polygon", { class: "pill", points: hex.join(" ") }));
      const label = s("text", { y: 0.5 });
      label.textContent = "CAP";
      marker.append(label, s("circle", { class: "lock", cx: 13, cy: -13, r: 3.4 }));
      whoEls[city.id] = s("text", { class: "who", y: 31.5 });
    } else {
      // The level leads, because it is what people plan by; the id (A7, B4) follows where there is room.
      const pill = s("rect", { class: "pill", y: -8, height: 16, rx: 2 });
      const level = s("text", { class: "lv", y: 0.5 });
      level.textContent = `L${city.level}`;
      const name = s("text", { class: "id", y: 0.8 });
      name.textContent = city.id;
      const lock = s("circle", { class: "lock", cy: -8, r: 3.2 });
      marker.append(pill, s("circle", { class: "dot", r: 4.2 }), level, name, lock);
      labelParts[city.id] = { pill, level, name, lock };
      whoEls[city.id] = s("text", { class: "who", y: 15 });
    }
    // Whose colour this is, in words. Small and still, and it never takes a tap.
    marker.append(whoEls[city.id]);
    markerEls[city.id] = marker;
    layer.markers.append(marker);
  }

}

/**
 * One marker for each hub on the map. Hubs are added and removed while the page is open, so
 * the markers follow the plan. Returns the hubs.
 */
function syncHubs() {
  const hubs = hubsOf(plan());
  const live = new Set();
  for (const hub of hubs) {
    live.add(hub.id);
    const old = hubEls[hub.id];
    if (old && old.dataset.level === String(hub.level)) continue;
    const r = hubRadius(hub.level);
    const g = s("g", { class: `hub lv${hub.level}`, "data-id": hub.id, "data-kind": "hub", "data-level": hub.level, tabindex: "0", role: "button" });
    g.append(
      s("circle", { class: "halo", r: r + 2 }),
      s("polygon", { class: "diamond", points: `0,${-r} ${r},0 0,${r} ${-r},0` }),
    );
    const label = s("text", { y: 0.5 });
    label.textContent = hub.level ? String(hub.level) : "?";
    g.append(label);
    if (old) old.replaceWith(g);
    else layer.hubs.append(g);
    hubEls[hub.id] = g;
  }
  for (const id of Object.keys(hubEls)) {
    if (live.has(id)) continue;
    hubEls[id].remove();
    delete hubEls[id];
  }
  return hubs;
}

const hubRadius = (level) => 6 + Math.max(level, 1) * 2.4; // a hub of unknown level is drawn as the smallest

const toUnits = (pos) => ({ x: (pos.x / 100) * MAP_W, y: (pos.y / 100) * MAP_H });

function cityPoint(id) {
  if (ui.tempPos?.id === id) return toUnits(ui.tempPos);
  return toUnits(positionOf(plan(), id));
}

/** Where a hub is drawn, or null if it is not on the map. */
function hubPoint(id) {
  if (ui.tempPos?.id === id) return toUnits(ui.tempPos);
  const hub = hubOf(plan(), id);
  return hub ? toUnits(hub) : null;
}

function updateGeometry(force = false) {
  const key = JSON.stringify([plan().layout, ui.tempPos && CITY_BY_ID[ui.tempPos.id] ? ui.tempPos : null]);
  if (!force && key === geometryKey) return;
  geometryKey = key;
  const points = CITIES.map((c) => cityPoint(c.id));
  const cells = territories(points, CITIES.findIndex((c) => c.level === 7), MAP_W, MAP_H);
  cellRings = {};
  CITIES.forEach((city, i) => {
    cellRings[city.id] = cells[i];
    cellEls[city.id].setAttribute("d", ringsPath(cells[i]));
    cellEls[city.id].style.setProperty("--d", `${((points[i].x / MAP_W) * 0.95).toFixed(2)}s`);
    markerEls[city.id].style.setProperty("--d", `${((points[i].x / MAP_W) * 0.95).toFixed(2)}s`);
  });
  placeMarkers();
}

function pxPerUnit() {
  const width = stage.clientWidth || 800;
  return width / ui.view.w;
}

function markerScale() {
  const width = stage.clientWidth || 800;
  const base = Math.min(1.3, Math.max(0.82, width / 520));
  const zoom = MAP_W / ui.view.w;
  return (base * zoom ** 0.32) / pxPerUnit();
}

const LEVEL_W = 12.4; // "L3" in the label's type
const labelWidth = (id, compact) => 9 + LEVEL_W + (compact ? 0 : 3.5 + id.length * 4.75);

/**
 * With the whole map on a phone there is only room for the level; anywhere else the label
 * reads "L3 C5", level first.
 */
function layoutLabels(compact) {
  if (labelsCompact === compact) return;
  labelsCompact = compact;
  svg.classList.toggle("compact-labels", compact);
  for (const [id, part] of Object.entries(labelParts)) {
    const w = labelWidth(id, compact);
    part.pill.setAttribute("x", (-w / 2).toFixed(2));
    part.pill.setAttribute("width", w.toFixed(2));
    part.level.setAttribute("x", compact ? "0" : (-w / 2 + 4.5 + LEVEL_W / 2).toFixed(2));
    part.name.setAttribute("x", (-w / 2 + 4.5 + LEVEL_W + 3.5 + (id.length * 4.75) / 2).toFixed(2));
    part.lock.setAttribute("cx", (w / 2).toFixed(2));
  }
}

function placeMarkers() {
  if (!store) return;
  layoutLabels(pxPerUnit() < 0.62);
  const k = markerScale().toFixed(4);
  for (const city of CITIES) {
    const p = cityPoint(city.id);
    markerEls[city.id].setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${k})`);
    if (city.level === 7) continue;
    // A tag under a label on the bottom edge would be cut off by the edge of the map.
    const above = p.y + 20 * Number(k) > MAP_H;
    if (above === whoAbove.has(city.id)) continue;
    if (above) whoAbove.add(city.id);
    else whoAbove.delete(city.id);
    whoEls[city.id].setAttribute("y", above ? "-14" : "15");
  }
  placeHubs();
  renderWatchers();
}

function placeHubs() {
  const k = markerScale().toFixed(4);
  for (const hub of syncHubs()) {
    const p = hubPoint(hub.id);
    hubEls[hub.id].setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${k})`);
    hubEls[hub.id].style.setProperty("--d", `${((p.x / MAP_W) * 0.95).toFixed(2)}s`);
  }
}

// ------------------------------------------------------------ map: render

function matchesFilters(cityId) {
  const c = cityOf(shown(), cityId);
  const f = ui.filters;
  const whose = ui.colorBy === "owner" ? c.owner : c.planned;
  if (f.alliance === "__none" ? whose : f.alliance && whose !== f.alliance) return false;
  if (f.level && String(CITY_BY_ID[cityId].level) !== f.level) return false;
  if (f.status && c.status !== f.status) return false;
  return true;
}

const STATUS_OPACITY = {
  Unassigned: 0.45,
  Proposed: 0.42,
  Reserved: 0.6,
  "Planned Transfer": 0.6,
  Contested: 0.6,
  Confirmed: 0.9,
  Protected: 0.9,
  "Do Not Attack": 0.9,
};

function renderMap() {
  updateGeometry();
  const p = shown();
  for (const city of CITIES) {
    const c = cityOf(p, city.id);
    const a = allianceOf(p, ui.colorBy === "owner" ? c.owner : c.planned);
    const cell = cellEls[city.id];
    const marker = markerEls[city.id];
    const visible = matchesFilters(city.id);
    cell.style.fill = a ? safeColor(a.color) : "";
    if (whoEls[city.id].textContent !== (a ? a.tag : "")) whoEls[city.id].textContent = a ? a.tag : "";
    cell.style.fillOpacity = a ? String(ui.colorBy === "owner" ? 0.85 : STATUS_OPACITY[c.status] ?? 0.6) : "";
    cell.classList.toggle("dim", !visible);
    // An earlier unlock stage: levels not open yet are hatched out, and a city someone holds
    // only for now, not in the full plan, has a dashed label.
    cell.classList.toggle("sealed", !!c.sealed);
    marker.classList.toggle("sealed", !!c.sealed);
    marker.classList.toggle("interim", !!c.interim && !!c.planned);
    // Picked while choosing and not saved yet.
    const picked = picks.has(city.id);
    cell.classList.toggle("picked", picked);
    marker.classList.toggle("picked", picked);
    marker.classList.toggle("dim", !visible);
    marker.classList.toggle("selected", ui.selected === city.id);
    marker.classList.toggle("locked", !!c.locked);
    marker.classList.toggle("contested", c.status === "Contested");
    marker.classList.toggle("high", c.priority === "high");
    marker.classList.toggle("critical", c.priority === "critical");
    const planned = allianceOf(p, c.planned);
    const says = c.sealed
      ? `still locked at ${stageUnlock(ui.stage)}`
      : staged()
        ? planned ? `held by ${planned.tag} at ${stageUnlock(ui.stage)}` : `nobody holds it at ${stageUnlock(ui.stage)}`
        : planned ? `planned for ${planned.tag}, ${c.status}` : "no plan yet";
    marker.setAttribute("aria-label", `${city.id}, ${LEVEL_LABELS[city.level]}, ${says}${picked ? ", picked, not saved yet" : ""}`);
  }
  svg.classList.toggle("staged", staged());
  for (const record of syncHubs()) {
    const a = allianceOf(p, record.holder);
    const g = hubEls[record.id];
    const diamond = g.querySelector(".diamond");
    diamond.style.fill = a ? safeColor(a.color) : "";
    g.classList.toggle("held", !!a);
    g.classList.toggle("unplaced", !record.placed);
    g.classList.toggle("selected", ui.selected === record.id);
    g.setAttribute(
      "aria-label",
      `Trade hub ${record.id}, ${record.level ? `level ${record.level}` : "level not known"}, ${a ? `planned for ${a.tag}` : "no holder planned"}${record.placed ? "" : ", position approximate"}`,
    );
  }
  placeHubs();
  svg.classList.toggle("no-labels", !ui.labels);
  svg.classList.toggle("no-hubs", !ui.hubs);
  svg.classList.toggle("no-routes", !ui.routes);
  svg.classList.toggle("moving", ui.moveMode);
  layer.selection.setAttribute("d", CITY_BY_ID[ui.selected] ? ringsPath(cellRings[ui.selected]) : "");
  renderRoutes();
  renderTrades();
  renderWatchers();
}

function renderRoutes() {
  const p = shown();
  const key = JSON.stringify([
    p.alliances.map((a) => [a.id, a.corner, a.color]),
    CITIES.map((c) => p.cities[c.id]?.planned || ""),
    p.layout,
    ui.filters.alliance,
  ]);
  if (key === routesKey) return;
  routesKey = key;
  layer.routes.replaceChildren();
  for (const route of advanceRoutes(p)) {
    if (ui.filters.alliance && ui.filters.alliance !== route.alliance.id) continue;
    const d = route.legs.map(([a, b]) => `M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`).join("");
    const g = s("g", { class: "route" });
    g.style.setProperty("--c", safeColor(route.alliance.color));
    g.append(s("path", { class: "bed", d }), s("path", { class: "flow", d }));
    layer.routes.append(g);
  }
}

function renderTrades() {
  const p = plan();
  const key = JSON.stringify([
    hubsOf(p).map((hub) => [hub.id, hub.holder, hubPoint(hub.id)]),
    p.alliances.map((a) => [a.id, a.color]),
    ui.filters.alliance,
  ]);
  if (key === tradeKey) return;
  tradeKey = key;
  layer.trades.replaceChildren();
  tradeRoutes(p).forEach(([a, b, holder], i) => {
    if (ui.filters.alliance && ui.filters.alliance !== holder) return;
    const from = ui.tempPos?.id === a.id ? hubPoint(a.id) : a;
    const to = ui.tempPos?.id === b.id ? hubPoint(b.id) : b;
    const d = `M${from.x.toFixed(1)},${from.y.toFixed(1)}L${to.x.toFixed(1)},${to.y.toFixed(1)}`;
    const g = s("g", { class: "trade", "data-holder": holder });
    g.style.setProperty("--c", safeColor(allianceOf(p, holder)?.color || ""));
    g.append(s("path", { class: "line", d }));
    if (!reducedMotion) {
      const cargo = s("circle", { class: "cargo", r: 3 });
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const motion = s("animateMotion", { dur: `${Math.max(3, length / 55).toFixed(1)}s`, begin: `${(i * 0.7).toFixed(1)}s`, repeatCount: "indefinite", path: d });
      cargo.append(motion);
      g.append(cargo);
    }
    layer.trades.append(g);
  });
}

/** Who else online has each city or hub open: id -> the people, in the order the server lists them. */
function watchers() {
  const me = store.session;
  const myTeam = allianceOf(plan(), me.alliance)?.tag || me.team || "";
  const open = new Map();
  for (const person of store.presence?.people || []) {
    if (!person.focus || (person.name === me.name && person.alliance === myTeam)) continue;
    if (!open.has(person.focus)) open.set(person.focus, []);
    open.get(person.focus).push(person);
  }
  return open;
}

const personLabel = (x) => `${x.name}${x.alliance ? ` [${x.alliance}]` : ""}`;
const shortName = (name) => (name.length > 8 ? `${name.slice(0, 7)}\u2026` : name);

/**
 * Marks each territory another person online has open: a small eye in their alliance's colour,
 * with their name where the labels have room for it and the eye alone on a phone showing the
 * whole map. The marks sit above everything else on the map, so a hub next door never hides one.
 */
function renderWatchers() {
  if (!store || !layer.watch) return;
  const open = watchers();
  const k = markerScale().toFixed(4);
  const marks = [];
  for (const [id, el] of [...Object.entries(markerEls), ...Object.entries(hubEls)]) {
    const list = open.get(id);
    el.classList.toggle("watched", !!list);
    if (!list) continue;
    const city = CITY_BY_ID[id];
    const point = city ? cityPoint(id) : hubPoint(id);
    if (!point || (!city && !ui.hubs)) continue;
    // Over the left end of the label, clear of the finalized dot on its right.
    let at = [-15, -21];
    if (!city) at = [-hubRadius(hubOf(plan(), id).level) * 0.5, -hubRadius(hubOf(plan(), id).level) - 4.5];
    else if (city.level !== 7) at = [-labelWidth(id, labelsCompact) / 2 + 6.5, whoAbove.has(id) ? 14.5 : -14.5]; // clear of the alliance's tag
    const g = s("g", {
      class: "watch",
      "data-id": id,
      transform: `translate(${point.x.toFixed(1)} ${point.y.toFixed(1)}) scale(${k}) translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})`,
    });
    g.style.setProperty("--w", list[0].color ? safeColor(list[0].color) : "#7d8791");
    const title = s("title");
    title.textContent = `${list.map(personLabel).join(", ")} ${list.length === 1 ? "has" : "have"} this open`;
    const text = s("text", { class: "n", x: 11, y: 0.6 });
    const more = list.length > 1 ? `+${list.length - 1}` : "";
    text.textContent = labelsCompact ? (more ? String(list.length) : "") : `${shortName(list[0].name)}${more ? ` ${more}` : ""}`;
    g.append(title, s("path", { class: "eye", d: "M-8.5 0Q0 -7.4 8.5 0Q0 7.4 -8.5 0Z" }), s("circle", { class: "iris", r: 3.3 }), s("circle", { class: "pupil", r: 1.3 }), text);
    marks.push(g);
  }
  layer.watch.replaceChildren(...marks);
  renderAlso();
}

/** The line in an open record that says who else has it open. Always there, so it never moves the form. */
function renderAlso() {
  if (!store) return;
  const list = (ui.selected && watchers().get(ui.selected)) || [];
  const text = list.length ? `Also open: ${list.map(personLabel).join(", ")}` : "";
  for (const id of ["city-also", "hub-also"]) {
    $(id).textContent = text;
    $(id).title = text;
  }
}

/** Brings a city or hub into view and marks it for a moment, without opening its record. */
function showOnMap(id) {
  const point = CITY_BY_ID[id] ? cityPoint(id) : HUB_BY_ID[id] ? hubPoint(id) : null;
  const el = markerEls[id] || hubEls[id];
  if (!point || !el) return;
  const v = ui.view;
  const inside = point.x > v.x + v.w * 0.12 && point.x < v.x + v.w * 0.88 && point.y > v.y + v.h * 0.12 && point.y < v.y + v.h * 0.88;
  if (!inside) setView({ x: point.x - v.w / 2, y: point.y - v.h / 2, w: v.w });
  $("map-frame").scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" });
  ping(id);
  const clear = () => document.querySelectorAll("#map .found").forEach((node) => node.classList.remove("found"));
  clear(); // one at a time: stepping through targets moves the outline along
  el.classList.add("found");
  clearTimeout(showOnMap.timer);
  showOnMap.timer = setTimeout(clear, 4000);
}

function ping(id, color) {
  if (reducedMotion) return;
  const point = CITY_BY_ID[id] ? cityPoint(id) : HUB_BY_ID[id] ? hubPoint(id) : null;
  if (!point) return;
  const ring = s("circle", { class: "ping", cx: point.x, cy: point.y, r: 70 });
  if (color) ring.style.setProperty("--c", safeColor(color));
  layer.pings.append(ring);
  setTimeout(() => ring.remove(), 1500);
  const cell = cellEls[id];
  if (cell) {
    cell.classList.remove("flash");
    void cell.getBoundingClientRect();
    cell.classList.add("flash");
    setTimeout(() => cell.classList.remove("flash"), 1200);
  }
}

// ------------------------------------------------------------ unlock stages
//
// The game opens cities level by level. The bar under the map steps through those stages: at
// each one the map shows who holds what then, with the levels not open yet hatched out. The
// last stage is the full plan. Which stage is on screen is this person's own choice and is
// never sent anywhere.

/** Keeps the stage on screen to one that is in use, and works out the plan as that stage shows it. */
function syncStage() {
  const list = stagesOf(plan());
  if (!list.includes(ui.stage)) {
    ui.stage = list.find((n) => n > ui.stage) || FULL_STAGE; // an admin switched the stage off
    ui.target = -1;
    if (picks.size) {
      picks.clear();
      toast("That unlock stage was switched off. The cities you picked were not saved.", true);
    }
  }
  syncPicks();
  draftPlan = picks.size ? withPicks(plan()) : null;
  view = staged() ? planAt(drafted(), ui.stage) : null;
}

/** The change that gives a city to `holder` ("" for nobody) at the stage on screen. */
function holdOp(id, holder) {
  if (staged()) return { t: "stage", s: ui.stage, id, holder };
  return { t: "city", id, patch: holder ? { planned: holder, status: "Proposed" } : { planned: "", status: "Unassigned" } };
}

/** `p` with every pick in it, apart from the one for `skip`. */
function withPicks(p, skip = "") {
  const copy = { ...p, cities: { ...p.cities } };
  for (const [id, holder] of picks) if (id !== skip) applyOp(copy, holdOp(id, holder));
  return copy;
}

/** Keeps choosing, and what was picked, in step with who is signed in and with the plan. */
function syncPicks() {
  const p = plan();
  const me = canEdit() ? `${store.session.name}\n${store.session.alliance}` : "";
  if (me !== ui.claimKey) {
    // Someone else is at the controls: the bar starts from their own alliance, switched off.
    ui.claimKey = me;
    ui.claim = null;
    ui.paint = "";
  }
  const known = (value) => !value || value === "__clear" || !!allianceOf(p, value);
  if (!known(ui.claim)) ui.claim = null;
  if (!canEdit() || (p.meta.locked && !isAdmin()) || !known(ui.paint)) ui.paint = "";
  if (!ui.paint) return void picks.clear();
  for (const [id, want] of picks) {
    const gone =
      want === holderIn(p, id) || // someone saved that very change meanwhile
      (want && !allianceOf(p, want)) || // the alliance left the roster
      (cityOf(p, id).locked && !isAdmin()) || // finalized meanwhile
      (staged() && CITY_BY_ID[id].level > ui.stage);
    if (gone) picks.delete(id);
  }
}

const tagOf = (id) => allianceOf(plan(), id)?.tag || "nobody";

function targetText(target) {
  const where = `${target.id} · ${target.level === 7 ? "Capital" : `L${target.level}`}`;
  if (!target.to) return `${tagOf(target.from)} leaves ${where}`;
  return `${tagOf(target.to)} takes ${where}${target.from ? ` from ${tagOf(target.from)}` : ""}`;
}

let stagesKey = "";

function renderStages() {
  const p = plan();
  const list = stagesOf(p);
  const targets = stageTargets(p, ui.stage);
  if (ui.target >= targets.length) ui.target = -1;
  const over = list.map((n) => overCapAt(p, n).length > 0);
  const key = JSON.stringify([list, over, p.meta.unlock || {}, ui.stage]);
  if (key !== stagesKey) {
    stagesKey = key;
    // The full plan comes first, in its own colour: it is the one everybody reads. Then the stages in order.
    const order = [...list.filter((n) => n === FULL_STAGE), ...list.filter((n) => n !== FULL_STAGE)];
    $("stage-chips").replaceChildren(
      ...order.map((n) => {
        const when = p.meta.unlock?.[n]?.when || "";
        const full = n === FULL_STAGE;
        const tooMany = over[list.indexOf(n)];
        return h("button", {
          type: "button",
          class: `stage-chip${full ? " full" : ""}${tooMany ? " over" : ""}`,
          "data-stage": String(n),
          "aria-pressed": String(n === ui.stage),
          title: `${full ? "The full plan: everything open" : `${stageOpen(n)} open`}${when ? `: ${when}` : ""}${tooMany ? ". An alliance is over its city cap here." : ""}`,
          text: full ? "All" : `L${n}`,
        });
      }),
    );
  }
  const play = $("stage-play");
  play.setAttribute("aria-pressed", String(ui.playing));
  play.setAttribute("aria-label", ui.playing ? "Stop" : "Play through the unlock stages");
  play.disabled = list.length < 2;

  const when = p.meta.unlock?.[ui.stage]?.when || "";
  const caption = $("stage-caption");
  const count = targets.length === 1 ? "1 target" : `${targets.length} targets`;
  // One line, whatever it says: the map above must not move when the stage or the plan changes.
  caption.textContent =
    ui.target >= 0 ? `${ui.target + 1} of ${targets.length} · ${targetText(targets[ui.target])}` : `${stageOpen(ui.stage)} open${when ? ` · ${when}` : ""} · ${count}`;
  caption.title = "Show every target at this stage";
  $("target-prev").disabled = !targets.length;
  $("target-next").disabled = !targets.length;
  if ($("targets-dialog").open) renderTargets();
}

/** Moves the map to another unlock stage. Every territory that changes hands changes together. */
function setStage(next) {
  if (next === ui.stage || !stagesOf(plan()).includes(next)) return;
  const p = plan();
  const was = ui.stage;
  const changed = CITIES.filter((c) => holderAt(p, c.id, was) !== holderAt(p, c.id, next) || c.level > was !== c.level > next).map((c) => c.id);
  ui.stage = next;
  ui.target = -1;
  render();
  if (reducedMotion) return;
  svg.classList.add("staging"); // a slower change of colour than a single edit gets
  clearTimeout(setStage.timer);
  setStage.timer = setTimeout(() => svg.classList.remove("staging"), 1300);
  for (const id of changed) {
    const cell = cellEls[id];
    cell.classList.remove("flash");
    void cell.getBoundingClientRect();
    cell.classList.add("flash");
    setTimeout(() => cell.classList.remove("flash"), 1200);
  }
}

const PLAY_STEP = 2400; // long enough to read each stage
const UNSAVED = "Save or cancel the cities you picked first.";

function stopPlaying() {
  if (!ui.playing) return;
  ui.playing = false;
  clearTimeout(stopPlaying.timer);
  renderStages();
}

/** Plays the stages one after another, from the first if the map is on the last, and stops on the full plan. */
function startPlaying() {
  const list = stagesOf(plan());
  if (list.length < 2) return;
  if (picks.size) return void toast(UNSAVED, true);
  // Taps choose cities for the stage on screen: not while the stage is changing by itself.
  if (ui.paint) ui.claim = ui.paint;
  ui.paint = "";
  ui.playing = true;
  if (ui.stage === list[list.length - 1]) setStage(list[0]);
  renderStages();
  const step = () => {
    const now = stagesOf(plan());
    const at = now.indexOf(ui.stage);
    if (!ui.playing || at < 0 || at >= now.length - 1) return stopPlaying();
    setStage(now[at + 1]);
    if (ui.stage === now[now.length - 1]) return stopPlaying();
    stopPlaying.timer = setTimeout(step, PLAY_STEP);
  };
  stopPlaying.timer = setTimeout(step, PLAY_STEP);
}

/** Steps to the next or previous target of the stage on screen and shows it on the map. */
function stepTarget(by) {
  const targets = stageTargets(plan(), ui.stage);
  if (!targets.length) return;
  ui.target = ui.target < 0 ? (by > 0 ? 0 : targets.length - 1) : (ui.target + by + targets.length) % targets.length;
  renderStages();
  showOnMap(targets[ui.target].id);
}

function renderTargets() {
  const p = plan();
  const targets = stageTargets(p, ui.stage);
  const when = p.meta.unlock?.[ui.stage]?.when || "";
  $("targets-title").textContent = `Targets: ${stageOpen(ui.stage).toLowerCase()} open`;
  $("targets-lead").textContent = targets.length
    ? `${when ? `${when}. ` : ""}What changes hands when this stage starts. Tap one to see it on the map.`
    : `${when ? `${when}. ` : ""}Nothing changes hands when this stage starts.`;
  // The rows are rebuilt only when the list itself changes: a change elsewhere in the plan must
  // not swap them out under a finger.
  const key = JSON.stringify([ui.stage, targets, p.alliances.map((a) => [a.id, a.tag, a.color])]);
  const fresh = key !== renderTargets.key;
  renderTargets.key = key;
  const over = overCapAt(p, ui.stage);
  $("targets-over").hidden = !over.length;
  $("targets-over").textContent = over.length ? `Over the city cap at this stage: ${over.map((x) => `${tagOf(x.id)} ${x.have} of ${x.cap}`).join(", ")}. Take cities off here, or raise the cap.` : "";
  if (!fresh) return;
  $("targets-list").replaceChildren(
    ...targets.map((target, i) => {
      const a = allianceOf(p, target.to || target.from);
      return h(
        "li",
        {},
        h(
          "button",
          { type: "button", class: `target${target.to ? "" : " leaves"}`, "data-target": String(i), "data-id": target.id },
          h("span", { class: "swatch", style: { "--c": safeColor(a?.color) } }),
          h("span", { text: targetText(target) }),
        ),
      );
    }),
  );
}

function bindStages() {
  $("stage-chips").addEventListener("click", (e) => {
    const chip = e.target.closest("button[data-stage]");
    if (!chip) return;
    // Picks belong to the stage they were made at.
    if (picks.size && Number(chip.dataset.stage) !== ui.stage) return void toast(UNSAVED, true);
    stopPlaying();
    setStage(Number(chip.dataset.stage));
  });
  $("stage-play").addEventListener("click", () => (ui.playing ? stopPlaying() : startPlaying()));
  $("target-prev").addEventListener("click", () => stepTarget(-1));
  $("target-next").addEventListener("click", () => stepTarget(1));
  $("stage-caption").addEventListener("click", () => {
    renderTargets();
    openDialog($("targets-dialog"));
  });
  $("targets-list").addEventListener("click", (e) => {
    const row = e.target.closest("button[data-target]");
    if (!row) return;
    ui.target = Number(row.dataset.target);
    closeDialog($("targets-dialog"));
    renderStages();
    showOnMap(row.dataset.id);
  });
}

// ------------------------------------------------------- map: zoom and pan

function setView(next) {
  const w = Math.min(MAP_W, Math.max(MAP_W / 8, next.w));
  const hgt = (w * MAP_H) / MAP_W;
  const x = Math.min(MAP_W - w, Math.max(0, next.x));
  const y = Math.min(MAP_H - hgt, Math.max(0, next.y));
  ui.view = { x, y, w, h: hgt };
  svg.setAttribute("viewBox", `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${hgt.toFixed(2)}`);
  svg.classList.toggle("zoomed", w < MAP_W - 0.5);
  placeMarkers();
}

function clientToMap(clientX, clientY, view = ui.view) {
  const box = stage.getBoundingClientRect();
  return {
    x: view.x + ((clientX - box.left) / box.width) * view.w,
    y: view.y + ((clientY - box.top) / box.height) * view.h,
  };
}

function zoomAt(factor, clientX, clientY) {
  const box = stage.getBoundingClientRect();
  const cx = clientX ?? box.left + box.width / 2;
  const cy = clientY ?? box.top + box.height / 2;
  const anchor = clientToMap(cx, cy);
  const w = Math.min(MAP_W, Math.max(MAP_W / 8, ui.view.w / factor));
  const hgt = (w * MAP_H) / MAP_W;
  setView({
    w,
    x: anchor.x - ((cx - box.left) / box.width) * w,
    y: anchor.y - ((cy - box.top) / box.height) * hgt,
  });
}

function bindMapGestures() {
  const pointers = new Map();
  let gesture = null;

  const startSingle = (e, target) => {
    const item = target?.closest?.("[data-id]");
    gesture = {
      type: "tap",
      id: item?.dataset.id || "",
      kind: item?.dataset.kind || "",
      onMarker: !!item && !item.classList.contains("cell"),
      startX: e.clientX,
      startY: e.clientY,
      startView: { ...ui.view },
      moved: false,
      pointerType: e.pointerType,
    };
    if (ui.moveMode && isAdmin() && gesture.onMarker) gesture.type = "drag";
  };

  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // A first finger (or the mouse) going down means no other is still down: forget any pointer
    // whose release never reached us, or every later tap would be read as half of a pinch.
    if (e.isPrimary) pointers.clear();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable: fine */
    }
    if (pointers.size === 1) startSingle(e, e.target);
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gesture = {
        type: "pinch",
        startDist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        startView: { ...ui.view },
        anchor: clientToMap((a.x + b.x) / 2, (a.y + b.y) / 2),
      };
    }
  });

  svg.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.type === "pinch" && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const ratio = Math.hypot(a.x - b.x, a.y - b.y) / gesture.startDist;
      const w = Math.min(MAP_W, Math.max(MAP_W / 8, gesture.startView.w / ratio));
      const hgt = (w * MAP_H) / MAP_W;
      const box = stage.getBoundingClientRect();
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      setView({ w, x: gesture.anchor.x - ((mx - box.left) / box.width) * w, y: gesture.anchor.y - ((my - box.top) / box.height) * hgt });
      return;
    }
    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(dx, dy) > 6) gesture.moved = true;
    if (!gesture.moved) return;
    if (gesture.type === "drag") {
      const pt = clientToMap(e.clientX, e.clientY);
      ui.tempPos = {
        id: gesture.id,
        x: Math.min(99, Math.max(1, (pt.x / MAP_W) * 100)),
        y: Math.min(99, Math.max(1, (pt.y / MAP_H) * 100)),
      };
      svg.classList.add("dragging");
      scheduleDragFrame();
    } else if (ui.view.w < MAP_W - 0.5) {
      gesture.type = "pan";
      svg.classList.add("dragging");
      const scale = gesture.startView.w / stage.getBoundingClientRect().width;
      setView({ w: gesture.startView.w, x: gesture.startView.x - dx * scale, y: gesture.startView.y - dy * scale });
    }
  });

  const finish = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try {
      svg.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const g = gesture;
    if (pointers.size > 0) {
      // One finger left after a pinch: carry on as a pan from here.
      const [id, pos] = [...pointers.entries()][0];
      gesture = { type: "pan", id: "", kind: "", startX: pos.x, startY: pos.y, startView: { ...ui.view }, moved: true, pointerId: id };
      return;
    }
    gesture = null;
    svg.classList.remove("dragging");
    if (!g || e.type === "pointercancel") {
      if (ui.tempPos) {
        ui.tempPos = null;
        updateGeometry(true);
        tradeKey = "";
        renderTrades();
      }
      return;
    }
    if (g.type === "drag" && g.moved && ui.tempPos) {
      const { id, x, y } = ui.tempPos;
      const op = CITY_BY_ID[id] ? { t: "move", id, x, y } : { t: "hubMove", id, x, y };
      send(op, null).finally(() => {
        ui.tempPos = null;
        geometryKey = "";
        tradeKey = "";
        render();
      });
      return;
    }
    if ((g.type === "tap" || g.type === "drag") && !g.moved && g.id) activate(g.id, g.kind);
  };
  svg.addEventListener("pointerup", finish);
  svg.addEventListener("pointercancel", finish);

  svg.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    },
    { passive: false },
  );

  svg.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const item = e.target.closest?.("[data-id]");
    if (!item) return;
    e.preventDefault();
    activate(item.dataset.id, item.dataset.kind);
  });

  $("zoom-in").addEventListener("click", () => zoomAt(1.6));
  $("zoom-out").addEventListener("click", () => zoomAt(1 / 1.6));
  $("zoom-reset").addEventListener("click", () => setView({ x: 0, y: 0, w: MAP_W }));
  new ResizeObserver(() => placeMarkers()).observe(stage);
}

let dragFrame = 0;
function scheduleDragFrame() {
  if (dragFrame) return;
  dragFrame = requestAnimationFrame(() => {
    dragFrame = 0;
    if (!ui.tempPos) return;
    if (CITY_BY_ID[ui.tempPos.id]) updateGeometry();
    else {
      placeMarkers();
      tradeKey = "";
      renderTrades();
    }
  });
}

// ---------------------------------------------------------------- actions

let toastTimer = 0;
function toast(message, bad = false) {
  const node = $("toast");
  // An open dialog sits above the page, so the message has to live inside it to be seen.
  const host = [...document.querySelectorAll("dialog[open]")].pop() || document.body;
  if (node.parentNode !== host) host.append(node);
  node.textContent = message;
  node.classList.toggle("bad", bad);
  node.dataset.n = String((Number(node.dataset.n) || 0) + 1); // lets the simulator tell two messages apart
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (node.hidden = true), bad ? 5200 : 2600);
}

async function send(op, okMessage) {
  ui.sending += 1;
  try {
    await store.send(op);
    if (okMessage) toast(okMessage);
    return true;
  } catch (err) {
    toast(err.message || "That change could not be saved.", true);
    return false;
  } finally {
    ui.sending -= 1;
  }
}

/** Sends several changes that belong together: all of them are saved, or none. */
async function sendAll(ops, okMessage) {
  if (ops.length === 1) return send(ops[0], okMessage);
  ui.sending += 1;
  try {
    await store.sendAll(ops);
    if (okMessage) toast(okMessage);
    return true;
  } catch (err) {
    toast(err.message || "That change could not be saved.", true);
    return false;
  } finally {
    ui.sending -= 1;
  }
}

function activate(id, kind) {
  if (kind === "city" && ui.paint && canEdit() && !ui.moveMode) return void pickCity(id);
  select(id);
}

const choosing = new Map(); // city id -> when it was last tapped while choosing

/**
 * Choosing cities: a tap picks the city for the chosen alliance, a second tap takes it off again.
 * Nothing is sent until Save. The map shows the picks at once, as the plan would be with them in it.
 */
function pickCity(id) {
  if (ui.savingPicks) return;
  // A double tap must not pick a city and take it straight off.
  const last = choosing.get(id);
  if (last && Date.now() - last < 600) return;
  choosing.set(id, Date.now());
  const p = plan();
  const now = holderIn(drafted(), id);
  const want = ui.paint === "__clear" || now === ui.paint ? "" : ui.paint;
  if (want === now) return;
  if (want === holderIn(p, id)) {
    picks.delete(id); // back to how it is saved
    return render();
  }
  // The rules Save will meet on the server, tried now on the plan with the other picks in it.
  const checked = checkOp(holdOp(id, want), withPicks(p, id), store.kind === "local" ? "admin" : store.session.role);
  if (checked.error) return toast(checked.error, true);
  picks.set(id, want);
  render();
}

/** Sends every pick together. The server takes all of them or none. */
async function savePicks() {
  if (!picks.size || ui.savingPicks) return;
  const p = plan();
  // Cities are taken off first, so that an alliance at its cap can swap one city for another.
  const off = [];
  const on = [];
  for (const [id, want] of picks) {
    const saved = holderIn(p, id);
    if (want === saved) continue;
    if (saved) off.push(holdOp(id, ""));
    if (want) on.push(holdOp(id, want));
  }
  const n = picks.size;
  const where = staged() ? ` from ${stageUnlock(ui.stage)}` : "";
  ui.savingPicks = true;
  ui.sending += 1;
  renderClaim();
  try {
    await store.sendAll([...off, ...on]);
    picks.clear();
    toast(`Saved ${n} ${n === 1 ? "city" : "cities"}${where}.`);
  } catch (err) {
    toast(err.message || "Those cities could not be saved.", true);
  } finally {
    ui.sending -= 1;
    ui.savingPicks = false;
    render();
  }
}

function select(id) {
  ui.selected = id;
  ui.cityDirty = false;
  ui.hubDirty = false;
  ui.cityBase = "";
  ui.hubBase = "";
  ui.cityTouched = {};
  ui.hubTouched = {};
  ui.cityMerged = false;
  const editor = $("editor");
  editor.classList.toggle("open", !!id);
  document.body.classList.toggle("sheet-open", !!id && window.matchMedia("(max-width: 1020px)").matches);
  store.focus?.(id);
  render();
  if (id && window.matchMedia("(max-width: 1020px)").matches) {
    $("map-frame").scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" });
  }
}

// ---------------------------------------------------------------- selects

function fillSelect(select, options, keep = true) {
  const before = select.value;
  select.replaceChildren(...options.map(([value, label]) => h("option", { value, text: label })));
  if (keep && options.some(([value]) => value === before)) select.value = before;
}

function renderOptions() {
  const p = plan();
  // Before sign-in the plan is closed: the server sends just the alliances to choose from.
  const signIn = (store.access.blocked && store.roster?.length ? store.roster : p.alliances).map((a) => [a.id, `${a.tag} · ${a.name}`]);
  const key = JSON.stringify([canEdit(), ...p.alliances.map((a) => [a.id, a.tag, a.name]), signIn]);
  if (key === optionsKey) return;
  optionsKey = key;
  const list = p.alliances.map((a) => [a.id, `${a.tag} · ${a.name}`]);
  fillSelect($("filter-alliance"), [["", "All alliances"], ["__none", "No alliance yet"], ...list]);
  for (const id of ["city-planned", "city-owner", "city-backup", "hub-holder"]) fillSelect($(id), [["", "None"], ...list]);
  // Who the cities are for. It starts on the alliance this person signed in with; picking someone here starts choosing for them.
  fillSelect($("paint"), canEdit() ? [["", "Pick an alliance"], ...list, ["__clear", "Nobody: tap cities to clear them"]] : [["", "Leaders only"]]);
  fillSelect($("login-alliance"), [["", "Choose your alliance"], ...signIn, [OTHER_ALLIANCE, "Other alliance"]]);
  syncLoginOther();
  if (ui.filters.alliance && $("filter-alliance").value !== ui.filters.alliance) ui.filters.alliance = $("filter-alliance").value;
}

// ------------------------------------------------------------------ panels

function whoStamp(record) {
  if (!record.at) return "";
  const name = record.by || (record.uid && store.nameOf ? store.nameOf(record.uid) : "");
  return `Last change ${formatTime(record.at)}${name ? ` by ${name}` : ""}`;
}

function formatTime(at) {
  const d = new Date(at);
  const now = new Date();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return time;
  return `${d.toLocaleDateString([], { day: "numeric", month: "short" })} ${time}`;
}

const CITY_INPUTS = {
  planned: "city-planned",
  owner: "city-owner",
  backup: "city-backup",
  status: "city-status",
  priority: "city-priority",
  date: "city-date",
  coords: "city-coords",
  notes: "city-notes",
  locked: "city-locked",
};
const HUB_INPUTS = { level: "hub-level-select", holder: "hub-holder", coords: "hub-coords", notes: "hub-notes" };

/** Which field of a form an input belongs to, or "" for anything else. */
const fieldOf = (inputs, node) => Object.keys(inputs).find((key) => inputs[key] === node?.id) || "";

/**
 * Draws a record into its form. A form nobody has edited takes every value. Once this person
 * has edited it, the fields they touched stay as they left them and all the others follow the
 * plan, so the form always shows what a Save would leave on the server. Returns true when the
 * record changed under an edited form.
 */
function fillForm(inputs, fields, touched, fresh) {
  if (fresh) for (const key of Object.keys(touched)) delete touched[key];
  for (const [key, id] of Object.entries(inputs)) {
    if (!(key in fields) || touched[key]) continue;
    const node = $(id);
    if (node.type === "checkbox") node.checked = !!fields[key];
    else node.value = String(fields[key]);
  }
  return !fresh;
}

function cityFormValues() {
  return {
    planned: $("city-planned").value,
    owner: $("city-owner").value,
    backup: $("city-backup").value,
    status: $("city-status").value,
    priority: $("city-priority").value,
    date: $("city-date").value,
    coords: $("city-coords").value.trim(),
    notes: $("city-notes").value.trim(),
    locked: $("city-locked").checked,
  };
}

function cityFields(record) {
  const out = {};
  for (const key of Object.keys(emptyCity())) out[key] = record[key];
  return out;
}

function renderEditor() {
  const p = plan();
  const cityId = CITY_BY_ID[ui.selected] ? ui.selected : "";
  const hubId = HUB_BY_ID[ui.selected] && hubOf(p, ui.selected) ? ui.selected : "";
  $("editor-empty").hidden = !!(cityId || hubId);
  $("city-form").hidden = !cityId;
  $("hub-form").hidden = !hubId;
  const guest = store.session.role === "guest" || store.session.role === "viewer";
  const lockedPlan = p.meta.locked && !isAdmin();

  if (cityId) {
    const record = cityOf(p, cityId);
    const fields = cityFields(record);
    // At an unlock stage the alliance field is who holds the city at that stage, saved for that
    // stage alone; every other field is the full plan. A level still locked there has no holder.
    const sealed = staged() && CITY_BY_ID[cityId].level > ui.stage;
    if (staged()) fields.planned = sealed ? "" : holderAt(p, cityId, ui.stage);
    const moved = ui.cityStage !== ui.stage;
    if (moved) {
      // Another stage came on screen: the alliance field starts again from that stage's holder.
      if (ui.cityTouched.planned) {
        delete ui.cityTouched.planned;
        $("city-planned").value = fields.planned;
        if (!Object.keys(ui.cityTouched).length) ui.cityDirty = false;
      }
      ui.cityStage = ui.stage;
    }
    const base = JSON.stringify(fields);
    const editable = canEdit() && !lockedPlan && (!record.locked || isAdmin());
    $("city-planned-label").textContent = staged() ? `Planned alliance · L${ui.stage}` : "Planned alliance";
    $("city-planned").disabled = sealed;
    $("city-name").textContent = cityId === "Capital" ? "Capital" : cityId;
    $("city-level").textContent = LEVEL_LABELS[CITY_BY_ID[cityId].level];
    $("city-level").hidden = cityId === "Capital";
    $("city-stamp").textContent = whoStamp(record);
    let hint = "";
    if (!canEdit()) hint = store.features.login ? "View only. Leaders sign in to change this." : "View only.";
    else if (lockedPlan) hint = "The plan is locked. Only an admin can change it.";
    else if (record.locked && !isAdmin()) hint = "Finalized. Only an admin can change this city.";
    // Same length either way, so finalizing a city someone has open moves nothing.
    $("city-eyebrow").textContent = record.locked ? "Finalized territory" : "Selected territory";
    $("city-eyebrow").classList.toggle("final", !!record.locked);
    if (base !== ui.cityBase) {
      const fresh = !ui.cityDirty || !ui.cityBase;
      ui.cityMerged = fillForm(CITY_INPUTS, fields, ui.cityTouched, fresh) && !moved;
      ui.cityBase = base;
      if (fresh) ui.cityDirty = false;
    }
    if (ui.cityMerged && editable) hint = "Someone else just changed this city. Your edits are kept.";
    else if (staged() && (!hint || !canEdit())) {
      // A reason the form is closed to a leader (finalized, plan locked) still comes first.
      hint = sealed
        ? `Still locked at ${stageUnlock(ui.stage)}. Press a later stage, or All, to plan it.`
        : `The alliance is for ${stageUnlock(ui.stage)} only. The other fields are the full plan.`;
    }
    // Nothing below may change the height of the form because of what someone else did: on a
    // tablet the record is a sheet resting on the bottom of the screen, so one row more or less
    // moves every control under the finger. Rows come and go with this person's role only.
    const kind = !editable ? "readonly" : staged() && !ui.cityMerged ? "stage" : hint ? "conflict" : "";
    $("form-hint").textContent = hint || "Saving sends only the fields you changed.";
    $("form-hint").dataset.kind = kind;
    $("city-fields").disabled = !editable;
    $("city-locked").disabled = !isAdmin();
    $("city-locked-row").hidden = !isAdmin();
    $("city-actions").hidden = !canEdit();
    $("save-city").disabled = !editable || ui.savingCity;
    $("clear-city").disabled = !editable;
    $("editor-signin").hidden = !(guest && store.features.login);
  }

  if (hubId) {
    const record = hubOf(p, hubId);
    const fields = { holder: record.holder, coords: record.coords, notes: record.notes, level: record.level };
    const base = JSON.stringify(fields);
    const editable = canEdit() && !lockedPlan;
    $("hub-name").textContent = hubId;
    $("hub-level").textContent = record.level ? `Lv.${record.level}` : "Lv.?";
    $("hub-stamp").textContent = whoStamp(record);
    // One short line each: the hint keeps its two-line box whatever it says.
    let hint = "";
    if (!canEdit()) hint = record.placed ? (store.features.login ? "View only. Leaders sign in to change this." : "View only.") : "View only. Map position is approximate.";
    else if (lockedPlan) hint = "The plan is locked. Only an admin can change it.";
    else if (!record.placed) hint = isAdmin() ? "Position is approximate. Use Move in Admin to drag it into place." : "Position is approximate until an admin confirms it.";
    else if (!record.level && isAdmin()) hint = "Level not set yet. Choose it below and save.";
    if (base !== ui.hubBase) {
      const fresh = !ui.hubDirty || !ui.hubBase;
      fillForm(HUB_INPUTS, fields, ui.hubTouched, fresh);
      ui.hubBase = base;
      if (fresh) ui.hubDirty = false;
    }
    $("hub-hint").textContent = hint || "Plan which alliance holds this hub.";
    $("hub-hint").dataset.kind = !editable ? "readonly" : record.placed ? "" : "conflict";
    $("hub-fields").disabled = !editable;
    // These two come and go with the person's own role only, never with what others do.
    $("hub-level-field").hidden = !isAdmin();
    $("remove-hub").hidden = !isAdmin();
    $("hub-actions").hidden = !canEdit();
    $("save-hub").disabled = !editable;
    $("hub-signin").hidden = !(guest && store.features.login);
  }
}

function renderStats() {
  const p = shown();
  const stats = planStats(p, ui.stage);
  $("stat-assigned").textContent = stats.assigned;
  $("stat-unassigned").textContent = stats.unassigned;
  $("stat-contested").textContent = stats.contested;
  $("stat-finalized").textContent = stats.finalized;
  $("stat-alliances").textContent = stats.alliances;
  const hubs = hubsOf(p);
  $("stat-hubs").textContent = `${hubs.filter((hub) => hub.holder).length} / ${hubs.length}`;
  $("stat-assigned-bar").firstElementChild.style.width = `${Math.round((stats.assigned / CITIES.length) * 100)}%`;

  const body = $("roster-body");
  const levels = [1, 2, 3, 4, 5, 6, 7];
  const numCell = (n, extra = "") => h("td", { class: `num${n ? "" : " zero"}${extra}`, text: String(n || 0) });
  const rows = p.alliances.map((a) => {
    const row = stats.perAlliance[a.id] || { total: 0, cities: 0, cap: capAt(a, ui.stage), levels: {} };
    return h(
      "tr",
      { class: ui.filters.alliance === a.id ? "active" : "", "data-alliance": a.id, tabindex: "0" },
      h(
        "td",
        {},
        h(
          "div",
          { class: "who" },
          h("span", { class: "swatch", style: { "--c": safeColor(a.color) } }),
          h(
            "div",
            {},
            h("b", { text: a.tag }),
            a.corner ? h("span", { class: "home", title: `Starts ${CORNERS[a.corner].toLowerCase()}`, text: CORNER_GLYPH[a.corner] }) : null,
            // Power first and in bright type: on a narrow screen the name is what gets cut short, never the power.
            h(
              "div",
              { class: "sub" },
              a.power ? h("span", { class: "pw", title: `Alliance power ${Number(a.power).toLocaleString("en-US")}`, text: formatPower(a.power) }) : null,
              h("small", { text: a.name }),
            ),
          ),
        ),
      ),
      // Cities against the alliance's city cap; the Capital has its own column and no place in the cap.
      h(
        "td",
        { class: `num total${row.cities > row.cap ? " over" : row.cities === row.cap ? " full" : ""}`, title: `${row.cities} of ${row.cap} cities` },
        h("b", { text: String(row.cities) }),
        h("small", { text: `/${row.cap}` }),
      ),
      ...levels.map((lv) => numCell(row.levels[lv] || 0)),
    );
  });
  const open = {};
  for (const city of CITIES) {
    const c = cityOf(p, city.id);
    if (!c.planned && !c.sealed) open[city.level] = (open[city.level] || 0) + 1;
  }
  rows.push(
    h(
      "tr",
      { class: ui.filters.alliance === "__none" ? "active" : "", "data-alliance": "__none", tabindex: "0" },
      h("td", {}, h("div", { class: "who" }, h("span", { class: "swatch", style: { "--c": "#2b3239" } }), h("div", {}, h("b", { text: "OPEN" }), h("small", { text: "No alliance yet" })))),
      numCell(stats.openCities, " total"),
      ...levels.map((lv) => numCell(open[lv] || 0)),
    ),
  );
  body.replaceChildren(...rows);

  renderLegend(p, stats);

  for (const corner of Object.keys(CORNERS)) {
    const a = p.alliances.find((x) => x.corner === corner);
    const node = $(`corner-${corner}`);
    node.replaceChildren();
    if (a) node.append(h("i", { style: { "--c": safeColor(a.color) } }), h("span", { text: a.tag }), h("small", { text: "starts here" }));
  }
}

/**
 * Who is who: one chip for each alliance under the map, with its colour, its tag, its power and
 * how many cities it has at the stage on screen. A tap picks that alliance out on the map; a second tap
 * shows everyone again. Its height follows the size of the roster and nothing else: a row of
 * eight on a wide screen and two rows of four on a phone, with one more row once the roster
 * passes eight, so twelve alliances are all in view. A roster longer than that scrolls sideways.
 */
function renderLegend(p, stats) {
  const box = $("legend");
  const n = p.alliances.length;
  const rows = n > 8 ? 2 : 1;
  const rowsPhone = n > 8 ? 3 : 2;
  box.style.setProperty("--rows", String(rows));
  box.style.setProperty("--rows-phone", String(rowsPhone));
  box.style.setProperty("--cols", String(n > 8 ? Math.ceil(n / rows) : 8));
  box.style.setProperty("--cols-phone", String(Math.max(4, Math.ceil(n / rowsPhone))));
  const when = staged() ? ` at ${stageUnlock(ui.stage)}` : "";
  box.replaceChildren(
    ...p.alliances.map((a) => {
      const row = stats.perAlliance[a.id] || { cities: 0, cap: capAt(a, ui.stage) };
      const on = ui.filters.alliance === a.id;
      const power = formatPower(a.power);
      return h(
        "button",
        {
          type: "button",
          class: `legend-chip${row.cities > row.cap ? " over" : ""}`,
          "data-alliance": a.id,
          "aria-pressed": String(on),
          "aria-label": `${a.tag}, ${a.name}${power ? `, power ${power}` : ""}: ${row.cities} of ${row.cap} cities${when}. ${on ? "Tap to show every alliance again." : "Tap to pick it out on the map."}`,
          title: `${a.tag} · ${a.name}${power ? ` · power ${Number(a.power).toLocaleString("en-US")}` : ""}: ${row.cities} of ${row.cap} cities${when}`,
        },
        h("i", { style: { "--c": safeColor(a.color) } }),
        h("b", { text: a.tag }),
        h("span", { text: String(row.cities) }),
        h("small", { text: power }), // always there, so a chip is the same height with or without it
      );
    }),
  );
}

let lastLogKey = "";
function renderActivity() {
  const entries = store.log.slice(0, 40);
  const list = $("activity");
  const topKey = entries[0] ? `${entries[0].at}|${entries[0].text}` : "";
  const fresh = lastLogKey && topKey && topKey !== lastLogKey;
  if (!entries.length) {
    list.replaceChildren(h("li", { class: "empty", text: "No changes yet. The first assignment will show up here." }));
  } else {
    list.replaceChildren(
      ...entries.map((entry, i) => {
        const by = entry.by || (entry.uid && store.nameOf ? store.nameOf(entry.uid) : "");
        return h(
          "li",
          { class: fresh && i === 0 ? "new" : "" },
          h("time", { text: formatTime(entry.at) }),
          h("span", { class: "what", text: entry.text }),
          by ? h("span", { class: "by", text: entry.alliance ? `${by} [${entry.alliance}]` : by }) : null,
        );
      }),
    );
  }
  lastLogKey = topKey || lastLogKey;
}

// ------------------------------------------------------------ status strip
//
// One fixed-height line under the header carries everything that can change while
// someone is mid-tap: plan locked, quick assign, the leadership notice, the latest
// change. Nothing that arrives from other people may alter the page layout, because
// a banner that pushes the map down makes people tap the wrong territory.

let stripTurn = 0;
let stripShown = "";
let stripLatest = "";

function stripMessages() {
  const out = [];
  const note = plan().meta.note;
  if (note) out.push({ tag: "Notice", text: note.replace(/\s+/g, " ") });
  const e = store.log[0];
  if (e) {
    const by = e.by || (e.uid && store.nameOf ? store.nameOf(e.uid) : "");
    out.push({ tag: "Latest", key: `${e.at}|${e.text}`, text: `${formatTime(e.at)}  ${by ? `${by}${e.alliance ? ` [${e.alliance}]` : ""}  ` : ""}${e.text}` });
  }
  if (!out.length) out.push({ tag: "Latest", text: "Waiting for the first change" });
  return out;
}

function renderStrip(advance = false) {
  const p = plan();
  const painting = !!ui.paint && canEdit();
  $("chip-locked").hidden = !p.meta.locked;
  $("chip-assign").hidden = !painting;
  if (painting) {
    const a = allianceOf(p, ui.paint);
    $("chip-assign").textContent = ui.paint === "__clear" ? "Clearing cities" : `Choosing: ${a?.tag || "?"} ${a ? `${heldNow(a.id)}/${capAt(a, ui.stage)}` : ""}`;
  }
  $("map-frame").classList.toggle("painting", painting);
  const messages = stripMessages();
  const latest = messages.find((m) => m.key);
  // A new change always takes the line; otherwise the notice and the latest change take turns.
  if (latest && latest.key !== stripLatest) {
    stripTurn = messages.indexOf(latest);
    stripLatest = latest.key;
  } else if (advance) stripTurn += 1;
  const m = messages[stripTurn % messages.length];
  const shown = `${m.tag}|${m.text}`;
  if (shown === stripShown) return;
  stripShown = shown;
  $("ticker-tag").textContent = m.tag;
  $("ticker-tag").classList.toggle("notice", m.tag === "Notice");
  const text = $("ticker-text");
  text.textContent = m.text;
  if (!reducedMotion) {
    text.classList.remove("fresh");
    void text.offsetWidth;
    text.classList.add("fresh");
  }
}

function openStatus() {
  const p = plan();
  const rows = [];
  if (p.meta.locked) rows.push(["Locked", "The plan is locked. Only admins can change it right now."]);
  if (ui.paint && canEdit()) {
    const a = allianceOf(p, ui.paint);
    rows.push([
      "Choosing cities",
      ui.paint === "__clear" || !a
        ? "Every city you tap is cleared."
        : `Every city you tap is picked for ${a.tag}, or taken off if it already has it. Nothing is saved until you press Save. ${heldNow(a.id)} of ${capAt(a, ui.stage)} chosen${staged() ? ` at ${stageUnlock(ui.stage)}` : ""}.`,
    ]);
  }
  if (p.meta.note) rows.push(["Notice", p.meta.note]);
  const e = store.log[0];
  if (e) {
    const by = e.by || (e.uid && store.nameOf ? store.nameOf(e.uid) : "");
    rows.push(["Latest change", `${formatTime(e.at)} · ${by ? `${by}${e.alliance ? ` [${e.alliance}]` : ""} · ` : ""}${e.text}`]);
  }
  rows.push(["Connection", store.status.text]);
  rows.push(["You", $("foot-mode").textContent]);
  $("status-list").replaceChildren(...rows.map(([k, v]) => h("li", {}, h("b", { text: k }), h("span", { text: v }))));
  openDialog($("status-dialog"));
}

const SYNC_WORD = { loading: "Loading", live: "Live", syncing: "Syncing", offline: "Offline", locked: "Private", local: "Local" };

function renderChrome() {
  const p = plan();
  const session = store.session;
  $("plan-title").textContent = p.meta.title;
  document.title = `${p.meta.title} · State ${STATE_NUMBER} City Planner`;

  const sync = $("sync");
  sync.dataset.state = store.status.state;
  sync.title = store.status.text;
  // A short fixed-width word, so a dropped connection never reflows the header.
  // "Private" only when the plan needs a passcode: otherwise the person just has not signed in yet.
  $("sync-text").textContent = store.status.state === "locked" && !store.access.viewLocked ? "Sign in" : SYNC_WORD[store.status.state] || store.status.text;

  const account = $("account-button");
  account.hidden = !store.features.login;
  if (!session.name) {
    account.textContent = store.access.setupNeeded ? "Set up" : "Sign in";
    account.classList.add("primary");
  } else {
    account.textContent = `${session.name} · ${ROLE_LABEL[session.role] || "Watching"}`;
    account.classList.remove("primary");
  }

  const presence = store.presence;
  $("presence-button").hidden = !presence;
  if (presence) $("presence-button").textContent = `${presence.count} online`;

  // Kept in place, not removed, for people who cannot use them: removing either would reflow
  // the toolbar and move the map when someone signs in, is signed out or the plan is locked.
  $("open-admin").classList.toggle("reserved", !isAdmin());
  $("manage-alliances").hidden = !isAdmin();
  const paintOff = !canEdit() || (p.meta.locked && !isAdmin());
  $("paint").disabled = paintOff;
  $("map-blocked").hidden = !store.access.blocked;
  $("blocked-text").textContent = store.access.viewLocked ? "This plan is private to state 277." : "Sign in to open the plan.";
  renderClaim();
  syncSignIn();

  // Only notices that never change while the page is open may sit in the page flow.
  const notices = [];
  if (store.kind === "local" && store.reason) notices.push(["warn", store.reason]);
  $("notices").replaceChildren(...notices.map(([kind, text]) => h("div", { class: `notice ${kind}` }, h("span", { text }))));
  // Shown to admins whatever the plan says, so the page under it never shifts.
  $("hub-help").hidden = !isAdmin();
  if (isAdmin()) {
    const hubs = hubsOf(p);
    const loose = hubs.filter((hub) => !hub.placed).length;
    const how = "To add, move or remove hubs, open Admin and choose Move cities and hubs.";
    $("hub-help").textContent = !hubs.length
      ? `No trade hubs on the map yet. ${how}`
      : loose
        ? `${loose} of ${hubs.length} trade hubs sit at approximate positions. ${how}`
        : `${hubs.length} trade hubs on the map. ${how}`;
  }

  const mode = $("map-mode");
  mode.hidden = !ui.moveMode;
  if (ui.moveMode && !mode.firstChild) {
    mode.append(
      h("span", { text: "Drag a city or hub into place." }),
      h(
        "span",
        { class: "map-mode-actions" },
        h("button", { type: "button", class: "button ghost small", id: "add-hub", text: "Add hub", onclick: addHub }),
        h("button", { type: "button", class: "button primary small", id: "move-done", text: "Done", onclick: () => setMoveMode(false) }),
      ),
    );
  }

  const where = { server: "Shared plan, saved on the server.", claude: "Shared plan, saved with this Claude page.", local: "Saved in this browser only." }[store.kind];
  const role = { admin: "You are an admin.", editor: "You can edit.", viewer: "You can view.", guest: "You are viewing." }[session.role];
  $("foot-mode").textContent = `${where} ${role}`;
  renderStrip();
}

/** Who the bar under the map is about: whoever was picked by hand, else the alliance this person signed in with. */
function claimValue() {
  if (!canEdit()) return "";
  if (ui.paint) return ui.paint;
  if (ui.claim !== null) return ui.claim;
  return allianceOf(plan(), store.session.alliance) ? store.session.alliance : "";
}

/** The alliance the city cap buttons belong to: the one in the list, else the one this person signed in with. */
function claimTarget() {
  const p = plan();
  const value = claimValue();
  return allianceOf(p, value && value !== "__clear" ? value : store.session.alliance);
}

/** The bar under the map: who cities are being chosen for, that alliance's city cap, how many it has, and Save. */
function renderClaim() {
  const p = plan();
  const may = canEdit() && !(p.meta.locked && !isAdmin());
  const painting = !!ui.paint && canEdit();
  const value = claimValue();
  if ($("paint").value !== value) $("paint").value = value;
  const target = canEdit() ? claimTarget() : null;
  const have = target ? heldNow(target.id) : 0;
  const cap = target ? capAt(target, ui.stage) : 0; // each unlock stage has its own cap
  const n = picks.size;
  // At an earlier unlock stage the count, and every tap, is about that stage only.
  const when = staged() ? ` at ${stageUnlock(ui.stage)}` : "";
  $("claim").classList.toggle("on", painting);
  // While choosing, messages go to the top of the screen: at the bottom they would sit on Save.
  document.body.classList.toggle("choosing", painting);
  // The cap belongs to the stage on screen: All and each of L1 to L6 keep their own.
  const capFor = staged() ? `L${ui.stage}` : "All";
  $("cap-label").textContent = target ? `${target.tag} city cap · ${capFor}` : `City cap · ${capFor}`;
  for (const button of $("cap-choice").children) {
    button.setAttribute("aria-pressed", String(!!target && Number(button.dataset.cap) === cap));
    button.disabled = !may || !target;
  }
  $("claim-actions").hidden = !may;
  const start = $("claim-start");
  start.hidden = painting;
  start.disabled = !value;
  start.textContent = value === "__clear" ? "Clear cities" : value && target ? `Choose cities for ${target.tag}` : "Choose cities";
  const save = $("claim-save");
  save.hidden = !painting;
  save.disabled = !n || ui.savingPicks;
  save.textContent = ui.savingPicks ? "Saving" : n ? `Save ${n} ${n === 1 ? "city" : "cities"}` : "Save";
  const done = $("claim-done");
  done.hidden = !painting;
  done.disabled = ui.savingPicks;
  done.textContent = n ? "Cancel" : "Done";
  // The same in short on the Save bar, which is what stays on screen while tapping the map.
  const now = $("claim-now");
  now.hidden = !painting;
  if (painting) {
    const where = staged() ? stageUnlock(ui.stage).replace(/^the /, "") : "Full plan";
    now.replaceChildren(
      h("b", { text: ui.paint === "__clear" || !target ? "Clearing cities" : `${target.tag} ${have} of ${cap}` }),
      ` · ${where}`,
      ...(n ? [" · ", h("span", { class: "unsaved", text: `${n} not saved` })] : []),
    );
  }
  const count = $("claim-count");
  count.dataset.alliance = target ? target.id : "";
  count.dataset.have = target ? String(have) : "";
  count.dataset.cap = target ? String(cap) : "";
  count.dataset.picks = String(n);
  count.classList.toggle("full", !!target && have >= cap);
  const unsaved = n ? ` ${n} not saved yet: press Save.` : "";
  if (!canEdit()) count.replaceChildren("Leaders sign in to choose cities for their alliance.");
  else if (!may) count.replaceChildren("The plan is locked. Nothing can be chosen until an admin unlocks it.");
  else if (painting && ui.paint === "__clear") count.replaceChildren(`${staged() ? `Tap a city to leave it with nobody from ${stageUnlock(ui.stage)}` : "Tap a city to clear its plan"}.${unsaved || " Then press Save."}`);
  else if (painting && target && have >= cap) count.replaceChildren(h("b", { text: `${have} of ${cap}` }), ` cities for ${target.tag}${when}: that is its cap.${unsaved || ` Tap a chosen city to take it off${cap < CAP_MAX ? ", or raise the cap" : ""}.`}`);
  else if (painting && target) count.replaceChildren(h("b", { text: `${have} of ${cap}` }), ` cities for ${target.tag}${when}.${unsaved || " Tap each city it takes, tap again to take one off, then press Save."}`);
  else if (target && value) count.replaceChildren(h("b", { text: `${have} of ${cap}` }), ` cities ${staged() ? "held by" : "planned for"} ${target.tag}${when}.`);
  else count.replaceChildren("Pick an alliance to choose its cities.");
}

function render() {
  if (!store) return;
  if (HUB_BY_ID[ui.selected] && !hubOf(plan(), ui.selected)) {
    // The open hub was taken off the map: there is no record left to show.
    const gone = ui.selected;
    select(""); // draws the page again
    toast(`Trade hub ${gone} was removed from the map.`);
    return;
  }
  syncStage();
  renderOptions();
  renderMap();
  renderStats();
  renderStages();
  renderActivity();
  renderEditor();
  renderChrome();
  if (!ui.booted && store.status.state !== "loading") {
    ui.booted = true;
    if (!reducedMotion) {
      svg.classList.add("boot");
      setTimeout(() => svg.classList.remove("boot"), 2200);
    }
  }
}

/** Puts a new hub in the middle of what is on screen, for the admin to drag into place. */
async function addHub() {
  if (!isAdmin()) return;
  const p = plan();
  const id = freeHubId(p);
  if (!id) return toast(`The map already has ${HUB_LIMIT} trade hubs.`, true);
  // The most open spot near the middle of what is on screen: a new hub under a city label
  // could not be picked up again.
  const taken = [...CITIES.map((city) => positionOf(p, city.id)), ...hubsOf(p)];
  let spot = null;
  for (let i = 0; i <= 8; i += 1) {
    for (let j = 0; j <= 8; j += 1) {
      const x = ((ui.view.x + ui.view.w * (0.2 + 0.075 * i)) / MAP_W) * 100;
      const y = ((ui.view.y + ui.view.h * (0.2 + 0.075 * j)) / MAP_H) * 100;
      const room = Math.min(...taken.map((t) => Math.hypot(((t.x - x) / 100) * MAP_W, ((t.y - y) / 100) * MAP_H)));
      if (!spot || room > spot.room) spot = { x, y, room };
    }
  }
  const { x, y } = spot;
  const ok = await send({ t: "hubAdd", id, level: 0, x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) }, null);
  if (ok) toast(`Added trade hub ${id}. Drag it into place, then tap it to set its level.`);
}

function setMoveMode(on) {
  ui.moveMode = on;
  if (on) {
    ui.hubs = true;
    $("toggle-hubs").setAttribute("aria-pressed", "true");
    if (ui.paint) ui.claim = ui.paint; // the list keeps who choosing was for
    ui.paint = "";
  }
  render();
}

// ----------------------------------------------------------------- dialogs

function openDialog(dialog) {
  if (dialog.open) return;
  try {
    dialog.showModal();
  } catch {
    dialog.setAttribute("open", "");
  }
}

function closeDialog(dialog) {
  if (dialog.open) dialog.close();
}

let confirmResolve = null;
function confirmAction(title, text, yesLabel = "Yes") {
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-yes").textContent = yesLabel;
  openDialog($("confirm-dialog"));
  return new Promise((resolve) => (confirmResolve = resolve));
}

function showError(id, message) {
  $(id).textContent = message || "";
  $(id).hidden = !message;
}

const OTHER_ALLIANCE = "__other";
const ROLE_LABEL = { admin: "Admin", editor: "Leader", viewer: "Viewer", guest: "Watching" };

/** Nobody sees the plan before saying who they are, so the sign-in dialog cannot be put away. */
const mustSignIn = () => !!store && store.features.login && (store.access.blocked || store.access.setupNeeded);

function syncLoginOther() {
  $("login-other-field").hidden = $("login-alliance").value !== OTHER_ALLIANCE;
}

function openLogin() {
  const setup = store.access.setupNeeded;
  const gate = mustSignIn();
  const s = store.session;
  $("login-title").textContent = setup ? "Set up this planner" : "Sign in";
  $("login-lead").textContent = setup
    ? "This planner is new. Choose the admin passcode now: whoever holds it controls the roster, the passcodes and the plan."
    : !gate
      ? canEdit()
        ? "Enter the admin passcode to manage the roster, the passcodes and the plan."
        : "Enter the passcode from your state leadership to change the plan. Your name is shown next to your changes."
      : store.access.viewLocked
        ? "This plan is private. Say who you are and enter the passcode from your state leadership."
        : "Say who you are to open the plan. Leaders and admins add their passcode. Everyone else leaves it empty and watches.";
  $("login-close").hidden = gate;
  $("login-code-label").textContent = setup ? "New admin passcode (8 or more characters)" : "Passcode";
  $("login-code-hint").hidden = setup || !gate || !!store.access.viewLocked;
  $("login-code").autocomplete = setup ? "new-password" : "current-password";
  $("login-submit").textContent = setup ? "Create admin passcode" : "Sign in";
  if (s.name) {
    // Someone already watching keeps their name and alliance: only the passcode is new.
    $("login-name").value = s.name;
    const listed = [...$("login-alliance").options].some((o) => o.value === s.alliance && s.alliance);
    $("login-alliance").value = listed ? s.alliance : OTHER_ALLIANCE;
    if (!listed) $("login-other").value = s.team || "";
  }
  syncLoginOther();
  showError("login-error", "");
  ui.signInOpen = gate;
  openDialog($("login-dialog"));
  (!$("login-name").value ? $("login-name") : !$("login-alliance").value ? $("login-alliance") : $("login-code")).focus();
}

/** Opens the sign-in dialog whenever the plan is closed to this person, and puts it away once it is not. */
function syncSignIn() {
  const dialog = $("login-dialog");
  if (mustSignIn()) {
    if (dialog.open) return;
    openLogin();
    // The plan has just closed on this screen: put away whatever was open on it.
    setTimeout(() => {
      if (!mustSignIn()) return;
      for (const other of document.querySelectorAll("dialog[open]")) if (other !== dialog) closeDialog(other);
      if (ui.moveMode) setMoveMode(false);
      if (ui.selected) select("");
    }, 0);
  } else if (ui.signInOpen) {
    ui.signInOpen = false;
    closeDialog(dialog);
  }
}

function bindDialogs() {
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) closeDialog(dialog);
    });
    dialog.addEventListener("close", () => {
      // Keep a message that was showing inside this dialog on screen after it closes.
      if (dialog.contains($("toast"))) ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append($("toast"));
    });
  }
  $("confirm-yes").addEventListener("click", () => {
    closeDialog($("confirm-dialog"));
    confirmResolve?.(true);
    confirmResolve = null;
  });
  $("confirm-no").addEventListener("click", () => closeDialog($("confirm-dialog")));
  $("confirm-dialog").addEventListener("close", () => {
    confirmResolve?.(false);
    confirmResolve = null;
  });

  $("account-button").addEventListener("click", () => {
    const s2 = store.session;
    if (!s2.name) return openLogin();
    const team = allianceOf(plan(), s2.alliance)?.tag || s2.team;
    const role = { admin: "signed in as an admin", editor: "signed in as a leader who can edit", viewer: "signed in as a viewer" }[s2.role] || "watching the plan";
    $("account-lead").textContent = `${s2.name}${team ? ` of ${team}` : ""}, ${role}.`;
    // On a phone the Admin button sits inside the folded toolbar: an admin also gets there from their name.
    $("account-admin").hidden = !isAdmin();
    $("account-admin").textContent = store.features.signins ? "Admin: passcodes and sign-in log" : "Admin: passcodes and settings";
    $("account-code").hidden = !store.features.login || isAdmin();
    $("account-code").textContent = canEdit() ? "Enter the admin passcode" : "Enter a passcode";
    openDialog($("account-dialog"));
  });
  $("account-admin").addEventListener("click", () => {
    closeDialog($("account-dialog"));
    openAdmin();
  });
  $("account-code").addEventListener("click", () => {
    closeDialog($("account-dialog"));
    openLogin();
  });
  // The sign-in dialog stays until the person has signed in: Escape does not put it away.
  $("login-dialog").addEventListener("cancel", (e) => {
    if (mustSignIn()) e.preventDefault();
  });
  $("login-dialog").addEventListener("close", () => setTimeout(syncSignIn, 0));
  $("login-alliance").addEventListener("change", () => {
    syncLoginOther();
    if ($("login-alliance").value === OTHER_ALLIANCE) $("login-other").focus();
  });
  $("sign-out").addEventListener("click", async () => {
    closeDialog($("account-dialog"));
    await store.logout();
    toast("Signed out.");
  });
  $("ticker").addEventListener("click", openStatus);
  $("blocked-signin").addEventListener("click", openLogin);
  $("editor-signin").addEventListener("click", openLogin);
  $("hub-signin").addEventListener("click", openLogin);

  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("login-name").value.trim();
    const code = $("login-code").value;
    const pick = $("login-alliance").value;
    const other = pick === OTHER_ALLIANCE ? $("login-other").value.trim() : "";
    const setup = store.access.setupNeeded;
    if (!name) return showError("login-error", "Enter the name people know you by in game.");
    if (!pick || (pick === OTHER_ALLIANCE && !other)) return showError("login-error", "Choose your alliance. If it is not listed, pick Other and type its name.");
    // Watching needs no passcode. Setting up, a private plan and asking for more than watching do.
    if (!code && (setup || store.access.viewLocked || !store.access.blocked)) return showError("login-error", "Enter the passcode.");
    showError("login-error", ""); // the last attempt's message must not sit there while this one is on its way
    $("login-submit").disabled = true;
    try {
      const who = { name, alliance: pick === OTHER_ALLIANCE ? "" : pick, other, code };
      if (setup) await store.setup(who);
      else await store.login(who);
      $("login-code").value = "";
      showError("login-error", "");
      ui.signInOpen = false;
      closeDialog($("login-dialog"));
      const role = { admin: "admin", editor: "leader", viewer: "viewer" }[store.session.role];
      toast(role ? `Signed in as ${role}.` : "Signed in. You are watching the plan.");
    } catch (err) {
      showError("login-error", err.message);
    } finally {
      $("login-submit").disabled = false;
    }
  });

  $("presence-button").addEventListener("click", () => {
    const presence = store.presence || { count: 0, people: [] };
    const rows = presence.people.map((person) =>
      h(
        "li",
        {},
        h("i", { style: { "--c": safeColor(person.color) } }),
        h(
          "span",
          {},
          `${person.name}${person.alliance ? ` [${person.alliance}]` : ""}`,
          person.focus && (CITY_BY_ID[person.focus] || hubOf(plan(), person.focus))
            ? h("button", {
                type: "button",
                class: "where",
                "data-id": person.focus,
                text: `looking at ${person.focus}${CITY_BY_ID[person.focus] ? ` (${LEVEL_LABELS[CITY_BY_ID[person.focus].level]})` : " (trade hub)"}: show on map`,
                onclick: () => {
                  closeDialog($("presence-dialog"));
                  showOnMap(person.focus);
                },
              })
            : null,
        ),
        h("small", { text: ROLE_LABEL[person.role] || "" }),
      ),
    );
    const more = Math.max(0, presence.count - presence.people.length);
    if (more) rows.push(h("li", {}, h("i", {}), h("span", { text: `and ${more} more` })));
    if (!rows.length) rows.push(h("li", {}, h("span", { text: "Nobody else is here right now." })));
    $("presence-list").replaceChildren(...rows);
    openDialog($("presence-dialog"));
  });
}

// --------------------------------------------------------------- alliances

const allianceRows = new Map(); // alliance id -> the inputs of its row in the Manage dialog
let allianceRowsKey = "";

function renderAllianceDialog() {
  const p = plan();
  const cornerOptions = [["", "No starting corner"], ...Object.entries(CORNERS).map(([k, v]) => [k, `Starts ${v.toLowerCase()}`])];
  allianceRows.clear();
  allianceRowsKey = p.alliances.map((a) => a.id).join("|");
  $("alliance-list").replaceChildren(
    ...p.alliances.map((a) => {
      const color = h("input", { type: "color", value: safeColor(a.color), "aria-label": `${a.tag} map colour` });
      const tag = h("input", { type: "text", maxlength: "8", value: a.tag, "aria-label": "Alliance tag", autocomplete: "off" });
      const name = h("input", { type: "text", maxlength: "40", value: a.name, "aria-label": "Alliance name", autocomplete: "off" });
      const power = h("input", { type: "text", inputmode: "numeric", value: a.power ? String(a.power) : "", placeholder: "Power", "aria-label": `${a.tag} power`, autocomplete: "off" });
      const corner = h("select", { "aria-label": `${a.tag} starting corner` }, ...cornerOptions.map(([v, label]) => h("option", { value: v, text: label })));
      corner.value = a.corner || "";
      const save = async () => {
        if (!tag.value.trim() || !name.value.trim()) {
          showError("alliance-error", "An alliance needs both a tag and a name.");
          syncAllianceDialog(true);
          return;
        }
        showError("alliance-error", "");
        const ok = await send(
          {
            t: "alliance",
            a: { id: a.id, tag: tag.value, name: name.value, color: color.value, power: Number(String(power.value).replace(/[^\d]/g, "")) || 0, corner: corner.value },
          },
          null,
        );
        if (!ok) syncAllianceDialog(true);
      };
      for (const input of [color, tag, name, power, corner]) input.addEventListener("change", save);
      const remove = h("button", {
        type: "button",
        class: "button danger small",
        text: "Remove",
        "aria-label": `Remove ${a.tag}`,
        onclick: async () => {
          const used = CITIES.some((c) => {
            const r = cityOf(plan(), c.id);
            return [r.owner, r.planned, r.backup].includes(a.id);
          });
          const ok = await confirmAction(`Remove ${a.tag}?`, used ? "It is used on one or more cities. Removing it clears those entries." : "It is not used on any city.", "Remove");
          if (ok) await send({ t: "allianceRemove", id: a.id }, `Removed ${a.tag}.`);
        },
      });
      allianceRows.set(a.id, { color, tag, name, power, corner });
      return h("div", { class: "alliance-item", "data-alliance": a.id }, h("div", { class: "alliance-row" }, color, tag, name, remove), h("div", { class: "alliance-row2" }, power, corner));
    }),
  );
}

// Keeps the open Manage dialog in step with the plan without wiping what the admin is typing.
function syncAllianceDialog(force = false) {
  const p = plan();
  if (p.alliances.map((a) => a.id).join("|") !== allianceRowsKey) return renderAllianceDialog();
  for (const a of p.alliances) {
    const row = allianceRows.get(a.id);
    if (!row) continue;
    const want = { color: safeColor(a.color), tag: a.tag, name: a.name, power: a.power ? String(a.power) : "", corner: a.corner || "" };
    for (const [key, input] of Object.entries(row)) {
      if (!force && input === document.activeElement) continue;
      if (input.value !== want[key]) input.value = want[key];
    }
  }
}

function bindAlliances() {
  $("manage-alliances").addEventListener("click", () => {
    renderAllianceDialog();
    showError("alliance-error", "");
    openDialog($("alliance-dialog"));
  });
  $("alliance-add").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tag = $("new-tag").value.trim();
    const name = $("new-name").value.trim();
    if (!tag || !name) return showError("alliance-error", "Enter both an alliance tag and a name.");
    const stem = tag.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "alliance";
    let id = stem.slice(0, 24);
    let n = 2;
    while (allianceOf(plan(), id)) id = `${stem.slice(0, 24)}-${n++}`;
    const ok = await send({ t: "alliance", a: { id, tag, name, color: $("new-color").value, power: 0, corner: "" } }, `Added ${tag}.`);
    if (ok) {
      $("new-tag").value = "";
      $("new-name").value = "";
      showError("alliance-error", "");
    }
  });
  $("roster-body").addEventListener("click", (e) => {
    const row = e.target.closest("tr[data-alliance]");
    if (!row) return;
    const id = row.dataset.alliance;
    ui.filters.alliance = ui.filters.alliance === id ? "" : id;
    $("filter-alliance").value = ui.filters.alliance;
    render();
  });
  $("legend").addEventListener("click", (e) => {
    const chip = e.target.closest("button[data-alliance]");
    if (!chip) return;
    const id = chip.dataset.alliance;
    ui.filters.alliance = ui.filters.alliance === id ? "" : id;
    $("filter-alliance").value = ui.filters.alliance;
    render();
    // The strip was drawn again: keep the keyboard on the chip that was pressed.
    [...$("legend").children].find((el) => el.dataset.alliance === id)?.focus({ preventScroll: true });
  });
  $("roster-body").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.target.closest("tr[data-alliance]")?.click();
    }
  });
}

// ------------------------------------------------------------------- admin

const STAGE_ROWS = [1, 2, 3, 4, 5, 6, FULL_STAGE];

async function openAdmin() {
  const p = plan();
  $("admin-title-input").value = p.meta.title;
  $("admin-note").value = p.meta.note || "";
  $("admin-locked").checked = !!p.meta.locked;
  $("toggle-move").textContent = ui.moveMode ? "Stop moving cities and hubs" : "Move cities and hubs on the map";
  $("admin-codes").hidden = !store.features.passcodes;
  $("admin-people").hidden = !store.features.signins;
  showError("admin-error", "");
  $("unlock-rows").replaceChildren(
    ...STAGE_ROWS.map((n) => {
      const row = p.meta.unlock?.[n] || {};
      const name = n === FULL_STAGE ? "Capital" : `Level ${n}`;
      return h(
        "div",
        { class: "unlock-row" },
        h("label", { for: `unlock-when-${n}`, text: name }),
        h("input", { type: "text", id: `unlock-when-${n}`, maxlength: "24", autocomplete: "off", placeholder: "When it opens", value: row.when || "" }),
        n === FULL_STAGE
          ? h("span", {})
          : h("label", { class: "check" }, h("input", { type: "checkbox", id: `unlock-off-${n}`, ...(row.off ? { checked: "" } : {}) }), h("span", { text: n === 6 ? "Opens with the Capital" : `Opens with Level ${n + 1}` })),
      );
    }),
  );
  openDialog($("admin-dialog"));
  if (store.features.passcodes) {
    try {
      const codes = await store.adminGet();
      $("admin-edit-code").value = codes.editCode;
      $("admin-view-code").value = codes.viewCode;
      $("admin-admin-code").value = "";
    } catch (err) {
      showError("admin-error", err.message);
    }
  }
}

// ------------------------------------------------------------ sign-in log

let signinRows = [];
let signinTotal = 0;

function signinWhat(e) {
  if (e.kind === "refused") return "Wrong passcode";
  if (e.kind === "setup") return "Set up the planner as admin";
  if (e.kind === "visit") return `Came back (${(ROLE_LABEL[e.role] || "watching").toLowerCase()})`;
  return { admin: "Signed in as admin", editor: "Signed in as leader", viewer: "Signed in to view" }[e.role] || "Signed in to watch";
}

const signinWhen = (at) => new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

function renderSignins() {
  const visits = $("signins-visits").checked;
  const rows = signinRows.filter((e) => visits || e.kind !== "visit");
  const people = new Set(signinRows.filter((e) => e.kind !== "refused").map((e) => `${e.name.toLowerCase()}|${e.team.toLowerCase()}`)).size;
  $("signins-lead").textContent = !signinRows.length
    ? "Nobody has signed in yet."
    : `${people} ${people === 1 ? "person has" : "people have"} signed in. Newest first${signinTotal > signinRows.length ? `, the latest ${signinRows.length} of ${signinTotal} entries` : ""}. Only admins can open this.`;
  $("signins-list").replaceChildren(
    ...rows.map((e) =>
      h(
        "li",
        { class: e.kind === "refused" ? "refused" : e.kind === "visit" ? "visit" : "" },
        h("span", { class: "who" }, h("strong", { text: e.name || "No name" }), e.team ? h("b", { text: e.team }) : null),
        h("span", { class: "what", text: signinWhat(e) }),
        h("small", { text: [signinWhen(e.at), e.device, e.country, e.net ? `network ${e.net}` : ""].filter(Boolean).join(" · ") }),
      ),
    ),
  );
  if (!rows.length && signinRows.length) $("signins-list").append(h("li", { class: "empty", text: "Only return visits so far. Tick the box to see them." }));
  $("signins-save").disabled = !signinRows.length;
}

async function loadSignins() {
  $("signins-refresh").disabled = true;
  try {
    const data = await store.signins();
    signinRows = Array.isArray(data.entries) ? data.entries : [];
    signinTotal = data.total || signinRows.length;
    renderSignins();
  } catch (err) {
    signinRows = [];
    $("signins-list").replaceChildren();
    $("signins-lead").textContent = err.message;
    $("signins-save").disabled = true;
  } finally {
    $("signins-refresh").disabled = false;
  }
}

/** A spreadsheet runs a cell that starts with = + - or @ as a formula: names are typed by anyone, so defuse them. */
const csvCell = (value) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

function bindSignins() {
  $("open-signins").addEventListener("click", () => {
    $("signins-lead").textContent = "Loading";
    openDialog($("signins-dialog"));
    loadSignins();
  });
  $("signins-refresh").addEventListener("click", loadSignins);
  $("signins-visits").addEventListener("change", renderSignins);
  $("signins-save").addEventListener("click", () => {
    const head = ["When", "Name", "Alliance", "What", "Device", "Country", "Network"];
    const lines = signinRows.map((e) => [new Date(e.at).toISOString(), e.name, e.team, signinWhat(e), e.device, e.country, e.net]);
    const text = [head, ...lines].map((row) => row.map(csvCell).join(",")).join("\r\n");
    saveFile(`state-${STATE_NUMBER}-sign-ins-${new Date().toISOString().slice(0, 10)}.csv`, new Blob([text], { type: "text/csv" }), text);
  });
}

function bindAdmin() {
  $("open-admin").addEventListener("click", openAdmin);
  bindSignins();

  const saveCodes = async (patch, okMessage) => {
    try {
      const codes = await store.adminSet(patch);
      $("admin-edit-code").value = codes.editCode;
      $("admin-view-code").value = codes.viewCode;
      $("admin-admin-code").value = "";
      showError("admin-error", "");
      toast(okMessage);
    } catch (err) {
      showError("admin-error", err.message);
    }
  };
  $("save-codes").addEventListener("click", () => {
    const patch = { editCode: $("admin-edit-code").value, viewCode: $("admin-view-code").value };
    if ($("admin-admin-code").value) patch.adminCode = $("admin-admin-code").value;
    saveCodes(patch, "Passcodes saved. Everyone else has been signed out.");
  });
  $("new-edit-code").addEventListener("click", () => saveCodes({ newEditCode: true }, "New leader passcode created."));
  $("sign-out-all").addEventListener("click", async () => {
    if (await confirmAction("Sign everyone out?", "Every leader and viewer will need to enter a passcode again.", "Sign everyone out")) {
      saveCodes({ signOutEveryone: true }, "Everyone else has been signed out.");
    }
  });
  $("copy-edit-code").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("admin-edit-code").value);
      toast("Leader passcode copied.");
    } catch {
      $("admin-edit-code").select();
      toast("Select and copy the passcode.");
    }
  });

  $("save-meta").addEventListener("click", () =>
    send({ t: "meta", patch: { title: $("admin-title-input").value, note: $("admin-note").value, locked: $("admin-locked").checked } }, "Plan settings saved."),
  );

  $("save-unlock").addEventListener("click", () => {
    const unlock = {};
    for (const n of STAGE_ROWS) unlock[n] = { when: $(`unlock-when-${n}`).value, off: !!$(`unlock-off-${n}`)?.checked };
    send({ t: "meta", patch: { unlock } }, "Unlock schedule saved.");
  });
  $("clear-stages").addEventListener("click", async () => {
    if (await confirmAction("Clear every stage plan?", "Everything set for the earlier unlock stages is taken off, for everyone. The full plan stays as it is.", "Clear stage plans")) {
      send({ t: "stageClear", s: 0 }, "Stage plans cleared.");
    }
  });

  $("toggle-move").addEventListener("click", () => {
    closeDialog($("admin-dialog"));
    setMoveMode(!ui.moveMode);
  });
  $("reset-layout").addEventListener("click", async () => {
    if (await confirmAction("Restore standard positions?", "Every moved city goes back to the standard map. Trade hubs stay where they are.", "Restore")) {
      send({ t: "moveReset" }, "Standard positions restored.");
    }
  });

  $("draft-corners").addEventListener("click", async () => {
    const patches = draftFromCorners(plan());
    const count = Object.keys(patches).length;
    if (!count) return toast("Nothing to draft: every city already has a plan, no alliance has a starting corner, or the corner alliances are at their city cap.", true);
    if (await confirmAction("Draft a split?", `${count} cities without a plan will be marked Proposed: each alliance with a starting corner gets the open cities nearest its corner, up to its city cap. You can change any of them afterwards.`, "Draft it")) {
      closeDialog($("admin-dialog"));
      send({ t: "cities", patches, label: "Drafted a split from starting corners" }, `Drafted ${count} cities.`);
    }
  });

  $("import-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      return toast("That file is not a plan export.", true);
    }
    if (await confirmAction("Replace the whole plan?", "The roster, every city record and the map positions will be replaced by the file, for everyone.", "Replace plan")) {
      closeDialog($("admin-dialog"));
      send({ t: "import", plan: data }, "Plan imported.");
    }
  });

  $("reset-plan").addEventListener("click", async () => {
    if (await confirmAction("Clear every assignment?", "All city and trade hub plans are wiped for everyone. The roster, the hubs themselves and map positions stay. Export the plan first if you might want it back.", "Clear everything")) {
      closeDialog($("admin-dialog"));
      send({ t: "reset" }, "Every assignment cleared.");
    }
  });
}

// ------------------------------------------------------------------ export

async function saveFile(filename, blob, textFallback) {
  if (window.claude?.use) {
    try {
      const downloads = await window.claude.use("downloads");
      if (downloads) {
        await downloads.save({ filename, data: blob });
        return true;
      }
    } catch {
      /* fall through to the copy fallback */
    }
    if (textFallback) {
      $("copy-text").value = textFallback;
      openDialog($("copy-dialog"));
      return false;
    }
    toast("This view cannot save files. Open the planner in a browser tab to save the image.", true);
    return false;
  }
  const url = URL.createObjectURL(blob);
  const link = h("a", { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

function bindExport() {
  const day = () => new Date().toISOString().slice(0, 10);
  $("export-json").addEventListener("click", () => {
    const text = JSON.stringify(exportPlan(plan()), null, 2);
    saveFile(`state-${STATE_NUMBER}-city-plan-${day()}.json`, new Blob([text], { type: "application/json" }), text);
  });
  $("export-png").addEventListener("click", async () => {
    const button = $("export-png");
    button.disabled = true;
    try {
      // The picture is of the stage on screen, and says so.
      const stageNote = staged() ? `${stageOpen(ui.stage)} open` : "";
      const canvas = await renderPlanImage(shown(), { cellRings, colorBy: ui.colorBy, showHubs: ui.hubs, showRoutes: ui.routes, stageNote, stage: ui.stage });
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("no image");
      await saveFile(`state-${STATE_NUMBER}-city-plan-${day()}.png`, blob, "");
    } catch {
      toast("The image could not be created. Try again.", true);
    } finally {
      button.disabled = false;
    }
  });
  $("copy-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("copy-text").value);
      toast("Copied.");
    } catch {
      $("copy-text").select();
      toast("Select all and copy.");
    }
  });
}

// ----------------------------------------------------------- forms, toolbar

function bindForms() {
  fillSelect($("filter-status"), [["", "All statuses"], ...STATUSES.map((v) => [v, v])]);
  fillSelect($("city-status"), STATUSES.map((v) => [v, v]));

  const touchCity = (e) => {
    const key = fieldOf(CITY_INPUTS, e.target);
    if (!key) return;
    ui.cityTouched[key] = true;
    ui.cityDirty = true;
  };
  $("city-form").addEventListener("input", touchCity);
  $("city-form").addEventListener("change", touchCity);
  $("city-planned").addEventListener("change", () => {
    // Giving a city to an alliance moves it out of "Unassigned" unless the leader picks otherwise.
    // At an unlock stage the alliance is that stage's holder, and the status stays the full plan's.
    if (staged()) return;
    const status = $("city-status").value;
    if ($("city-planned").value && status === "Unassigned") $("city-status").value = "Proposed";
    if (!$("city-planned").value && status === "Proposed") $("city-status").value = "Unassigned";
    if ($("city-status").value !== status) ui.cityTouched.status = true; // their choice set it, so it is theirs
  });
  $("city-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = ui.selected;
    if (!CITY_BY_ID[id]) return;
    const base = JSON.parse(ui.cityBase || "{}");
    const now = cityFormValues();
    const patch = {};
    for (const [key, value] of Object.entries(now)) if (value !== base[key]) patch[key] = value;
    if (!isAdmin()) delete patch.locked;
    // At an unlock stage the alliance goes to that stage, held to that stage's city cap, and
    // the full plan keeps its own. Both parts are saved together or not at all.
    const stage = ui.cityStage;
    const ops = [];
    if (stage < FULL_STAGE && "planned" in patch) {
      ops.push({ t: "stage", s: stage, id, holder: patch.planned });
      delete patch.planned;
    }
    if (Object.keys(patch).length) ops.push({ t: "city", id, patch });
    if (!ops.length) return toast("Nothing changed.");
    ui.savingCity = true;
    $("save-city").disabled = true;
    const ok = await sendAll(ops, ops[0].t === "stage" ? `Saved ${id} for ${stageUnlock(stage)}.` : `Saved ${id}.`);
    ui.savingCity = false;
    if (ok && ui.selected === id) {
      ui.cityDirty = false;
      ui.cityBase = "";
    }
    render();
  });
  // (Both forms send the fields that differ from the record as it stands now. Fields this
  // person never touched follow the record, so only their own edits can differ.)
  $("clear-city").addEventListener("click", async () => {
    const id = ui.selected;
    if (!CITY_BY_ID[id]) return;
    const patch = emptyCity();
    if (!isAdmin()) delete patch.locked;
    // At an unlock stage Clear takes the city off whoever holds it at that stage, and no more.
    if (staged()) {
      if (!holderAt(plan(), id, ui.stage)) return toast(`Nobody holds ${id} at ${stageUnlock(ui.stage)}.`);
      const off = await send({ t: "stage", s: ui.stage, id, holder: "" }, `Cleared ${id} for ${stageUnlock(ui.stage)}.`);
      if (off) {
        ui.cityDirty = false;
        ui.cityBase = "";
        render();
      }
      return;
    }
    const ok = await send({ t: "city", id, patch }, `Cleared ${id}.`);
    if (ok) {
      ui.cityDirty = false;
      ui.cityBase = "";
      render();
    }
  });
  $("close-editor").addEventListener("click", () => select(""));
  $("close-hub").addEventListener("click", () => select(""));

  const touchHub = (e) => {
    const key = fieldOf(HUB_INPUTS, e.target);
    if (!key) return;
    ui.hubTouched[key] = true;
    ui.hubDirty = true;
  };
  $("hub-form").addEventListener("input", touchHub);
  $("hub-form").addEventListener("change", touchHub);
  $("hub-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = ui.selected;
    if (!HUB_BY_ID[id]) return;
    const base = JSON.parse(ui.hubBase || "{}");
    const now = { holder: $("hub-holder").value, coords: $("hub-coords").value.trim(), notes: $("hub-notes").value.trim() };
    if (isAdmin()) now.level = Number($("hub-level-select").value);
    const patch = {};
    for (const [key, value] of Object.entries(now)) if (value !== base[key]) patch[key] = value;
    if (!Object.keys(patch).length) return toast("Nothing changed.");
    const ok = await send({ t: "hub", id, patch }, `Saved trade hub ${id}.`);
    if (ok && ui.selected === id) {
      ui.hubDirty = false;
      ui.hubBase = "";
    }
    render();
  });
  $("remove-hub").addEventListener("click", async () => {
    const id = ui.selected;
    if (!HUB_BY_ID[id] || !isAdmin()) return;
    const sure = await confirmAction(`Remove trade hub ${id}?`, "It comes off the map for everyone, along with anything planned for it.", "Remove hub");
    if (!sure) return;
    if (ui.selected === id) select("");
    await send({ t: "hubRemove", id }, `Removed trade hub ${id}.`);
  });

  const bindFilter = (id, key) =>
    $(id).addEventListener("change", (e) => {
      ui.filters[key] = e.target.value;
      render();
    });
  bindFilter("filter-alliance", "alliance");
  bindFilter("filter-level", "level");
  bindFilter("filter-status", "status");
  $("color-by").addEventListener("change", (e) => {
    ui.colorBy = e.target.value;
    render();
  });
  // Picking someone in the list starts choosing for them. Cities already picked for others stay until Save or Cancel.
  $("paint").addEventListener("change", (e) => {
    ui.claim = e.target.value;
    ui.paint = e.target.value;
    if (ui.paint) stopPlaying();
    if (ui.paint && ui.selected) select(""); // taps now choose cities: an open record would be in the way
    else render();
  });
  $("claim-start").addEventListener("click", () => {
    const value = claimValue();
    if (!value || !canEdit()) return;
    stopPlaying();
    ui.paint = value;
    if (ui.selected) select("");
    else render();
  });
  $("claim-save").addEventListener("click", savePicks);
  // Done when nothing is waiting to be saved, Cancel when something is: either way choosing ends and the list keeps who it was for.
  $("claim-done").addEventListener("click", () => {
    if (ui.paint) ui.claim = ui.paint;
    ui.paint = "";
    picks.clear();
    render();
  });
  $("cap-choice").addEventListener("click", (e) => {
    const button = e.target.closest("button[data-cap]");
    const target = claimTarget();
    if (!button || !target || !canEdit()) return;
    const cap = Number(button.dataset.cap);
    if (cap === capAt(target, ui.stage)) return;
    if (staged()) send({ t: "stageCap", id: target.id, s: ui.stage, cap }, `${target.tag} can now hold ${cap} cities at ${stageUnlock(ui.stage)}.`);
    else send({ t: "cap", id: target.id, cap }, `${target.tag} can now hold ${cap} cities in the full plan.`);
  });
  const bindToggle = (id, key) =>
    $(id).addEventListener("click", (e) => {
      ui[key] = !ui[key];
      e.currentTarget.setAttribute("aria-pressed", String(ui[key]));
      render();
    });
  bindToggle("toggle-labels", "labels");
  bindToggle("toggle-hubs", "hubs");
  bindToggle("toggle-routes", "routes");

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && ui.selected && !document.querySelector("dialog[open]")) select("");
  });
}

// -------------------------------------------------------------------- boot

function onChange(detail) {
  // A record that was open may have gone (alliance removed and so on): keep the form honest.
  render();
  if ($("alliance-dialog").open) syncAllianceDialog();
  const op = detail?.op;
  if (!op) return;
  const colorFor = (id) => allianceOf(plan(), cityOf(plan(), id).planned)?.color;
  if (op.t === "city") ping(op.id, colorFor(op.id));
  else if (op.t === "stage") ping(op.id, allianceOf(plan(), op.holder)?.color);
  else if (op.t === "hub" || op.t === "hubMove" || op.t === "hubAdd") ping(op.id, allianceOf(plan(), hubOf(plan(), op.id)?.holder)?.color);
  else if (op.t === "cities") {
    Object.keys(op.patches)
      .slice(0, 87)
      .forEach((id, i) => setTimeout(() => ping(id, colorFor(id)), i * 18));
  }
}

function bindLayout() {
  // Phones start with the filter bar folded away so the map is on the first screen.
  const wide = window.matchMedia("(min-width: 1021px)");
  const apply = () => ($("toolbar-wrap").open = wide.matches);
  apply();
  wide.addEventListener("change", apply);
}

async function boot() {
  bindLayout();
  buildMap();
  bindMapGestures();
  bindDialogs();
  bindForms();
  bindAlliances();
  bindAdmin();
  bindExport();
  bindStages();
  const guide = initGuide({ $, openDialog, closeDialog });

  store = await createStore();
  store.on("change", onChange);
  store.on("session", render);
  store.on("status", renderChrome);
  // Who is online lives in the header button; the map only marks which territory each has open.
  store.on("presence", () => {
    renderChrome();
    renderWatchers();
  });
  store.on("signedout", () => toast("You have been signed out. Sign in again to open the plan.", true));
  setInterval(() => {
    if (!document.hidden) renderStrip(true);
  }, 6000);
  render();
  await store.start();
  render();
  syncSignIn();

  // For the simulator and for debugging: a stable summary of what this page currently shows.
  window.__planner = {
    store,
    ui,
    snapshot: () => ({ version: store.version ?? null, role: store.session.role, plan: JSON.stringify(store.plan), status: store.status.state, sending: ui.sending }),
    // At the unlock stage on screen, as the map shows it (picks included): who holds a city, and how many an alliance holds.
    heldBy: (id) => holderIn(drafted(), id),
    held: (allianceId) => heldNow(allianceId),
    // The same in the saved plan, and what is picked and not saved yet.
    savedBy: (id) => holderIn(plan(), id),
    picks: () => Object.fromEntries(picks),
    guide,
  };
}

boot().catch((err) => {
  console.error(err);
  $("sync").dataset.state = "offline";
  $("sync-text").textContent = "Could not start";
});
