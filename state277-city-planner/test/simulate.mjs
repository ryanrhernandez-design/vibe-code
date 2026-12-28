// Multi-user soak test. Simulated people (an admin, alliance leaders, people watching) use the
// planner at the same time on phones and desktops, at human pace: they tap territories,
// type notes, pinch to zoom, lose signal, sign in and out, while the admin locks the plan,
// edits the roster, moves cities and changes passcodes under them. A fuzzer throws broken
// requests at the server and a crowd of silent viewers listens for every change.
//
// Every so often everyone pauses and each screen is compared with the server.
//
//   npm run simulate -- --minutes=10 --users=8 --seed=1234
//
// Options: --minutes (run time), --users (2 to 10 browsers), --listeners (silent viewers),
// --seed (replay a run), --speed (2 = people act twice as fast), --check (seconds between
// comparisons), --headed (watch it happen).

import { writeFileSync, appendFileSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { OUT, loadPlaywright, startServer, openPage, snapshot, serverState, waitConverged, api, sleep, pinch, tappable, rng, args } from "./lib.mjs";
import { CITIES, HUB_IDS, STATUSES, PRIORITIES, CITY_BY_ID, HUB_BY_ID, planStats, cityOf, hubsOf, planAt, holderAt, stagesOf, stageTargets, FULL_STAGE } from "../public/core.js";

const { chromium, devices } = loadPlaywright();
const opt = args({ minutes: 3, users: 8, listeners: 12, seed: 0, speed: 1, check: 25, port: 8801, headed: false });
const seed = opt.seed || Math.floor(Math.random() * 1e9);
const master = rng(seed);

// What state leadership has "posted in alliance chat": the simulated people read passcodes from here.
const board = { adminCode: "soak-admin-277", editCode: "", viewCode: "", epoch: 0, lastCodeChange: 0, wrong: [] };

const problems = []; // script errors, console errors, 5xx answers seen by any browser
const anomalies = []; // anything that looks like a bug
const tally = {}; // action -> outcome -> count
const durations = {}; // action -> [ms]
const checkpoints = [];
const timelineFile = path.join(OUT, "simulate-timeline.jsonl");
let server, browser, people, admin, deadline, started;
let fuzzCount = 0;
let listenerOps = 0;

const elapsed = () => {
  const s = Math.floor((Date.now() - started) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function note(who, action, outcome, ms) {
  ((tally[action] ||= {})[outcome] ||= 0), (tally[action][outcome] += 1);
  (durations[action] ||= []).push(ms);
  appendFileSync(timelineFile, `${JSON.stringify({ t: elapsed(), who, action, outcome, ms })}\n`);
}

// Checks that are about signing in itself: a closed plan never explains these away.
const ABOUT_SIGN_IN = new Set(["session", "passcode", "private plan", "sign out", "sign-in log", "checkpoint", "wrong passcode", "reload"]);

async function anomaly(p, action, message) {
  // A new passcode closes the plan on every screen but the admin's, at once. Whatever someone
  // was in the middle of then did not happen, the same as when a tap lands on the sign-in dialog.
  if (p?.page && p.doing && !ABOUT_SIGN_IN.has(action) && board.epoch !== p.epochAtStart) {
    const shut = await p.page.evaluate(() => !!window.__planner.store.access.blocked).catch(() => false);
    if (shut) {
      appendFileSync(timelineFile, `${JSON.stringify({ t: elapsed(), who: p.name, action, outcome: `not counted, the plan closed mid-action: ${String(message).slice(0, 200)}` })}\n`);
      return;
    }
  }
  const n = anomalies.length + 1;
  const entry = { n, at: elapsed(), who: p?.name || "server", device: p?.device || "", action, message: String(message).split("\n")[0].slice(0, 400) };
  anomalies.push(entry);
  console.log(`  !! [${entry.at}] ${entry.who} (${action}): ${entry.message}`);
  if (p?.page) {
    entry.screenshot = `anomaly-${n}-${p.name}.png`;
    await p.page.screenshot({ path: path.join(OUT, entry.screenshot) }).catch(() => {});
  }
}

// ------------------------------------------------------------ pause gate

const gate = {
  paused: false,
  idle: new Set(),
  done: new Set(),
  members: new Set(),
  async pass(who) {
    this.idle.add(who);
    while (this.paused) await sleep(100);
    this.idle.delete(who);
  },
  quiet() {
    for (const m of this.members) if (!this.idle.has(m) && !this.done.has(m)) return false;
    return true;
  },
};

// ------------------------------------------------------------- the cast

const CAST = [
  { name: "Nemo", kind: "admin", alliance: "stry", device: "desktop", viewport: { width: 1440, height: 900 } },
  { name: "Kira", kind: "leader", alliance: "embr", device: "phone", profile: "iPhone 13" },
  { name: "Dax", kind: "leader", alliance: "stry", device: "desktop", viewport: { width: 1280, height: 800 } },
  { name: "Juno", kind: "guest", alliance: "sa03", device: "phone", profile: "iPhone SE" },
  { name: "Mako", kind: "leader", alliance: "nmvm", device: "phone", profile: "Pixel 7" },
  { name: "Vex", kind: "leader", alliance: "sa01", device: "desktop", viewport: { width: 1024, height: 768 } },
  { name: "Bo", kind: "guest", other: "WOLF", device: "phone", profile: "Galaxy S9+" },
  { name: "Ash", kind: "guest", other: "Ash and Friends", device: "desktop", viewport: { width: 1366, height: 768 } },
  { name: "Tess", kind: "leader", alliance: "st3m", device: "tablet", profile: "iPad Mini" },
  { name: "Rook", kind: "leader", alliance: "pyr0", device: "phone", profile: "iPhone 13 Pro Max" },
];

const NOTES = [
  "rally at reset",
  "hold until SA01 arrives",
  "swap with NMVM after week 2",
  "need 3 more rallies",
  "do not hit before 18:00 server time",
  "scout first, shields up",
  "trade for B7?",
  "contested with ST3M, talk to R4",
  "garrison 2 marches overnight",
  "ok per leadership call",
];

async function join(spec, index) {
  const profile = spec.profile ? devices[spec.profile] || devices["iPhone 13"] : null;
  const ctx = await browser.newContext({ ...(profile || { viewport: spec.viewport }), acceptDownloads: true });
  // Measures how long a change takes from the server accepting it to this screen showing it.
  await ctx.addInitScript(() => {
    window.__lat = [];
    let backAt = 0;
    window.addEventListener("online", () => (backAt = Date.now()));
    // Watches for the page jumping under a finger: the map (or the Save button inside an open
    // form) changing place when this person has not touched anything.
    window.__jumps = [];
    // When a record form last switched between editable and read-only (a lock landing or lifting).
    window.__formFlip = -1e9;
    addEventListener("DOMContentLoaded", () => {
      const was = {};
      const look = () => {
        for (const id of ["city-fields", "hub-fields"]) {
          const off = document.getElementById(id)?.disabled;
          if (was[id] !== undefined && was[id] !== off) window.__formFlip = performance.now();
          was[id] = off;
        }
      };
      look();
      const seen = new MutationObserver(look);
      for (const id of ["city-fields", "hub-fields"]) {
        const node = document.getElementById(id);
        if (node) seen.observe(node, { attributes: true, attributeFilter: ["disabled"] });
      }
    });
    let lastAct = 0;
    let last = null;
    for (const type of ["pointerdown", "pointerup", "keydown", "input", "change", "click", "touchend", "toggle", "scroll"]) addEventListener(type, () => (lastAct = performance.now()), true);
    addEventListener("resize", () => (lastAct = performance.now()));
    const watch = () => {
      const frame = document.getElementById("map-frame");
      if (frame && window.__planner) {
        const form = document.getElementById("city-form");
        const save = document.getElementById("save-city");
        const { store, ui } = window.__planner;
        // On phones and tablets the record is a sheet fixed to the bottom of the screen: its close
        // button must stay where it is on the glass for as long as the same record is open.
        const sheet = ui.selected && matchMedia("(max-width: 1020px)").matches;
        const close = sheet ? document.getElementById(form.hidden ? "close-hub" : "close-editor") : null;
        const now = {
          map: Math.round(frame.getBoundingClientRect().top + scrollY),
          save: !form.hidden && save.getClientRects().length ? Math.round(save.getBoundingClientRect().top - form.getBoundingClientRect().top) : null,
          close: close && close.getClientRects().length ? Math.round(close.getBoundingClientRect().top) : null,
          key: `${ui.selected}|${store.session.role}|${innerWidth}x${innerHeight}`,
          // The map must stay put even when the role changes: being signed out by a passcode
          // change is not something this person did.
          mapKey: `${ui.selected}|${innerWidth}x${innerHeight}`,
        };
        if (last && performance.now() > 4000 && performance.now() - lastAct > 2500) {
          const same = now.key === last.key;
          if (now.mapKey === last.mapKey && now.map !== last.map) window.__jumps.push(`the map moved ${now.map - last.map}px${same ? "" : ` when this person went from ${last.key.split("|")[1]} to ${store.session.role}`}`);
          else if (same && now.save !== null && last.save !== null && now.save !== last.save) window.__jumps.push(`the Save button moved ${now.save - last.save}px inside the form`);
          else if (same && now.close !== null && last.close !== null && now.close !== last.close) window.__jumps.push(`the open sheet moved ${now.close - last.close}px on the screen (${ui.selected})`);
        }
        last = now;
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    const timer = setInterval(() => {
      const store = window.__planner?.store;
      if (!store) return;
      clearInterval(timer);
      store.on("change", (d) => {
        // Changes held back while this device had no signal are not a measure of the server.
        if (d?.entry?.at && navigator.onLine && Date.now() - backAt > 4000) window.__lat.push(Date.now() - d.entry.at);
      });
    }, 20);
  });
  const p = { ...spec, ctx, r: rng(seed + 101 * (index + 1)), touch: !!profile, lastTouch: 0, lat: [], actions: 0, epochSeen: 0, temp: [], doing: "" };
  p.page = await openPage(ctx, server.url, spec.name, problems);
  p.page.setDefaultTimeout(8000);
  p.narrow = await p.page.evaluate(() => matchMedia("(max-width: 1020px)").matches);
  p.cdp = p.touch ? await ctx.newCDPSession(p.page) : null;
  return p;
}

// --------------------------------------------------------- reading a page

const state = (p) =>
  p.page.evaluate(() => {
    const { store, ui } = window.__planner;
    return {
      role: store.session.role,
      name: store.session.name,
      status: store.status.state,
      blocked: !!store.access.blocked,
      viewLocked: !!store.access.viewLocked,
      locked: !!store.plan.meta.locked,
      selected: ui.selected,
      paint: ui.paint,
      picks: Object.keys(window.__planner.picks()).length,
      stage: ui.stage,
      playing: ui.playing,
      move: ui.moveMode,
      viewW: ui.view.w,
      dialogs: [...document.querySelectorAll("dialog[open]")].map((d) => d.id),
    };
  });
const planOf = async (p) => JSON.parse((await snapshot(p.page)).plan);
const tokenOf = async (p) => {
  try {
    p.token = await p.page.evaluate(() => window.__planner.store.token);
  } catch {
    /* that page is mid-reload: the token it had still stands */
  }
  return p.token || "";
};
const think = (p, lo = 400, hi = 1800) => sleep(p.r.int(lo, hi) / opt.speed);
const collectLatency = async (p) => p.lat.push(...(await p.page.evaluate(() => window.__lat.splice(0)).catch(() => [])));

// ----------------------------------------------------------- human input

class Covered extends Error {}

/** True if the open form went read-only, or came back from it, within the last `ms`. */
const formFlipped = (p, ms) => p.page.evaluate((span) => performance.now() - window.__formFlip < span, ms).catch(() => false);

/** Scrolls the way a person would: far enough that the thing is clear of the bottom sheet. */
async function bringIntoView(loc) {
  await loc.evaluate((node) => {
    if (node.closest("dialog, #editor") || !matchMedia("(max-width: 1020px)").matches) {
      node.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    const rect = node.getBoundingClientRect();
    const sheet = document.getElementById("editor").classList.contains("open");
    const usable = innerHeight * (sheet ? 0.38 : 1);
    if (rect.top < 8 || rect.bottom > usable - 8) window.scrollTo(0, scrollY + rect.top - Math.min(usable * 0.45, 160));
  });
}

/** A real click or tap at a point inside the target, after checking nothing is lying on top of it. */
async function press(p, target, { what, center = false, scroll = true } = {}) {
  const loc = typeof target === "string" ? p.page.locator(target).first() : target;
  const label = what || (typeof target === "string" ? target : "a control");
  for (let attempt = 0; ; attempt++) {
    if (scroll) await bringIntoView(loc);
    await sleep(p.touch ? 140 : 40);
    const box = await loc.boundingBox();
    if (!box || !box.width) throw new Error(`${label} is not on screen`);
    const fx = center ? 0.5 : 0.3 + p.r.next() * 0.4;
    const fy = center ? 0.5 : 0.3 + p.r.next() * 0.4;
    const x = box.x + box.width * fx;
    const y = box.y + box.height * fy;
    const blocker = await loc.evaluate(
      (node, pt) => {
        const top = document.elementFromPoint(pt[0], pt[1]);
        if (!top) return "the edge of the screen";
        if (node === top || node.contains(top)) return "";
        const label = node.closest("label");
        if (label && label.contains(top)) return "";
        return top.id ? `#${top.id}` : `<${top.tagName.toLowerCase()} class="${top.getAttribute("class") || ""}">`;
      },
      [x, y],
    );
    if (blocker) {
      if (attempt < 3) {
        await sleep(350);
        continue;
      }
      throw new Covered(`${label} is covered by ${blocker}`);
    }
    if (p.touch) {
      // A finger needs time to travel: two taps closer than this read as a double tap.
      const wait = 420 - (Date.now() - p.lastTouch);
      if (wait > 0) await sleep(wait);
      await p.page.touchscreen.tap(x, y);
      p.lastTouch = Date.now();
    } else {
      await p.page.mouse.move(x, y, { steps: p.r.int(3, 9) });
      await sleep(p.r.int(20, 80));
      await p.page.mouse.down();
      await sleep(p.r.int(30, 100));
      await p.page.mouse.up();
    }
    return;
  }
}

/**
 * Types letter by letter and returns what the field holds afterwards. That can be less than
 * was typed: a field that is switched off mid-word (the plan was locked) stops taking keys.
 */
async function typeInto(p, selector, text) {
  const loc = p.page.locator(selector).first();
  await press(p, loc, { what: selector });
  await loc.fill("", { timeout: 2500 });
  await loc.pressSequentially(text, { delay: Math.max(4, p.r.int(12, 45) / opt.speed) });
  const got = await loc.inputValue();
  if (got !== text && (await loc.isEnabled())) throw new Error(`typed "${text}" into ${selector} but it reads "${got}"`);
  return got.trim();
}

/** Picks a dropdown value if that choice is really on offer right now. */
async function choose(p, selector, value) {
  const onOffer = () =>
    p.page.evaluate(
      ([sel, v]) => {
        const el = document.querySelector(sel);
        return !!el && !el.disabled && !el.closest("fieldset:disabled") && el.getClientRects().length > 0 && [...el.options].some((o) => o.value === v);
      },
      [selector, value],
    );
  if (!(await onOffer())) return false;
  try {
    await p.page.selectOption(selector, value, { timeout: 3000 });
  } catch (err) {
    // A lock, a sign-out or a roster change can take the list away between looking and choosing.
    if (!(await onOffer())) return false;
    throw err;
  }
  return true;
}

const toastCount = (p) => p.page.evaluate(() => Number(document.getElementById("toast").dataset.n) || 0);
async function nextToast(p, before, timeout = 7000) {
  try {
    await p.page.waitForFunction((n) => (Number(document.getElementById("toast").dataset.n) || 0) > n, before, { timeout });
  } catch {
    return null;
  }
  return p.page.evaluate(() => {
    const t = document.getElementById("toast");
    return { text: t.textContent, bad: t.classList.contains("bad") };
  });
}

// Messages a person can reasonably get when several people share one plan.
const KNOWN = [
  [/^Saved |^Cleared |^Saved trade hub/, "saved"],
  [/^Nothing changed/, "nothing to save"],
  [/plan is locked/i, "refused: plan locked"],
  [/finalized/i, "refused: finalized"],
  [/No connection/i, "refused: no signal"],
  [/Sign in with a leader passcode|signed out|Only an admin/i, "refused: signed out meanwhile"],
  [/was removed from the map|no longer on the map|hub is already gone/i, "the hub was taken off the map"],
  [/no longer on the roster|already gone/i, "refused: alliance was removed"],
  [/^Signed in|^Signed out/, "session message"],
  [/^Nothing to save/, "nothing to save"],
  [/already has \d+ of \d+ cities|already holds \d+ of \d+ cities|more than its city cap|before lowering its cap/i, "refused: city cap"],
  [/still locked at/i, "refused: level still locked"],
  [/unlock stage (is|was) switched off/i, "refused: stage switched off"],
  [/^Nothing to change/, "nothing to change"],
  [/Save or cancel the cities you picked first/, "refused: picks not saved"],
  [/can now hold \d+ cities/, "city cap saved"],
];
function classify(toast) {
  if (!toast) return null;
  for (const [re, label] of KNOWN) if (re.test(toast.text)) return label;
  return null;
}

async function toolbar(p, open) {
  if (!p.narrow) return;
  const isOpen = await p.page.evaluate(() => document.getElementById("toolbar-wrap").open);
  if (isOpen === open) return;
  await press(p, "#toolbar-wrap > summary", { what: "the filters bar" });
  await sleep(180);
}

async function closeEditor(p) {
  const s = await state(p);
  if (!s.selected) return;
  const how = !p.touch && p.r.chance(0.5) && !s.dialogs.length ? "the Escape key" : "the close button";
  if (how === "the Escape key") await p.page.keyboard.press("Escape");
  else {
    try {
      await press(p, HUB_BY_ID[s.selected] ? "#close-hub" : "#close-editor", { what: "the close button" });
    } catch (err) {
      // An admin can take a hub off the map while its record is open: the sheet is then already shut.
      if (!(HUB_BY_ID[s.selected] && (await hubGone(p, s.selected)))) throw err;
    }
  }
  const closed = await p.page
    .waitForFunction(() => window.__planner.ui.selected === "", null, { timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  if (!closed) {
    const focus = await p.page.evaluate(() => `${document.activeElement?.tagName}#${document.activeElement?.id || ""}`);
    throw new Error(`${how} did not close ${s.selected} (focus was on ${focus}, dialogs: ${(await state(p)).dialogs.join(",") || "none"})`);
  }
  await sleep(p.narrow ? 260 : 60);
}

async function showMap(p) {
  if (!p.narrow) {
    await p.page.evaluate(() => window.scrollTo(0, 0));
    return;
  }
  await p.page.evaluate(() => document.getElementById("map-frame").scrollIntoView({ block: "start" }));
  await sleep(200);
}

async function pickOnMap(p, kind = "city") {
  await showMap(p);
  const ids = await tappable(p.page, kind);
  return ids.length ? p.r.pick(ids) : "";
}

const markerOf = (p, id) => p.page.locator(HUB_BY_ID[id] ? `.hub[data-id="${id}"]` : `.marker[data-id="${id}"]`);

/** True once a hub is off the map, or this page has just been told it was removed. */
const hubGone = (p, id) =>
  p.page.evaluate((hid) => !window.__planner.store.plan.hubs[hid] || document.getElementById("toast").textContent === `Trade hub ${hid} was removed from the map.`, id);

async function openOnMap(p, id) {
  try {
    await press(p, markerOf(p, id), { what: `${id} on the map`, center: true, scroll: false });
  } catch (err) {
    if (HUB_BY_ID[id] && (await hubGone(p, id))) return false; // removed between looking and tapping
    throw err;
  }
  const opened = await p.page
    .waitForFunction((want) => window.__planner.ui.selected === want, id, { timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  if (!opened) {
    const s = await state(p);
    if (HUB_BY_ID[id] && (await hubGone(p, id))) return false;
    // Fine if the map itself changed under the finger (an admin moved the marker, the plan went private).
    if (s.blocked || s.status !== "live") return false;
    throw new Error(`tapped ${id} but ${s.selected || "nothing"} is open (quick assign: ${s.paint || "off"}, move mode: ${s.move}, dialogs: ${s.dialogs.join(",") || "none"})`);
  }
  await sleep(p.narrow ? 480 : 120); // the sheet slides up and the page scrolls
  return true;
}

/** What the open city form shows, and whether it agrees with the plan this page holds. */
const cityForm = (p) =>
  p.page.evaluate(() => {
    const { store, ui } = window.__planner;
    const v = (id) => document.getElementById(id).value;
    const record = { owner: "", planned: "", backup: "", status: "Unassigned", priority: "normal", date: "", notes: "", coords: "", locked: false, ...(store.plan.cities[ui.selected] || {}) };
    // At an unlock stage the alliance field is who holds the city at that stage; the rest is the full plan.
    const staged = ui.stage < 7;
    if (staged && !document.getElementById("city-form").hidden) record.planned = window.__planner.savedBy(ui.selected);
    const shown = { owner: v("city-owner"), planned: v("city-planned"), backup: v("city-backup"), status: v("city-status"), priority: v("city-priority"), date: v("city-date"), notes: v("city-notes"), coords: v("city-coords"), locked: document.getElementById("city-locked").checked };
    // Fields this person has not edited always show the plan, even while they are editing others.
    const differs = Object.keys(shown).filter((k) => !(ui.cityDirty && ui.cityTouched[k]) && shown[k] !== record[k]);
    return {
      id: ui.selected,
      // Read in the same instant as the form, so a lock landing between two reads cannot look like a fault.
      role: store.session.role,
      planLocked: !!store.plan.meta.locked,
      disabled: document.getElementById("city-fields").disabled,
      hint: document.getElementById("form-hint").dataset.kind ? document.getElementById("form-hint").textContent : "",
      actions: !document.getElementById("city-actions").hidden && !document.getElementById("save-city").disabled,
      differs,
      shown,
      stage: ui.stage,
      // A level still locked at the stage on screen has no holder there to choose.
      sealed: document.getElementById("city-planned").disabled && !document.getElementById("city-fields").disabled,
      label: document.getElementById("city-planned-label").textContent,
    };
  });

// ------------------------------------------------- staying signed in

async function settle(p) {
  if (p.offline) {
    await p.ctx.setOffline(false);
    p.offline = false;
  }
  // The sign-in dialog of a closed plan cannot be put away, and is not meant to be.
  const open = (s) => s.dialogs.filter((d) => !(d === "login-dialog" && s.blocked));
  for (let i = 0; i < 4; i++) {
    if (!open(await state(p)).length) break;
    await p.page.keyboard.press("Escape");
    await sleep(150);
  }
  const s = await state(p);
  if (open(s).length) throw new Error(`could not close ${open(s).join(", ")}`);
  if (s.blocked) return; // nothing else is on screen until this person has signed in
  if (s.move) await press(p, "#move-done", { what: "Done (move mode)" });
  if (s.playing) await press(p, "#stage-play", { what: "Stop (the stages were playing)" });
  if (s.paint) {
    if (p.narrow && s.selected) await closeEditor(p);
    // Done, or Cancel if picks are waiting. Already off if a lock or a sign-out got there first.
    if (await p.page.locator("#claim-done").isVisible().catch(() => false)) await press(p, "#claim-done", { what: "Done" }).catch(() => {});
    if ((await state(p)).paint) await choose(p, "#paint", "");
  }
}

/**
 * Signs in through the dialog. A closed plan shows it without being asked; someone watching
 * opens it from their account to add a passcode. No passcode means watching.
 */
async function signIn(p, code, want) {
  p.epochSeen = board.epoch;
  let s = await state(p);
  if (!s.dialogs.includes("login-dialog")) {
    if (s.blocked) await p.page.waitForSelector("#login-dialog[open]", { timeout: 6000 });
    else {
      if (p.narrow && s.selected) await closeEditor(p);
      await p.page.evaluate(() => window.scrollTo(0, 0));
      await press(p, "#account-button", { what: "the account button" });
      if (s.name) await press(p, "#account-code", { what: "Enter a passcode" });
      await p.page.waitForSelector("#login-dialog[open]", { timeout: 4000 });
    }
    s = await state(p);
  }
  if (!code && !s.blocked) throw new Error("asked to sign in without a passcode on a plan that is already open");
  await typeInto(p, "#login-name", p.name);
  // The alliance this person plays for, unless the admin has taken it off the roster meanwhile.
  const listed = p.alliance && (await p.page.evaluate((id) => [...document.getElementById("login-alliance").options].some((o) => o.value === id), p.alliance));
  await choose(p, "#login-alliance", listed ? p.alliance : "__other");
  if (!listed) await typeInto(p, "#login-other", p.other || p.alliance.toUpperCase());
  if (code) await typeInto(p, "#login-code", code);
  else await p.page.fill("#login-code", "");
  await press(p, "#login-submit", { what: "Sign in" });
  const result = await p.page
    .waitForFunction(
      ([w, name]) => {
        const { store } = window.__planner;
        const err = document.getElementById("login-error");
        if (store.session.name === name && store.session.role === w && !store.access.blocked) return "ok";
        return err.hidden ? false : `error: ${err.textContent}`;
      },
      [want, p.name],
      { timeout: 9000 },
    )
    .then((h) => h.jsonValue())
    .catch(() => "no answer");
  if (result === "ok") {
    await p.page.waitForSelector("#login-dialog", { state: "hidden", timeout: 4000 });
    return "signed in";
  }
  if (!(await state(p)).blocked) await p.page.keyboard.press("Escape");
  if (/not right/.test(result)) {
    board.wrong.push(Date.now());
    // Fine if leadership changed the passcode while this person was typing the old one.
    // They are still signed out for that reason, so the next look at who they are must not call it a surprise.
    if (code !== (want === "viewer" ? board.viewCode : want === "admin" ? board.adminCode : board.editCode)) {
      p.epochSeen = -1;
      return "refused: passcode had just changed";
    }
  }
  // The admin made the plan private, or opened it again, while this person was typing.
  if (/private|Enter the passcode/.test(result) && want === "guest") {
    p.epochSeen = -1;
    return "refused: the plan had just gone private";
  }
  throw new Error(`could not sign in as ${want}: ${result}`);
}

/** Everyone signs in before they see the plan, and again whenever they find themselves signed out. */
async function identity(p) {
  const s = await state(p);
  if (p.kind === "guest") {
    if (s.name && !s.blocked) return "";
    if (s.name && s.role !== "guest" && p.epochSeen === board.epoch && !p.signedOutOnPurpose) {
      await anomaly(p, "session", `the plan closed on someone signed in as ${s.role} although no passcode changed`);
    }
    p.signedOutOnPurpose = false;
    if (!s.viewLocked) return signIn(p, "", "guest");
    if (board.viewCode && p.r.chance(0.6)) return signIn(p, board.viewCode, "viewer");
    await think(p, 900, 2200);
    return "waiting outside a private plan";
  }
  const want = p.kind === "admin" ? "admin" : "editor";
  if (s.role === want && s.name && !s.blocked) return "";
  if (p.epochSeen === board.epoch && p.signedInOnce && !p.signedOutOnPurpose) {
    await anomaly(p, "session", `was signed out although no passcode changed (role is now ${s.role})`);
  }
  p.signedOutOnPurpose = false;
  const out = await signIn(p, p.kind === "admin" ? board.adminCode : board.editCode, want);
  p.signedInOnce = true;
  return out;
}

// ------------------------------------------------------------ actions

async function browse(p) {
  const id = await pickOnMap(p, p.r.chance(0.2) ? "hub" : "city");
  if (!id) return "nothing to tap on screen";
  if (!(await openOnMap(p, id))) return "the map changed under the finger";
  if (CITY_BY_ID[id]) {
    let form = await cityForm(p);
    if (form.differs.length) await anomaly(p, "browse", `${id}: the form shows a different ${form.differs.join(", ")} than the plan`);
    const mayEdit = (f) => f.role === "admin" || (f.role === "editor" && !f.planLocked && !f.shown.locked);
    if (form.disabled === mayEdit(form)) {
      // A lock or a sign-out may be landing this very frame: look again once it has been drawn.
      await sleep(300);
      form = await cityForm(p);
    }
    if (form.id === id && form.disabled === mayEdit(form)) await anomaly(p, "browse", `${id}: fields are ${form.disabled ? "off" : "on"} for a ${form.role} (plan locked: ${form.planLocked}, finalized: ${form.shown.locked})`);
    if (form.disabled && form.actions) await anomaly(p, "browse", `${id}: Save is offered on a read-only form`);
  }
  await think(p, 500, 2200);
  if (p.r.chance(0.75)) await closeEditor(p);
  return "looked";
}

async function editCity(p) {
  const id = await pickOnMap(p, "city");
  if (!id) return "nothing to tap on screen";
  if (!(await openOnMap(p, id))) return "the map changed under the finger";
  const form = await cityForm(p);
  if (form.disabled) {
    if (!form.hint) await anomaly(p, "edit city", `${id} is read-only but the form does not say why`);
    await think(p, 300, 900);
    await closeEditor(p);
    return /locked/.test(form.hint) ? "read-only: plan locked" : /Finalized/.test(form.hint) ? "read-only: finalized" : "read-only";
  }
  const wantLabel = form.stage < FULL_STAGE ? `Planned alliance · L${form.stage}` : "Planned alliance";
  if (form.label !== wantLabel) await anomaly(p, "edit city", `${id}: the alliance field is labelled "${form.label}" at stage ${form.stage}`);
  const plan = await planOf(p);
  const ids = plan.alliances.map((a) => a.id);
  const mine = ids.includes(p.alliance) ? p.alliance : p.r.pick(ids);
  const fields = ["planned", "planned", "status", "status", "priority", "notes", "notes", "coords", "date", "owner", "backup"];
  const count = p.r.int(1, 3);
  const touched = {};
  let interrupted = false;
  try {
   for (let i = 0; i < count; i++) {
    const field = p.r.pick(fields);
    if (field in touched) continue;
    if (field === "planned") {
      if (form.sealed) continue; // still locked at the stage on screen: the alliance cannot be chosen there
      const value = p.r.chance(0.8) ? (p.kind === "admin" ? p.r.pick(ids) : mine) : p.r.chance(0.5) ? "" : p.r.pick(ids);
      if (await choose(p, "#city-planned", value)) touched.planned = value;
    } else if (field === "owner" || field === "backup") {
      const value = p.r.chance(0.25) ? "" : p.r.pick(ids);
      if (await choose(p, `#city-${field}`, value)) touched[field] = value;
    } else if (field === "status") {
      const value = p.r.pick(STATUSES);
      if (await choose(p, "#city-status", value)) touched.status = value;
    } else if (field === "priority") {
      const value = p.r.pick(PRIORITIES);
      if (await choose(p, "#city-priority", value)) touched.priority = value;
    } else if (field === "notes") {
      touched.notes = await typeInto(p, "#city-notes", `${p.name}: ${p.r.pick(NOTES)} #${p.r.int(1, 99)}`);
    } else if (field === "coords") {
      touched.coords = await typeInto(p, "#city-coords", `X:${p.r.int(1, 999)} Y:${p.r.int(1, 999)}`);
    } else if (field === "date") {
      touched.date = `2026-12-${String(p.r.int(4, 28)).padStart(2, "0")}`;
      await p.page.fill("#city-date", touched.date, { timeout: 2500 });
    }
    await think(p, 150, 600);
   }
   if (p.kind === "admin" && p.r.chance(0.18)) {
    await press(p, "#city-locked-row", { what: "the Finalized tick box" });
    touched.locked = await p.page.isChecked("#city-locked");
   }
  } catch (err) {
    // The plan can be locked, or this person signed out, in the middle of a keystroke.
    const now = await cityForm(p);
    if (!now.disabled) throw err;
    interrupted = true;
  }
  // Choosing an alliance moves the status along, exactly as the form does it.
  const ready = await cityForm(p);
  if (ready.disabled) {
    // The plan was locked, the city finalized or this person signed out while they were typing.
    if (!ready.hint && (await state(p)).role !== "guest") await anomaly(p, "edit city", `${id} went read-only mid-edit without saying why`);
    // Whatever reached the field before it was switched off must still be there to copy.
    if (touched.notes && !interrupted && ready.shown.notes.trim() !== touched.notes) await anomaly(p, "edit city", `${id}: going read-only threw away the typed notes ("${touched.notes}" became "${ready.shown.notes}")`);
    await closeEditor(p);
    return "went read-only while typing";
  }
  // Fields this person never touched must show the plan, or Save would leave something the form did not show.
  if (ready.differs.length) await anomaly(p, "edit city", `${id}: mid-edit the form shows a different ${ready.differs.join(", ")} than the plan, in fields this person did not touch`);
  const sent = ready.shown;
  const before = await toastCount(p);
  // The plan can be locked in the moment between reading the form and reaching for Save.
  const lockedOut = async () => {
    const now = await cityForm(p);
    if (!now.disabled) return false;
    if (!now.hint && (await state(p)).role !== "guest") await anomaly(p, "edit city", `${id} went read-only mid-edit without saying why`);
    await closeEditor(p);
    return true;
  };
  const reached = Date.now();
  try {
    await press(p, "#save-city", { what: "Save city" });
  } catch (err) {
    if (await lockedOut()) return "went read-only while typing";
    throw err;
  }
  const toast = await nextToast(p, before);
  const outcome = classify(toast);
  if (!toast) {
    const s = await state(p);
    if (s.status !== "live") return `no answer while ${s.status}`;
    if (await lockedOut()) return "went read-only while typing";
    // Save was switched off as the finger came down, and the lock has been lifted again since.
    if (await formFlipped(p, Date.now() - reached + 2000)) {
      await closeEditor(p);
      return "went read-only while typing";
    }
    throw new Error(`${id}: pressed Save and nothing happened`);
  }
  if (!outcome) await anomaly(p, "edit city", `${id}: unexpected message "${toast.text}"`);
  if (outcome === "saved") {
    // The server must now hold what this person saved, unless someone else has changed the city since.
    const truth = (await serverState(server.url, await tokenOf(admin)))?.plan;
    const record = truth?.cities?.[id];
    // Saved at an unlock stage, the alliance is that stage's holder and the full plan keeps its own.
    const now = record && form.stage < FULL_STAGE ? { ...record, planned: holderAt(truth, id, form.stage) } : record;
    if (now && now.by === p.name && (await state(p)).stage === form.stage) {
      const lost = Object.keys(touched).filter((k) => now[k] !== sent[k]);
      if (lost.length) await anomaly(p, "edit city", `${id}: saved, but the server has a different ${lost.join(", ")} (sent ${JSON.stringify(sent[lost[0]])}, has ${JSON.stringify(now[lost[0]])})`);
    }
  }
  await think(p, 300, 1000);
  if (p.r.chance(0.6)) await closeEditor(p);
  return outcome || "unexpected message";
}

/** What the server logged after a moment, to tell "someone else got there first" from a wrong answer. */
async function changesSince(p, at) {
  const { log } = await serverState(server.url, await tokenOf(p)).catch(() => ({ log: [] }));
  return (log || []).filter((e) => e.at > at).length;
}

async function chooseCities(p) {
  const s = await state(p);
  if (s.locked && p.kind !== "admin") return "skipped: plan locked";
  if (p.narrow && s.selected) await closeEditor(p);
  const plan = await planOf(p);
  const bar = await p.page.evaluate(() => {
    const { store, ui } = window.__planner;
    return { claim: ui.claim, value: document.getElementById("paint").value, mine: store.session.alliance, canEdit: store.canEdit, actions: !document.getElementById("claim-actions").hidden };
  });
  if (!bar.canEdit) return "choosing cities not on offer";
  const own = plan.alliances.some((a) => a.id === bar.mine);
  // Until someone picks otherwise, the list is on the alliance they signed in with.
  if (bar.claim === null && own && bar.value !== bar.mine) await anomaly(p, "choose cities", `the list starts on "${bar.value}", this person signed in for ${bar.mine}`);
  const choice = p.r.chance(0.12) ? "__clear" : own && p.r.chance(0.75) ? bar.mine : p.r.pick(plan.alliances).id;
  // The button starts choosing for whoever the list shows; picking someone else in the list starts it too.
  if (bar.value === choice && bar.actions) {
    await showMap(p);
    await press(p, "#claim-start", { what: "Choose cities" }).catch(() => {});
  } else if (!(await choose(p, "#paint", choice))) return "choosing cities not on offer";
  let added = 0;
  let removed = 0;
  let refused = 0;
  let outcome = "";
  try {
    const armedNow = await p.page.evaluate(() => ({
      paint: window.__planner.ui.paint,
      chip: !document.getElementById("chip-assign").hidden,
      done: !document.getElementById("claim-done").hidden,
      save: !document.getElementById("claim-save").hidden,
      saveOff: document.getElementById("claim-save").disabled,
    }));
    if (!armedNow.paint) return "switched off by a lock";
    if (!armedNow.chip) await anomaly(p, "choose cities", "nothing on screen says choosing is on");
    if (!armedNow.done) await anomaly(p, "choose cities", "there is no Done button while choosing");
    if (!armedNow.save) await anomaly(p, "choose cities", "there is no Save button while choosing");
    else if (!armedNow.saveOff && !(await state(p)).picks) await anomaly(p, "choose cities", "Save is live with nothing picked");
    const taps = p.r.int(2, 5);
    let again = "";
    for (let i = 0; i < taps; i++) {
      // Now and then tap the city just picked a second time: that takes it off again.
      const id = again || (await pickOnMap(p, "city"));
      if (!id) break;
      if (again) await sleep(750); // a second tap within 600 ms is read as a double tap and ignored
      again = "";
      // A tap picks the city for whoever is being chosen for, at the stage on screen. Nothing is sent yet.
      const t0 = Date.now();
      const was = await p.page.evaluate((cid) => ({ shown: window.__planner.heldBy(cid), n: Number(document.getElementById("toast").dataset.n) || 0, stage: window.__planner.ui.stage, version: window.__planner.store.version }), id);
      const want = choice === "__clear" || was.shown === choice ? "" : choice;
      if (choice === "__clear" && !was.shown) continue; // nothing to clear, and the app does nothing
      await press(p, markerOf(p, id), { what: `${id} on the map`, center: true, scroll: false });
      const result = await p.page
        .waitForFunction(
          ([cid, shown0, n0, stage0]) => {
            const { ui } = window.__planner;
            const t = document.getElementById("toast");
            if ((Number(t.dataset.n) || 0) > n0) return { said: t.textContent };
            if (ui.stage !== stage0 || !ui.paint) return { off: true };
            if (window.__planner.heldBy(cid) !== shown0) return { shown: window.__planner.heldBy(cid), version: window.__planner.store.version };
            return false;
          },
          [id, was.shown, was.n, was.stage],
          { timeout: 6000 },
        )
        .then((h) => h.jsonValue())
        .catch(() => null);
      if (!result) {
        if ((await state(p)).status === "live") await anomaly(p, "choose cities", `${id}: tapped and nothing happened`);
      } else if (result.off) {
        break; // the plan was locked under them
      } else if (result.said !== undefined) {
        refused += 1;
        if (!classify({ text: result.said })) await anomaly(p, "choose cities", `${id}: unexpected message "${result.said}"`);
      } else {
        // Someone else's change to the same city can land between the look and the tap.
        if (result.shown !== want && result.version === was.version && (await changesSince(p, t0 - 400)) < 1) {
          await anomaly(p, "choose cities", `${id} was ${was.shown || "open"}, one tap for ${choice} left it ${result.shown || "open"}`);
        }
        if (result.shown === choice && choice !== "__clear") {
          added += 1;
          if (p.r.chance(0.25)) again = id;
        } else removed += 1;
      }
      await think(p, 500, 1000);
    }
    const look = await p.page.evaluate(() => {
      const n = document.getElementById("claim-count");
      const { store, ui } = window.__planner;
      const a = store.plan.alliances.find((x) => x.id === ui.paint);
      const picks = Object.keys(window.__planner.picks());
      const save = document.getElementById("claim-save");
      return {
        on: !!ui.paint,
        bar: a ? { shown: `${n.dataset.have}/${n.dataset.cap}`, want: `${window.__planner.held(a.id)}/${(() => { const set = ui.stage < 7 ? a.caps?.[ui.stage] : a.cap; return [6, 7, 8].includes(set) ? set : 6; })()}` } : null,
        picks,
        outlined: [...document.querySelectorAll(".marker.picked")].map((m) => m.dataset.id).sort().join(","),
        save: save.textContent.trim(),
        saveOff: save.disabled,
        second: document.getElementById("claim-done").textContent.trim(),
      };
    });
    if (look.on) {
      if (look.bar && look.bar.shown !== look.bar.want) await anomaly(p, "choose cities", `the bar counts ${look.bar.shown}, this screen says ${look.bar.want}`);
      if (look.outlined !== [...look.picks].sort().join(",")) await anomaly(p, "choose cities", `picked ${look.picks.join(",") || "nothing"}, the map outlines ${look.outlined || "nothing"}`);
      const n = look.picks.length;
      const wantSave = n ? `Save ${n} ${n === 1 ? "city" : "cities"}` : "Save";
      if (look.save !== wantSave || look.saveOff !== !n) await anomaly(p, "choose cities", `with ${n} picked, Save reads "${look.save}"${look.saveOff ? " and is switched off" : ""}`);
      if (look.second !== (n ? "Cancel" : "Done")) await anomaly(p, "choose cities", `with ${n} picked, the second button reads "${look.second}"`);
      if (n && p.r.chance(0.8)) {
        // Save: every pick goes in together, or the server says why not and none does.
        const wanted = await p.page.evaluate(() => window.__planner.picks());
        const before = await toastCount(p);
        const t0 = Date.now();
        await showMap(p);
        await press(p, "#claim-save", { what: "Save" });
        const toast = await nextToast(p, before);
        const said = classify(toast);
        if (said === "saved") {
          const left = await p.page.evaluate((ids) => ({ picks: Object.keys(window.__planner.picks()).length, saved: Object.fromEntries(ids.map((id) => [id, window.__planner.savedBy(id)])), stage: window.__planner.ui.stage }), Object.keys(wanted));
          if (left.picks) await anomaly(p, "choose cities", `after Save ${left.picks} picks are still waiting`);
          const wrong = Object.keys(wanted).filter((id) => left.saved[id] !== wanted[id]);
          if (wrong.length) {
            const { log } = await serverState(server.url, await tokenOf(p)).catch(() => ({ log: [] }));
            const others = (log || []).filter((e) => e.at >= t0 - 400 && e.by !== p.name).length;
            if (!others) await anomaly(p, "choose cities", `saved, but ${wrong.map((id) => `${id} is ${left.saved[id] || "open"} not ${wanted[id] || "open"}`).join(", ")}`);
          }
          outcome = `saved ${n}`;
        } else if (said) {
          outcome = `save ${said}`;
          const still = (await state(p)).picks;
          // A refusal leaves the picks for the person to put right, unless the plan closed or locked meanwhile.
          if (!still && (await state(p)).paint) {
            const { log } = await serverState(server.url, await tokenOf(p)).catch(() => ({ log: [] }));
            if (!(log || []).some((e) => e.at >= t0 - 400 && e.by !== p.name)) await anomaly(p, "choose cities", `Save was refused ("${toast.text}") and the picks are gone`);
          }
        } else if ((await state(p)).status === "live" && (await state(p)).paint) {
          await anomaly(p, "choose cities", `Save said "${toast?.text || "nothing"}"`);
          outcome = "save: unexpected message";
        }
      } else if (n) {
        // Cancel: the picks are dropped and nothing of them reaches the plan.
        const read = (ids) => ({ picks: Object.keys(window.__planner.picks()).length, paint: window.__planner.ui.paint, saved: ids.map((id) => window.__planner.savedBy(id)).join("|"), version: window.__planner.store.version });
        const before = await p.page.evaluate(read, look.picks);
        await press(p, "#claim-done", { what: "Cancel" }).catch(() => {});
        await sleep(200);
        const after = await p.page.evaluate(read, look.picks);
        if (after.picks || after.paint) await anomaly(p, "choose cities", "Cancel left choosing on");
        if (after.saved !== before.saved && after.version === before.version) await anomaly(p, "choose cities", "Cancel changed the plan");
        outcome = "cancelled";
      }
    }
  } finally {
    const after = await state(p);
    if (after.selected) await closeEditor(p).catch(() => {});
    if (after.paint) {
      // A lock or a passcode change can land right here: the app has then switched choosing
      // off itself and the button is gone, so there is nothing left to do.
      const done = p.page.locator("#claim-done");
      if (await done.isVisible().catch(() => false)) await press(p, "#claim-done", { what: "Done" }).catch(() => {});
      if ((await state(p)).paint) await choose(p, "#paint", "");
    }
  }
  return `picked ${added}, took off ${removed}${refused ? `, refused ${refused}` : ""}${outcome ? `, ${outcome}` : ""}`;
}

async function cityCap(p, retried = false) {
  const s = await state(p);
  if (s.locked && p.kind !== "admin") return "skipped: plan locked";
  if (p.narrow && s.selected) await closeEditor(p);
  const cap = p.r.pick([6, 7, 7, 8, 8]);
  const target = await p.page.evaluate(() => {
    const { store, ui } = window.__planner;
    const shown = document.getElementById("paint").value;
    const id = shown && shown !== "__clear" ? shown : store.session.alliance;
    const a = store.plan.alliances.find((x) => x.id === id);
    // All and each unlock stage keep their own cap: the buttons are for the stage on screen.
    const set = a && ui.stage < 7 ? a.caps?.[ui.stage] : a?.cap;
    return a ? { id: a.id, tag: a.tag, cap: [6, 7, 8].includes(set) ? set : 6, label: document.getElementById("cap-label").textContent, stage: ui.stage } : null;
  });
  if (!target) {
    // An admin has no alliance of their own: they pick one in the list first.
    const plan = await planOf(p);
    if (retried || !plan.alliances.length || !(await choose(p, "#paint", p.r.pick(plan.alliances).id))) return "no alliance to set a cap for";
    try {
      return await cityCap(p, true);
    } finally {
      if ((await state(p)).paint) await choose(p, "#paint", "");
    }
  }
  const where = target.stage < 7 ? `L${target.stage}` : "All";
  if (!target.label.includes(target.tag) || !target.label.endsWith(where)) await anomaly(p, "city cap", `the cap is labelled "${target.label}", it is ${target.tag}'s at ${where}`);
  const button = `#cap-choice [data-cap="${cap}"]`;
  if (await p.page.locator(button).isDisabled().catch(() => true)) return "city cap not on offer";
  const before = await toastCount(p);
  await press(p, button, { what: `city cap ${cap}` });
  if (cap === target.cap) {
    // Pressing the cap an alliance already has changes nothing, and says nothing.
    await sleep(500);
    return `${target.tag} cap ${cap} (${where}): already set`;
  }
  const toast = await nextToast(p, before);
  const outcome = classify(toast);
  if (!outcome) {
    if ((await state(p)).status === "live") await anomaly(p, "city cap", `setting ${target.tag}'s cap to ${cap} said "${toast?.text || "nothing"}"`);
    return "unexpected message";
  }
  if (outcome === "city cap saved") {
    const pressed = await p.page
      .waitForFunction((sel) => document.querySelector(sel)?.getAttribute("aria-pressed") === "true", button, { timeout: 4000 })
      .then(() => true)
      .catch(() => false);
    // Someone else can set the same alliance's cap a moment later; only a lone change must show.
    if (!pressed && (await changesSince(p, Date.now() - 6000)) < 2) await anomaly(p, "city cap", `${cap} was saved for ${target.tag} but the button is not lit`);
  }
  return `${target.tag} cap ${cap} (${where}): ${outcome}`;
}

async function editHub(p) {
  const id = await pickOnMap(p, "hub");
  if (!id) return "no trade hub on screen";
  if (!(await openOnMap(p, id))) return "the map changed under the finger";
  const disabled = await p.page.evaluate(() => document.getElementById("hub-fields").disabled);
  if (disabled) {
    await think(p, 300, 900);
    await closeEditor(p);
    return "read-only";
  }
  const removed = "the hub was taken off the map meanwhile";
  const plan = await planOf(p);
  const ids = plan.alliances.map((a) => a.id);
  const holder = p.r.chance(0.2) ? "" : ids.includes(p.alliance) ? p.alliance : p.r.pick(ids);
  // The plan can be locked at any moment: mid-word, or between the last key and Save.
  const lockedOut = async () => {
    if (!(await p.page.evaluate(() => document.getElementById("hub-fields").disabled))) return false;
    await closeEditor(p);
    return true;
  };
  const before = await toastCount(p);
  const reached = Date.now();
  try {
    await choose(p, "#hub-holder", holder);
    if (p.r.chance(0.5)) await typeInto(p, "#hub-coords", `X:${p.r.int(1, 999)} Y:${p.r.int(1, 999)}`);
    if (p.r.chance(0.4)) await typeInto(p, "#hub-notes", `${p.name}: ${p.r.pick(NOTES)}`);
    if (await hubGone(p, id)) return removed;
    if (await lockedOut()) return "went read-only while typing";
    await press(p, "#save-hub", { what: "Save hub" });
  } catch (err) {
    if (await hubGone(p, id)) return removed;
    if (await lockedOut()) return "went read-only while typing";
    throw err;
  }
  const toast = await nextToast(p, before);
  const outcome = classify(toast);
  if (await hubGone(p, id)) return removed;
  if (!toast) {
    const s = await state(p);
    if (s.status !== "live") return `no answer while ${s.status}`;
    if (await lockedOut()) return "went read-only while typing";
    if (await formFlipped(p, Date.now() - reached + 2000)) {
      await closeEditor(p);
      return "went read-only while typing";
    }
    throw new Error(`${id}: pressed Save hub and nothing happened`);
  }
  if (!outcome) await anomaly(p, "edit hub", `${id}: unexpected message "${toast.text}"`);
  await think(p, 200, 800);
  await closeEditor(p);
  return outcome || "unexpected message";
}

async function filters(p) {
  const s = await state(p);
  if (p.narrow && s.selected) await closeEditor(p);
  const plan = await planOf(p);
  await toolbar(p, true);
  const changed = [];
  try {
    const pickFilter = p.r.pick(["alliance", "level", "status", "color"]);
    if (pickFilter === "alliance") {
      const id = p.r.chance(0.2) ? "__none" : p.r.pick(plan.alliances).id;
      const chip = `#legend [data-alliance="${id}"]`;
      if (id !== "__none" && p.r.chance(0.5) && (await p.page.locator(chip).count())) {
        // The strip under the map does the same with one tap.
        changed.push("#filter-alliance");
        await press(p, chip, { what: "an alliance in the strip under the map" });
        const on = await p.page.evaluate((a) => {
          const el = document.querySelector(`#legend [data-alliance="${a}"]`);
          return !el || (window.__planner.ui.filters.alliance === a && el.getAttribute("aria-pressed") === "true"); // gone: the roster changed meanwhile
        }, id);
        if (!on) await anomaly(p, "filters", "a tap on an alliance in the strip under the map did not pick it out");
      } else if (await choose(p, "#filter-alliance", id)) changed.push("#filter-alliance");
    }
    if (pickFilter === "level" && (await choose(p, "#filter-level", String(p.r.int(1, 7))))) changed.push("#filter-level");
    if (pickFilter === "status" && (await choose(p, "#filter-status", p.r.pick(STATUSES)))) changed.push("#filter-status");
    if (pickFilter === "color" && (await choose(p, "#color-by", "owner"))) changed.push("#color-by");
    // The map must dim exactly the cities the filter leaves out.
    const seen = await p.page.evaluate(async () => {
      const core = await import("/core.js");
      const { store, ui } = window.__planner;
      let want = 0;
      const seenPlan = core.planAt(store.plan, ui.stage);
      for (const c of core.CITIES) {
        const r = core.cityOf(seenPlan, c.id);
        const shown = ui.colorBy === "owner" ? r.owner : r.planned;
        const f = ui.filters;
        if (f.alliance === "__none" ? shown : f.alliance && shown !== f.alliance) continue;
        if (f.level && String(c.level) !== f.level) continue;
        if (f.status && r.status !== f.status) continue;
        want += 1;
      }
      return { want, got: document.querySelectorAll(".marker:not(.dim)").length };
    });
    if (seen.want !== seen.got) await anomaly(p, "filters", `the filter should leave ${seen.want} cities lit, the map shows ${seen.got}`);
    await think(p, 600, 2000);
    for (const layer of ["labels", "hubs", "routes"]) {
      if (!p.r.chance(0.35)) continue;
      await press(p, `#toggle-${layer}`, { what: `the ${layer} switch` });
      const off = await p.page.evaluate((name) => document.getElementById("map").classList.contains(`no-${name}`), layer);
      if (!off) await anomaly(p, "filters", `switching ${layer} off did not hide them`);
      await think(p, 300, 900);
      await press(p, `#toggle-${layer}`, { what: `the ${layer} switch` });
    }
  } finally {
    for (const sel of changed) await p.page.selectOption(sel, sel === "#color-by" ? "planned" : "").catch(() => {});
    await toolbar(p, false).catch(() => {});
  }
  return "filtered";
}

async function zoom(p) {
  const s = await state(p);
  if (p.narrow && s.selected) await closeEditor(p);
  await showMap(p);
  const box = await p.page.locator("#map-stage").boundingBox();
  const vp = p.page.viewportSize();
  const top = Math.max(box.y, 0) + 20;
  const bottom = Math.min(box.y + box.height, vp.height) - 20;
  if (bottom - top < 80) return "map not on screen";
  const center = { x: box.x + box.width * (0.35 + p.r.next() * 0.3), y: top + (bottom - top) * (0.35 + p.r.next() * 0.3) };
  const openBefore = (await state(p)).selected;
  if (p.touch) {
    await sleep(Math.max(0, 420 - (Date.now() - p.lastTouch)));
    await pinch(p.page, p.cdp, center, 70, p.r.int(170, 260));
    p.lastTouch = Date.now();
    const w = (await state(p)).viewW;
    if (!(w < 990)) await anomaly(p, "zoom", `a two-finger pinch did not zoom the map (view width ${w})`);
    await think(p, 400, 1000);
    await p.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: center.x, y: center.y, id: 1 }] });
    for (let i = 1; i <= 6; i++) {
      await p.cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: center.x - i * 9, y: center.y - i * 5, id: 1 }] });
      await sleep(16);
    }
    await p.cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    p.lastTouch = Date.now();
    if ((await state(p)).selected !== openBefore) await anomaly(p, "zoom", "dragging the map opened a city by accident");
  } else {
    const clicks = p.r.int(1, 3);
    for (let i = 0; i < clicks; i++) await press(p, "#zoom-in", { what: "zoom in" });
    const w = (await state(p)).viewW;
    if (!(w < 990)) await anomaly(p, "zoom", `the + button did not zoom the map (view width ${w})`);
    await p.page.mouse.move(center.x, center.y, { steps: 4 });
    await p.page.mouse.down();
    await p.page.mouse.move(center.x - 90, center.y - 50, { steps: 8 });
    await p.page.mouse.up();
    if ((await state(p)).selected !== openBefore) await anomaly(p, "zoom", "dragging the map opened a city by accident");
    if (p.r.chance(0.5)) {
      await p.page.keyboard.down("Control");
      await p.page.mouse.wheel(0, -160);
      await p.page.keyboard.up("Control");
    }
  }
  await think(p, 500, 1500);
  if (p.r.chance(0.4)) {
    // People read a city while zoomed in.
    const ids = await tappable(p.page, "city");
    if (ids.length && (await openOnMap(p, p.r.pick(ids)))) {
      await think(p, 400, 1200);
      await closeEditor(p);
      await showMap(p);
    }
  }
  await press(p, "#zoom-reset", { what: "Fit" });
  await sleep(120);
  const w = (await state(p)).viewW;
  if (w !== 1000) await anomaly(p, "zoom", `Fit did not show the whole map again (view width ${w})`);
  return "zoomed";
}

async function whoIsOnline(p) {
  const s = await state(p);
  if (p.narrow && s.selected) await closeEditor(p);
  await p.page.evaluate(() => window.scrollTo(0, 0));
  if (await p.page.locator("#presence-button").isHidden()) return "no online counter yet";
  await press(p, "#presence-button", { what: "the online counter" });
  await p.page.waitForSelector("#presence-dialog[open]", { timeout: 4000 });
  const rows = await p.page.locator("#presence-list li").count();
  if (!rows) await anomaly(p, "who is online", "the list of people online is empty");
  await think(p, 600, 1800);
  await press(p, "#presence-dialog [data-close]", { what: "close" });
  return "checked";
}

async function useGuide(p) {
  const s = await state(p);
  if (p.narrow && s.selected) await closeEditor(p);
  await p.page.evaluate(() => window.scrollTo(0, 0));
  await press(p, "#open-guide", { what: "the Guide button" });
  await p.page.waitForSelector("#guide-dialog[open]", { timeout: 4000 });
  await think(p, 500, 1600);
  const what = p.r.weighted([
    [5, "show"],
    [2, "read"],
  ]);
  if (what === "read") {
    await press(p, "#guide-dialog [data-close]", { what: "close" });
    return "read it";
  }
  const spots = await p.page.evaluate(() => [...document.querySelectorAll("#guide-dialog .guide-show")].map((b) => b.dataset.spot));
  const spot = p.r.pick(spots);
  await press(p, `#guide-dialog .guide-show[data-spot="${spot}"]`, { what: `Show me (${spot})` });
  await p.page.waitForFunction(() => !document.getElementById("guide-dialog").open, null, { timeout: 4000 });
  await sleep(900); // the page scrolls to the control
  const hit = await p.page.evaluate(() => {
    const marked = [...document.querySelectorAll(".spot")];
    const box = marked[0]?.getBoundingClientRect();
    return {
      count: marked.length,
      id: marked[0]?.id || "",
      inView: !!box && box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight,
      selected: window.__planner.ui.selected,
    };
  });
  // Someone else's change can redraw the page, but the outline is on controls that are never rebuilt.
  if (hit.count !== 1) await anomaly(p, "guide", `Show me (${spot}) outlined ${hit.count} things`);
  else if (!hit.inView) await anomaly(p, "guide", `Show me (${spot}) outlined #${hit.id}, which is off the screen`);
  if (hit.selected !== (p.narrow ? "" : s.selected)) await anomaly(p, "guide", `Show me (${spot}) changed which record is open`);
  await think(p, 400, 1200);
  return `was shown ${hit.id || spot}`;
}

async function signOutAndIn(p) {
  const s = await state(p);
  if (p.narrow && s.selected) await closeEditor(p);
  await p.page.evaluate(() => window.scrollTo(0, 0));
  await press(p, "#account-button", { what: "the account button" });
  await p.page.waitForSelector("#account-dialog[open]", { timeout: 4000 });
  await think(p, 300, 800);
  await press(p, "#sign-out", { what: "Sign out" });
  p.signedOutOnPurpose = true;
  await p.page.waitForFunction(() => !window.__planner.store.session.name, null, { timeout: 6000 });
  const shut = await p.page
    .waitForFunction(() => window.__planner.store.access.blocked && window.__planner.store.version === -1 && document.getElementById("login-dialog").open, null, { timeout: 6000 })
    .then(() => true)
    .catch(() => false);
  if (!shut) await anomaly(p, "sign out", "the plan stayed on screen after signing out");
  await think(p, 800, 2500);
  return "signed out";
}

async function loseSignal(p) {
  const canEdit = ["editor", "admin"].includes((await state(p)).role);
  let typed = "";
  let id = "";
  p.offline = true;
  await p.ctx.setOffline(true);
  try {
    await p.page.waitForFunction(() => window.__planner.store.status.state === "offline", null, { timeout: 12000 }).catch(async () => {
      await anomaly(p, "lose signal", "the page never noticed it was offline");
    });
    if (canEdit && p.r.chance(0.7)) {
      id = await pickOnMap(p, "city");
      if (id && (await openOnMap(p, id))) {
        if (!(await cityForm(p)).disabled) {
          typed = `${p.name}: typed with no signal #${p.r.int(1, 999)}`;
          await typeInto(p, "#city-notes", typed);
          const before = await toastCount(p);
          await press(p, "#save-city", { what: "Save city" });
          const toast = await nextToast(p, before);
          if (!toast || !/No connection/.test(toast.text)) await anomaly(p, "lose signal", `saving offline said "${toast?.text || "nothing"}" instead of explaining there is no connection`);
          if ((await p.page.inputValue("#city-notes")) !== typed) await anomaly(p, "lose signal", "the failed save threw away what was typed");
        } else typed = "";
      }
    }
    await think(p, 1500, 4500);
  } finally {
    await p.ctx.setOffline(false);
    p.offline = false;
  }
  const back = await p.page
    .waitForFunction(() => ["live", "locked"].includes(window.__planner.store.status.state), null, { timeout: 25000 })
    .then(() => true)
    .catch(() => false);
  if (!back) await anomaly(p, "lose signal", `did not reconnect after the signal came back (status ${(await state(p)).status})`);
  if (typed && back) {
    const form = await cityForm(p);
    if (form.id === id && !form.disabled) {
      const before = await toastCount(p);
      await press(p, "#save-city", { what: "Save city" });
      const toast = await nextToast(p, before);
      if (toast && !classify(toast)) await anomaly(p, "lose signal", `retrying the save said "${toast.text}"`);
    }
  }
  if ((await state(p)).selected) await closeEditor(p);
  return typed ? "lost signal while editing" : "lost signal";
}

async function reload(p) {
  await collectLatency(p);
  const before = await state(p);
  const epoch = board.epoch;
  await p.page.reload({ waitUntil: "load" });
  await p.page.waitForFunction(() => window.__planner && window.__planner.store.status.state !== "loading", null, { timeout: 20000 });
  const after = await state(p);
  if (before.name && (after.role !== before.role || after.name !== before.name) && epoch === board.epoch && board.epoch === p.epochSeen) {
    await anomaly(p, "reload", `reloading the page lost the session (was ${before.name} as ${before.role}, now ${after.name || "nobody"} as ${after.role})`);
  }
  return "reloaded";
}

async function saveImage(p) {
  const s = await state(p);
  if (p.narrow && s.selected) await closeEditor(p);
  await toolbar(p, true);
  try {
    const [download] = await Promise.all([p.page.waitForEvent("download", { timeout: 20000 }), press(p, "#export-png", { what: "Save image" })]);
    const file = path.join(OUT, `sim-image-${p.name}.png`);
    await download.saveAs(file);
    const bytes = readFileSync(file);
    if (bytes.subarray(1, 4).toString() !== "PNG" || bytes.length < 50000) await anomaly(p, "save image", `the saved image is not a usable PNG (${bytes.length} bytes)`);
  } finally {
    await toolbar(p, false).catch(() => {});
  }
  return "saved an image";
}

async function wrongPasscode(p) {
  const s = await state(p);
  if (s.role !== "guest" || !s.name || s.blocked) return "skipped";
  if (board.wrong.filter((t) => Date.now() - t < 600000).length >= 2) return "skipped";
  board.wrong.push(Date.now());
  if (p.narrow && s.selected) await closeEditor(p);
  await p.page.evaluate(() => window.scrollTo(0, 0));
  await press(p, "#account-button", { what: "the account button" });
  await press(p, "#account-code", { what: "Enter a passcode" });
  await p.page.waitForSelector("#login-dialog[open]", { timeout: 4000 });
  if ((await p.page.inputValue("#login-name")) !== p.name) await anomaly(p, "wrong passcode", "the dialog forgot the name of someone already watching");
  await press(p, "#login-submit", { what: "Sign in" });
  await p.page.waitForSelector("#login-error:not([hidden])", { timeout: 6000 });
  if (!/Enter the passcode/.test(await p.page.textContent("#login-error"))) await anomaly(p, "wrong passcode", "asking to edit with no passcode typed was not refused on the spot");
  await typeInto(p, "#login-code", p.r.pick(["letmein", "277277", "password"]));
  await press(p, "#login-submit", { what: "Sign in" });
  await p.page.waitForFunction(() => /not right|Too many|private/.test(document.getElementById("login-error").textContent), null, { timeout: 6000 }).catch(() => {});
  const text = await p.page.textContent("#login-error");
  const now = await state(p);
  // The admin can change a passcode at the same moment, which closes the plan on this screen too.
  if (!now.blocked) {
    if (!/not right/.test(text)) await anomaly(p, "wrong passcode", `a wrong passcode answered "${text}"`);
    if (now.role !== "guest") await anomaly(p, "wrong passcode", "a wrong passcode signed someone in");
    await think(p, 400, 1000);
    await press(p, "#login-close", { what: "close" });
  }
  return "refused as it should be";
}

// ------------------------------------------------------- admin actions

async function openAdminPanel(p) {
  if ((await state(p)).selected && p.narrow) await closeEditor(p);
  await toolbar(p, true);
  await press(p, "#open-admin", { what: "Admin" });
  await p.page.waitForSelector("#admin-dialog[open]", { timeout: 4000 });
  await p.page.waitForFunction(() => document.getElementById("admin-edit-code").value !== "", null, { timeout: 5000 });
}
const closeAdminPanel = async (p) => {
  if ((await state(p)).dialogs.includes("admin-dialog")) await press(p, "#admin-dialog [data-close]", { what: "close" });
};

async function setPlanLock(p, on) {
  await openAdminPanel(p);
  if ((await p.page.isChecked("#admin-locked")) !== on) await press(p, "#admin-locked", { what: "the lock tick box" });
  const before = await toastCount(p);
  await press(p, "#save-meta", { what: "Save plan settings" });
  const toast = await nextToast(p, before);
  if (!toast || !/Plan settings saved/.test(toast.text)) await anomaly(p, "lock plan", `saving plan settings said "${toast?.text || "nothing"}"`);
  await closeAdminPanel(p);
}

async function lockPlan(p) {
  try {
    await setPlanLock(p, true);
    await think(p, 3500, 8000); // leaders run into the lock meanwhile
    await setPlanLock(p, false);
  } finally {
    // Never leave the plan locked, whatever went wrong above.
    const locked = (await serverState(server.url, await tokenOf(p)))?.plan?.meta?.locked;
    if (locked) {
      await api(server.url, "/api/op", { method: "POST", token: await tokenOf(p), body: { op: { t: "meta", patch: { locked: false } } } });
      await anomaly(p, "lock plan", "the plan was still locked after the admin unlocked it");
    }
  }
  return "locked, then unlocked";
}

async function roster(p) {
  await press(p, "#manage-alliances", { what: "Manage alliances" });
  await p.page.waitForSelector("#alliance-dialog[open]", { timeout: 4000 });
  let did = "";
  try {
    const plan = await planOf(p);
    const what = p.r.weighted([
      [3, "colour"],
      [3, "power"],
      [2, "corner"],
      [3, "add"],
      [p.temp.length ? 4 : 0, "remove"],
    ]);
    const row = (id) => `.alliance-item[data-alliance="${id}"]`;
    const waitFor = (fn, arg) => p.page.waitForFunction(fn, arg, { timeout: 6000 });
    if (what === "colour") {
      const a = p.r.pick(plan.alliances.filter((x) => x.id !== "stry")); // Starry stays royal navy blue
      const hex = `#${[0, 0, 0].map(() => p.r.int(40, 230).toString(16).padStart(2, "0")).join("")}`;
      await p.page.locator(`${row(a.id)} input[type="color"]`).fill(hex);
      await waitFor(([id, c]) => window.__planner.store.plan.alliances.find((x) => x.id === id)?.color === c, [a.id, hex]);
      did = "recoloured an alliance";
    } else if (what === "power") {
      const a = p.r.pick(plan.alliances);
      const power = p.r.int(10_000, 40_000) * 1_000_000;
      const input = p.page.locator(`${row(a.id)} .alliance-row2 input`);
      await press(p, input, { what: "the power box" });
      await input.fill("");
      await input.pressSequentially(power.toLocaleString("en-US"), { delay: 12 });
      await p.page.keyboard.press("Tab");
      await waitFor(([id, n]) => window.__planner.store.plan.alliances.find((x) => x.id === id)?.power === n, [a.id, power]);
      did = "updated power";
    } else if (what === "corner") {
      // Hand one starting corner to another alliance, then give it back.
      const holder = p.r.pick(plan.alliances.filter((x) => x.corner));
      const other = p.r.pick(plan.alliances.filter((x) => !x.corner));
      if (holder && other) {
        await p.page.selectOption(`${row(other.id)} select`, holder.corner);
        await waitFor(([id, c]) => window.__planner.store.plan.alliances.find((x) => x.id === id)?.corner === c, [other.id, holder.corner]);
        if ((await p.page.inputValue(`${row(holder.id)} select`)) !== "") await anomaly(p, "roster", `${holder.tag}'s row still shows the corner it just lost`);
        await think(p, 1500, 4000);
        await p.page.selectOption(`${row(holder.id)} select`, holder.corner);
        await waitFor(([id, c]) => window.__planner.store.plan.alliances.find((x) => x.id === id)?.corner === c, [holder.id, holder.corner]);
        did = "moved a starting corner and back";
      } else did = "no corner to move";
    } else if (what === "add") {
      if (plan.alliances.length >= 16) did = "roster long enough";
      else {
        const tag = `T${p.r.int(100, 999)}`;
        await typeInto(p, "#new-tag", tag);
        await typeInto(p, "#new-name", `Temp squad ${tag}`);
        await press(p, '#alliance-add button[type="submit"]', { what: "Add alliance" });
        await waitFor((t) => window.__planner.store.plan.alliances.some((x) => x.tag === t), tag);
        const id = await p.page.evaluate((t) => window.__planner.store.plan.alliances.find((x) => x.tag === t).id, tag);
        if (!(await p.page.locator(row(id)).count())) await anomaly(p, "roster", `the new alliance ${tag} has no row in the dialog`);
        p.temp.push(id);
        did = "added an alliance";
      }
    } else if (what === "remove") {
      const id = p.temp.shift();
      if (await p.page.locator(row(id)).count()) {
        await press(p, `${row(id)} button`, { what: "Remove" });
        await p.page.waitForSelector("#confirm-dialog[open]", { timeout: 4000 });
        await think(p, 300, 900);
        await press(p, "#confirm-yes", { what: "Remove (confirm)" });
        await waitFor((aid) => !window.__planner.store.plan.alliances.some((x) => x.id === aid), id);
        await sleep(150);
        if (await p.page.locator(row(id)).count()) await anomaly(p, "roster", "the removed alliance still has a row in the dialog");
        const left = await p.page.evaluate((aid) => {
          const plan = window.__planner.store.plan;
          return Object.entries(plan.cities).filter(([, c]) => [c.owner, c.planned, c.backup, ...Object.values(c.stages || {})].includes(aid)).length + Object.values(plan.hubs).filter((hub) => hub.holder === aid).length;
        }, id);
        if (left) await anomaly(p, "roster", `${left} records still point at the removed alliance`);
        did = "removed an alliance";
      } else did = "alliance already gone";
    }
    await think(p, 300, 1000);
  } finally {
    const s = await state(p);
    if (s.dialogs.includes("confirm-dialog")) await p.page.keyboard.press("Escape");
    if (s.dialogs.includes("alliance-dialog")) await press(p, "#alliance-dialog > .dialog-head [data-close]", { what: "close" }).catch(() => p.page.keyboard.press("Escape"));
  }
  return did;
}

async function drag(p, id, dx, dy) {
  const box = await markerOf(p, id).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await p.page.mouse.move(x, y, { steps: 4 });
  await p.page.mouse.down();
  await p.page.mouse.move(x + dx, y + dy, { steps: p.r.int(6, 14) });
  await sleep(60);
  await p.page.mouse.up();
}

async function moveThings(p) {
  await openAdminPanel(p);
  if (p.r.chance(0.12)) {
    await press(p, "#reset-layout", { what: "Restore standard positions" });
    await p.page.waitForSelector("#confirm-dialog[open]", { timeout: 4000 });
    const before = await toastCount(p);
    await press(p, "#confirm-yes", { what: "Restore (confirm)" });
    await nextToast(p, before);
    await closeAdminPanel(p);
    const left = await p.page.evaluate(() => Object.keys(window.__planner.store.plan.layout).length);
    if (left) await anomaly(p, "move", `${left} cities are still moved after restoring standard positions`);
    return "restored standard positions";
  }
  await press(p, "#toggle-move", { what: "Move cities and hubs" });
  await p.page.waitForSelector("#map-mode:not([hidden])", { timeout: 4000 });
  let moved = 0;
  try {
    for (const kind of ["city", "hub"]) {
      if (kind === "hub" && p.r.chance(0.4)) continue;
      const id = await pickOnMap(p, kind);
      if (!id) continue;
      const read = () => p.page.evaluate((mid) => JSON.stringify(window.__planner.store.plan.layout[mid] || { x: window.__planner.store.plan.hubs[mid]?.x, y: window.__planner.store.plan.hubs[mid]?.y }), id);
      const was = await read();
      const openBefore = (await state(p)).selected;
      await drag(p, id, p.r.pick([-1, 1]) * p.r.int(14, 34), p.r.pick([-1, 1]) * p.r.int(12, 28));
      const changed = await p.page
        .waitForFunction(([mid, old]) => JSON.stringify(window.__planner.store.plan.layout[mid] || { x: window.__planner.store.plan.hubs[mid]?.x, y: window.__planner.store.plan.hubs[mid]?.y }) !== old, [id, was], { timeout: 6000 })
        .then(() => true)
        .catch(() => false);
      if (!changed) await anomaly(p, "move", `dragging ${id} did not move it`);
      else moved += 1;
      if ((await state(p)).selected !== openBefore) await anomaly(p, "move", `dragging ${id} opened a record`);
      await think(p, 400, 1200);
    }
  } finally {
    if ((await state(p)).move) await press(p, "#move-done", { what: "Done" });
  }
  if ((await state(p)).move) await anomaly(p, "move", "Done did not leave move mode");
  return `moved ${moved}`;
}

/** The admin keeps the list of hubs: adds one where the game shows it, sets its level, takes one off. */
async function manageHubs(p) {
  const hubs = hubsOf(await planOf(p));
  const what = hubs.length < 3 ? "add" : hubs.length >= 9 ? p.r.pick(["level", "remove"]) : p.r.pick(["add", "add", "level", "level", "remove"]);
  if (what === "add") {
    await openAdminPanel(p);
    await press(p, "#toggle-move", { what: "Move cities and hubs" });
    await p.page.waitForSelector("#map-mode:not([hidden])", { timeout: 4000 });
    try {
      const before = await toastCount(p);
      await press(p, "#add-hub", { what: "Add hub" });
      const toast = await nextToast(p, before);
      const id = toast?.text.match(/^Added trade hub (H\d+)\./)?.[1];
      if (!id) {
        await anomaly(p, "hubs", `adding a hub said "${toast?.text || "nothing"}"`);
        return "could not add a hub";
      }
      if (hubs.some((hub) => hub.id === id)) await anomaly(p, "hubs", `the new hub took the name of ${id}, which is already on the map`);
      const drawn = await p.page
        .waitForSelector(`.hub[data-id="${id}"]`, { timeout: 3000 })
        .then(() => true)
        .catch(() => false);
      if (!drawn) await anomaly(p, "hubs", `${id} was added but is not drawn on the map`);
      // Drag it to where the game shows it, when nothing is lying on top of it.
      if (drawn && p.r.chance(0.75) && (await tappable(p.page, "hub")).includes(id)) {
        await think(p, 300, 900);
        const read = () => p.page.evaluate((hid) => JSON.stringify([window.__planner.store.plan.hubs[hid]?.x, window.__planner.store.plan.hubs[hid]?.y]), id);
        const was = await read();
        await drag(p, id, p.r.pick([-1, 1]) * p.r.int(20, 60), p.r.pick([-1, 1]) * p.r.int(16, 44));
        const changed = await p.page
          .waitForFunction(([hid, old]) => JSON.stringify([window.__planner.store.plan.hubs[hid]?.x, window.__planner.store.plan.hubs[hid]?.y]) !== old, [id, was], { timeout: 6000 })
          .then(() => true)
          .catch(() => false);
        if (!changed) await anomaly(p, "hubs", `dragging the new hub ${id} did not move it`);
      }
      return `added ${id}`;
    } finally {
      if ((await state(p)).move) await press(p, "#move-done", { what: "Done" });
    }
  }
  const id = await pickOnMap(p, "hub");
  if (!id) return "no trade hub on screen";
  if (!(await openOnMap(p, id))) return "the map changed under the finger";
  if (what === "level") {
    const level = String(p.r.int(0, 3));
    if (!(await choose(p, "#hub-level-select", level))) {
      await anomaly(p, "hubs", `${id}: the admin is not offered the level`);
      await closeEditor(p);
      return "no level field";
    }
    const before = await toastCount(p);
    await press(p, "#save-hub", { what: "Save hub" });
    const toast = await nextToast(p, before);
    const outcome = classify(toast);
    if (!outcome) await anomaly(p, "hubs", `${id}: setting the level said "${toast?.text || "nothing"}"`);
    else if (outcome === "saved") {
      const shown = await p.page.evaluate((hid) => document.querySelector(`.hub[data-id="${hid}"] text`)?.textContent, id);
      if (shown !== (level === "0" ? "?" : level)) await anomaly(p, "hubs", `${id} was set to level ${level} but the map shows "${shown}"`);
    }
    await closeEditor(p);
    return `set ${id} to level ${level}`;
  }
  await press(p, "#remove-hub", { what: "Remove hub" });
  await p.page.waitForSelector("#confirm-dialog[open]", { timeout: 4000 });
  await think(p, 300, 900);
  const before = await toastCount(p);
  await press(p, "#confirm-yes", { what: "Remove hub (confirm)" });
  const toast = await nextToast(p, before);
  if (!toast || !/^Removed trade hub/.test(toast.text)) await anomaly(p, "hubs", `removing ${id} said "${toast?.text || "nothing"}"`);
  const left = await p.page.evaluate((hid) => ({ open: window.__planner.ui.selected, drawn: document.querySelectorAll(`.hub[data-id="${hid}"]`).length, kept: !!window.__planner.store.plan.hubs[hid] }), id);
  if (left.open === id) await anomaly(p, "hubs", `the record of ${id} is still open after removing it`);
  if (left.drawn || left.kept) await anomaly(p, "hubs", `${id} is still on the map after removing it`);
  return `removed ${id}`;
}

async function draft(p) {
  await openAdminPanel(p);
  const before = await toastCount(p);
  await press(p, "#draft-corners", { what: "Draft a split" });
  const dialog = await p.page
    .waitForSelector("#confirm-dialog[open]", { timeout: 1500 })
    .then(() => true)
    .catch(() => false);
  if (!dialog) {
    const toast = await nextToast(p, before, 3000);
    await closeAdminPanel(p);
    if (!toast || !/Nothing to draft/.test(toast.text)) await anomaly(p, "draft", `drafting neither asked for confirmation nor explained (${toast?.text || "no message"})`);
    return "nothing left to draft";
  }
  await think(p, 400, 1200);
  await press(p, "#confirm-yes", { what: "Draft it" });
  const toast = await nextToast(p, before);
  if (toast && classify(toast) === "refused: city cap") return "refused: someone filled an alliance meanwhile";
  if (!toast || !/^Drafted \d+ cities/.test(toast.text)) await anomaly(p, "draft", `drafting said "${toast?.text || "nothing"}"`);
  return "drafted a split";
}

async function exportImport(p) {
  await toolbar(p, true);
  const [download] = await Promise.all([p.page.waitForEvent("download", { timeout: 10000 }), press(p, "#export-json", { what: "Export plan" })]);
  const file = path.join(OUT, "sim-export.json");
  await download.saveAs(file);
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (data.state !== 277 || !Array.isArray(data.alliances) || typeof data.cities !== "object") await anomaly(p, "export", "the exported file is not a state 277 plan");
  if (!p.r.chance(0.5)) return "exported";
  await think(p, 800, 2500);
  await openAdminPanel(p);
  await p.page.setInputFiles("#import-file", file);
  await p.page.waitForSelector("#confirm-dialog[open]", { timeout: 4000 });
  const before = await toastCount(p);
  await press(p, "#confirm-yes", { what: "Replace plan" });
  const toast = await nextToast(p, before);
  if (!toast || !/Plan imported/.test(toast.text)) await anomaly(p, "import", `importing said "${toast?.text || "nothing"}"`);
  // The file is what the plan must now be (the roster, every record, every position).
  const now = await planOf(p);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(now.alliances.map((a) => a.id), data.alliances.map((a) => a.id))) await anomaly(p, "import", "the roster after import differs from the file");
  for (const [id, c] of Object.entries(data.cities)) {
    const got = cityOf(now, id);
    const bad = ["owner", "planned", "backup", "status", "priority", "date", "notes", "coords", "locked"].filter((k) => (c[k] ?? cityOf({ cities: {} }, id)[k]) !== got[k]);
    if (JSON.stringify(c.stages || {}) !== JSON.stringify(got.stages || {})) bad.push("what is held at the unlock stages");
    if (bad.length && now.cities[id]?.by === undefined) {
      await anomaly(p, "import", `${id} after import differs from the file in ${bad.join(", ")}`);
      break;
    }
  }
  return "exported and imported";
}

async function clearEverything(p) {
  await openAdminPanel(p);
  await press(p, "#reset-plan", { what: "Clear every assignment" });
  await p.page.waitForSelector("#confirm-dialog[open]", { timeout: 4000 });
  await think(p, 500, 1200);
  const before = await toastCount(p);
  await press(p, "#confirm-yes", { what: "Clear everything" });
  const toast = await nextToast(p, before);
  if (!toast || !/Every assignment cleared/.test(toast.text)) await anomaly(p, "clear", `clearing said "${toast?.text || "nothing"}"`);
  return "cleared the plan";
}

const codeChangeAllowed = () => Date.now() - board.lastCodeChange > 150000 / opt.speed && board.wrong.filter((t) => Date.now() - t < 600000).length < 3;

async function newLeaderPasscode(p) {
  if (!codeChangeAllowed()) return "skipped: too soon";
  await openAdminPanel(p);
  const old = await p.page.inputValue("#admin-edit-code");
  board.epoch += 1;
  p.epochSeen = board.epoch;
  board.lastCodeChange = Date.now();
  await press(p, "#new-edit-code", { what: "Generate a new leader passcode" });
  await p.page.waitForFunction((o) => document.getElementById("admin-edit-code").value !== o, old, { timeout: 6000 });
  board.editCode = await p.page.inputValue("#admin-edit-code");
  await sleep(400);
  if ((await state(p)).role !== "admin") await anomaly(p, "passcode", "changing the leader passcode signed the admin out too");
  const check = await api(server.url, "/api/login", { method: "POST", body: { name: "probe", other: "PROBE", code: old } });
  if (check.status !== 403) await anomaly(p, "passcode", `the old leader passcode still answers ${check.status}`);
  else board.wrong.push(Date.now());
  await closeAdminPanel(p);
  return "issued a new leader passcode";
}

async function privateForAWhile(p) {
  if (!codeChangeAllowed()) return "skipped: too soon";
  const setViewCode = async (code) => {
    await openAdminPanel(p);
    board.epoch += 1;
    p.epochSeen = board.epoch;
    board.lastCodeChange = Date.now();
    if (code) await typeInto(p, "#admin-view-code", code);
    else await p.page.fill("#admin-view-code", "");
    const before = await toastCount(p);
    await press(p, "#save-codes", { what: "Save passcodes" });
    const toast = await nextToast(p, before);
    if (!toast || !/Passcodes saved/.test(toast.text)) await anomaly(p, "private plan", `saving passcodes said "${toast?.text || "nothing"}" (${await p.page.textContent("#admin-error")})`);
    board.viewCode = code;
    await closeAdminPanel(p);
  };
  const witness = people.find((other) => other !== p && !other.offline);
  const earlier = witness ? await tokenOf(witness) : "";
  try {
    await setViewCode(`view-${p.r.int(1000, 9999)}`);
    const open = await api(server.url, "/api/login", { method: "POST", body: { name: "probe", other: "PROBE" } });
    if (open.status !== 403) await anomaly(p, "private plan", `a name and an alliance still sign someone in to a private plan (${open.status})`);
    const kept = await api(server.url, "/api/state", { token: earlier });
    if (kept.status !== 401 || kept.data?.plan) await anomaly(witness || p, "private plan", `a session from before the viewing passcode still opens the plan (${kept.status})`);
    await think(p, 6000, 11000);
    // Anyone without the passcode must be looking at the lock by now.
    for (const other of people) {
      if (other.kind !== "guest" || other.offline) continue;
      const s = await state(other).catch(() => null);
      if (s && s.role === "guest" && !s.blocked) await anomaly(other, "private plan", "someone watching can still see a plan that needs a passcode");
    }
    await setViewCode("");
  } finally {
    if (board.viewCode) {
      await api(server.url, "/api/admin", { method: "POST", token: await tokenOf(p), body: { viewCode: "" } });
      board.viewCode = "";
      await anomaly(p, "private plan", "the viewing passcode could not be removed through the page");
    }
  }
  const open = await api(server.url, "/api/login", { method: "POST", body: { name: "probe", other: "PROBE" } });
  if (open.status !== 200) await anomaly(p, "private plan", `a name and an alliance do not open the plan again after removing the viewing passcode (${open.status})`);
  return "made the plan private, then open again";
}

async function notice(p) {
  await openAdminPanel(p);
  const text = p.r.chance(0.3) ? "" : p.r.pick(["War starts Saturday 14:00 server time.", "Capital push is week 3: do not hit early.", "Trade hub rota in the pinned message."]);
  if (text) await typeInto(p, "#admin-note", text);
  else await p.page.fill("#admin-note", "");
  const before = await toastCount(p);
  await press(p, "#save-meta", { what: "Save plan settings" });
  const toast = await nextToast(p, before);
  if (!toast || !/Plan settings saved/.test(toast.text)) await anomaly(p, "notice", `saving the notice said "${toast?.text || "nothing"}"`);
  await closeAdminPanel(p);
  await p.page.evaluate(() => window.scrollTo(0, 0));
  await press(p, "#ticker", { what: "the status strip" });
  await p.page.waitForSelector("#status-dialog[open]", { timeout: 4000 });
  const shown = await p.page.textContent("#status-list");
  if (text ? !shown.includes(text) : shown.includes("Notice")) await anomaly(p, "notice", "the status strip does not show the notice as it was saved");
  await think(p, 300, 800);
  await press(p, "#status-dialog [data-close]", { what: "close" });
  return "posted a notice";
}

/**
 * Steps through the unlock stages under the map: picks one, checks what the map shows against
 * the plan, taps through a target or two, sometimes plays the stages. Most people go back to
 * the full plan afterwards; some stay, so everything else is also used at an earlier stage.
 */
async function unlockStages(p) {
  const s = await state(p);
  if (p.narrow && s.selected) await closeEditor(p);
  await showMap(p);
  const plan = await planOf(p);
  const active = stagesOf(plan);
  if (active.length < 2) return "only the full plan is in use";
  const to = p.r.pick(active.filter((n) => n !== s.stage));
  await press(p, `.stage-chip[data-stage="${to}"]`, { what: `stage ${to}` });
  const seen = await p.page.evaluate(() => {
    const { ui } = window.__planner;
    return {
      stage: ui.stage,
      pressed: [...document.querySelectorAll("#stage-chips [aria-pressed=true]")].map((n) => n.dataset.stage).join(","),
      sealed: [...document.querySelectorAll(".marker.sealed")].map((n) => n.dataset.id).length,
      caption: document.getElementById("stage-caption").textContent,
    };
  });
  // An admin may switch a stage off at that very moment: the page then moves on to the next one in use.
  const now = stagesOf(await planOf(p));
  if (seen.stage !== to && now.includes(to)) await anomaly(p, "unlock stages", `tapped stage ${to}, the map is on ${seen.stage}`);
  if (seen.pressed !== String(seen.stage)) await anomaly(p, "unlock stages", `stage ${seen.stage} is on screen but the lit button is ${seen.pressed || "none"}`);
  const wantSealed = CITIES.filter((c) => c.level > seen.stage).length;
  if (seen.sealed !== wantSealed) await anomaly(p, "unlock stages", `stage ${seen.stage} should hatch out ${wantSealed} cities, the map hatches ${seen.sealed}`);
  await think(p, 600, 1800);
  let did = `looked at stage ${seen.stage === FULL_STAGE ? "all" : seen.stage}`;
  const what = p.r.weighted([
    [4, "targets"],
    [2, "list"],
    [2, "play"],
    [2, "nothing"],
  ]);
  if (what === "targets") {
    const steps = p.r.int(1, 3);
    for (let i = 0; i < steps; i++) {
      if (await p.page.locator("#target-next").isDisabled()) break;
      await press(p, p.r.chance(0.8) ? "#target-next" : "#target-prev", { what: "the next target" });
      const hit = await p.page.evaluate(async () => {
        const core = await import("/core.js");
        const { store, ui } = window.__planner;
        const targets = core.stageTargets(store.plan, ui.stage);
        const target = targets[ui.target];
        return { n: targets.length, id: target?.id || "", caption: document.getElementById("stage-caption").textContent, found: [...document.querySelectorAll("#map .found")].map((n) => n.dataset.id).join(","), selected: ui.selected };
      });
      // Someone else may change the plan between the tap and the look: then the list is new and the stepper starts over.
      if (hit.id && !hit.caption.includes(hit.id)) await anomaly(p, "unlock stages", `the stepper is on ${hit.id} but reads "${hit.caption}"`);
      if (hit.id && hit.found !== hit.id) await anomaly(p, "unlock stages", `stepping to ${hit.id} outlined ${hit.found || "nothing"} on the map`);
      // On a wide screen a record opened earlier stays open beside the map: stepping must not open another.
      if (hit.selected && hit.selected !== s.selected) await anomaly(p, "unlock stages", "stepping through the targets opened a record");
      await think(p, 500, 1400);
    }
    did += ", stepped through targets";
  } else if (what === "list") {
    await press(p, "#stage-caption", { what: "the stage line" });
    await p.page.waitForSelector("#targets-dialog[open]", { timeout: 4000 });
    const rows = p.page.locator("#targets-list .target");
    const n = await rows.count();
    const want = stageTargets(await planOf(p), (await state(p)).stage).length;
    if (n !== want && (await changesSince(p, Date.now() - 3000)) < 1) await anomaly(p, "unlock stages", `the list shows ${n} targets, the plan has ${want}`);
    await think(p, 500, 1500);
    if (n && p.r.chance(0.7)) {
      const row = rows.nth(p.r.int(0, n - 1));
      const id = await row.getAttribute("data-id").catch(() => "");
      await press(p, row, { what: "a target in the list" }).catch(() => {});
      await sleep(300);
      const after = await state(p);
      if (id && after.dialogs.includes("targets-dialog") && (await changesSince(p, Date.now() - 3000)) < 1) await anomaly(p, "unlock stages", "tapping a target left the list open");
    }
    // The list is redrawn when its targets change, so a tap can land between two drawings: close it by hand then.
    if ((await state(p)).dialogs.includes("targets-dialog")) await press(p, "#targets-dialog [data-close]", { what: "close" });
    did += ", read the target list";
  } else if (what === "play") {
    await press(p, "#stage-play", { what: "Play" });
    const from = (await state(p)).stage;
    await sleep(2400 + p.r.int(600, 3200));
    const mid = await state(p);
    const list = stagesOf(await planOf(p));
    if (mid.playing && mid.stage === from && list.indexOf(from) < list.length - 1) await anomaly(p, "unlock stages", `playing has not left stage ${from} after its turn`);
    if (mid.playing) await press(p, "#stage-play", { what: "Stop" });
    if ((await state(p)).playing) await anomaly(p, "unlock stages", "Stop did not stop the stages playing");
    did += ", played";
  }
  // Mostly back to the full plan; sometimes this person stays on the stage and carries on there.
  const end = await state(p);
  if (end.stage !== FULL_STAGE && p.r.chance(0.75)) {
    await press(p, `.stage-chip[data-stage="${FULL_STAGE}"]`, { what: "All" });
    if ((await state(p)).stage !== FULL_STAGE) await anomaly(p, "unlock stages", "All did not bring the full plan back");
  }
  return did;
}

/** The admin notes when a level opens, now and then merges two levels into one stage, and sometimes wipes the stage plans. */
async function unlockSchedule(p) {
  await openAdminPanel(p);
  const n = p.r.int(1, 7);
  const before = await toastCount(p);
  if (p.r.chance(0.12)) {
    await press(p, "#clear-stages", { what: "Clear every stage plan" });
    await p.page.waitForSelector("#confirm-dialog[open]", { timeout: 4000 });
    await think(p, 300, 900);
    await press(p, "#confirm-yes", { what: "Clear stage plans" });
    const toast = await nextToast(p, before);
    if (!toast || !/Stage plans cleared|Nothing is set there/.test(toast.text)) await anomaly(p, "unlock schedule", `clearing the stage plans said "${toast?.text || "nothing"}"`);
    await closeAdminPanel(p);
    return /cleared/.test(toast?.text || "") ? "cleared the stage plans" : "no stage plans to clear";
  }
  const when = p.r.pick(["", `Day ${p.r.int(1, 40)}`, `Week ${p.r.int(1, 6)}`, "12 Dec, 20:00"]);
  await typeInto(p, `#unlock-when-${n}`, when).catch(async () => p.page.fill(`#unlock-when-${n}`, when));
  let off = null;
  if (n < FULL_STAGE && p.r.chance(0.3)) {
    const box = p.page.locator(`#unlock-off-${n}`);
    await press(p, box, { what: `opens with the next level (${n})` });
    off = await box.isChecked();
  }
  await press(p, "#save-unlock", { what: "Save unlock schedule" });
  const toast = await nextToast(p, before);
  if (!toast || !/Unlock schedule saved/.test(toast.text)) await anomaly(p, "unlock schedule", `saving said "${toast?.text || "nothing"}"`);
  else {
    const row = (await planOf(p)).meta.unlock?.[n] || {};
    if ((row.when || "") !== when.trim()) await anomaly(p, "unlock schedule", `stage ${n} was noted "${when}", the plan says "${row.when || ""}"`);
    if (off !== null && !!row.off !== off) await anomaly(p, "unlock schedule", `stage ${n} ${off ? "should be" : "should not be"} switched off`);
  }
  await closeAdminPanel(p);
  return off === null ? "noted when a level opens" : off ? "merged a level into the next stage" : "gave a level its own stage back";
}

// --------------------------------------------------------------- menus

const MENU = {
  leader: (p) => [
    [34, ["edit city", editCity]],
    [10, ["choose cities", chooseCities]],
    [9, ["unlock stages", unlockStages]],
    [2.5, ["city cap", cityCap]],
    [8, ["edit hub", editHub]],
    [10, ["browse", browse]],
    [7, ["filters", filters]],
    [8, ["zoom", zoom]],
    [3, ["who is online", whoIsOnline]],
    [3, ["guide", useGuide]],
    [4, ["lose signal", loseSignal]],
    [2, ["reload", reload]],
    [2, ["sign out", signOutAndIn]],
    [p.touch ? 0.5 : 1.5, ["save image", saveImage]],
  ],
  admin: () => [
    [18, ["edit city", editCity]],
    [5, ["choose cities", chooseCities]],
    [5, ["unlock stages", unlockStages]],
    [3, ["unlock schedule", unlockSchedule]],
    [2, ["city cap", cityCap]],
    [4, ["edit hub", editHub]],
    [5, ["lock plan", lockPlan]],
    [10, ["roster", roster]],
    [7, ["move", moveThings]],
    [7, ["manage hubs", manageHubs]],
    [3, ["draft", draft]],
    [3, ["export and import", exportImport]],
    [2.5, ["new leader passcode", newLeaderPasscode]],
    [2.5, ["private plan", privateForAWhile]],
    [4, ["notice", notice]],
    [4, ["browse", browse]],
    [3, ["filters", filters]],
    [3, ["zoom", zoom]],
    [2, ["who is online", whoIsOnline]],
    [2, ["guide", useGuide]],
    [1, ["reload", reload]],
    [1.5, ["save image", saveImage]],
    [0.6, ["clear everything", clearEverything]],
  ],
  guest: () => [
    [40, ["browse", browse]],
    [15, ["zoom", zoom]],
    [14, ["filters", filters]],
    [8, ["who is online", whoIsOnline]],
    [8, ["guide", useGuide]],
    [10, ["unlock stages", unlockStages]],
    [5, ["lose signal", loseSignal]],
    [4, ["reload", reload]],
    [2, ["wrong passcode", wrongPasscode]],
    [2, ["save image", saveImage]],
  ],
};

async function recover(p) {
  try {
    await settle(p);
    if ((await state(p)).selected) await closeEditor(p);
  } catch {
    await p.page.reload({ waitUntil: "load" }).catch(() => {});
    await p.page.waitForFunction(() => window.__planner && window.__planner.store.status.state !== "loading", null, { timeout: 20000 }).catch(() => {});
  }
}

async function live(p) {
  gate.members.add(p.name);
  while (Date.now() < deadline) {
    await gate.pass(p.name);
    if (Date.now() >= deadline) break;
    const [name, run] = p.r.weighted(MENU[p.kind](p));
    const t0 = Date.now();
    p.doing = name;
    p.epochAtStart = board.epoch;
    let outcome;
    try {
      await settle(p);
      outcome = (await identity(p)) || (await run(p));
    } catch (err) {
      // The admin can change a passcode at any moment: the sign-in dialog then covers the
      // page on purpose, whatever this person was about to tap.
      // A sign-in that fails is never explained away by the closed plan it was meant to open.
      const shut = !/^could not sign in/.test(err.message) && (await state(p).then((now) => now.blocked).catch(() => false));
      if (shut) outcome = "the plan closed under the finger";
      else {
        outcome = err instanceof Covered ? "blocked: something was in the way" : "went wrong";
        await anomaly(p, name, err.message);
        await recover(p);
      }
    }
    p.actions += 1;
    p.doing = "";
    note(p.name, name, outcome, Date.now() - t0);
    await think(p);
  }
  await recover(p).catch(() => {});
  gate.done.add(p.name);
}

// ---------------------------------------------------------- the fuzzer

async function fuzzer() {
  const r = rng(seed + 7);
  const name = "fuzzer";
  gate.members.add(name);
  const junk = [null, 0, -1, 1e308, "", "x", [], {}, [[]], "constructor", "__proto__", "toString", "A1 ", "a1", "<script>alert(1)</script>", "\u0000\u0001", "💥".repeat(40), "x".repeat(4000), true, { a: { b: { c: {} } } }, ["A1"], 277];
  const raw = [
    '{"op":{"t":"city","id":"__proto__","patch":{"notes":"x"}}}',
    '{"op":{"t":"city","id":"constructor","patch":{"planned":"stry"}}}',
    '{"op":{"t":"city","id":"A1","patch":{"__proto__":{"locked":true},"notes":"proto"}}}',
    '{"op":{"t":"hub","id":"hasOwnProperty","patch":{"notes":"x"}}}',
    '{"op":{"t":"hub","id":"H1","patch":"holder"}}',
    '{"op":{"t":"meta","patch":"title"}}',
    '{"op":{"t":"alliance","a":{"id":"x","tag":"X","name":"X","color":"#123456","corner":"constructor"}}}',
    '{"__proto__":{"op":{"t":"reset"}}}',
    "[1,2,3]",
    '"just a string"',
    "{",
    "",
    "null",
  ];
  const fields = ["owner", "planned", "backup", "status", "priority", "date", "notes", "coords", "locked", "by", "at", "id", "constructor"];
  const shapes = () => [
    { t: r.pick(junk) },
    { t: "city", id: r.pick(junk), patch: { planned: "stry" } },
    { t: "city", id: r.pick(CITIES).id, patch: r.pick(junk) },
    { t: "stage", s: r.pick(junk), id: r.pick(CITIES).id, holder: "stry" },
    { t: "stage", s: r.int(1, 6), id: r.pick(junk), holder: r.pick(junk) },
    { t: "stage", s: r.pick([0, 7, 8, -3, 2.5, "3x"]), id: "A1", holder: "" },
    { t: "stage", s: 1, id: r.pick(["F1", "E2", "D3", "C4", "B5", "Capital"]), holder: "stry" },
    { t: "stageClear", s: r.pick([0, 1, 6, "x", null]) },
    { t: "city", id: r.pick(CITIES).id, patch: { [r.pick(fields)]: r.pick(junk), [r.pick(fields)]: r.pick(junk) } },
    { t: "hub", id: r.pick(junk), patch: { notes: "x" } },
    { t: "hub", id: r.pick(HUB_IDS), patch: r.pick(junk) },
    { t: "hub", id: r.pick(HUB_IDS), patch: { holder: r.pick(junk), coords: r.pick(junk), notes: r.pick(junk), level: r.pick(junk) } },
    { t: "hub", id: r.pick(HUB_IDS), patch: { level: 3 } },
    { t: "hubAdd", id: r.pick(HUB_IDS), level: 1, x: 50, y: 50 },
    { t: "hubAdd", id: r.pick(junk), level: r.pick(junk), x: r.pick(junk), y: r.pick(junk) },
    { t: "hubRemove", id: r.pick(HUB_IDS) },
    { t: "hubRemove", id: r.pick(junk) },
    { t: "cities", patches: r.pick(junk) },
    { t: "cities", patches: { [String(r.pick(junk))]: { notes: "x" } } },
    { t: "alliance", a: r.pick(junk) },
    { t: "alliance", a: { id: r.pick(junk), tag: r.pick(junk), name: r.pick(junk), color: r.pick(junk), power: r.pick(junk), corner: r.pick(junk) } },
    { t: "allianceRemove", id: r.pick(junk) },
    { t: "move", id: r.pick(CITIES).id, x: r.pick(junk), y: r.pick(junk) },
    { t: "move", id: r.pick(junk), x: 5, y: 5 },
    { t: "hubMove", id: r.pick(HUB_IDS), x: r.pick(junk), y: r.pick(junk) },
    { t: "meta", patch: r.pick(junk) },
    { t: "meta", patch: { title: r.pick(junk), note: r.pick(junk) } },
    { t: "import", plan: r.pick(junk) },
    { t: "import", plan: { cities: r.pick(junk) } },
    r.pick(junk),
  ];
  let editor = "";
  let watcher = "";
  const hit = async (pathName, init, who) => {
    const t0 = Date.now();
    let res;
    try {
      res = await api(server.url, pathName, init);
    } catch (err) {
      await anomaly(null, "fuzz", `the server did not answer ${pathName} as ${who}: ${err.message}`);
      return null;
    }
    fuzzCount += 1;
    if (res.status >= 500) await anomaly(null, "fuzz", `${pathName} as ${who} answered ${res.status} to ${typeof init.body === "string" ? init.body.slice(0, 160) : JSON.stringify(init.body).slice(0, 160)}`);
    if (Date.now() - t0 > 5000) await anomaly(null, "fuzz", `${pathName} took ${Date.now() - t0} ms`);
    return res;
  };
  while (Date.now() < deadline) {
    await gate.pass(name);
    if (Date.now() >= deadline) break;
    const kind = r.weighted([
      [5, "editor"],
      [3, "guest"],
      [2, "admin"],
      [2, "raw"],
      [1, "forged"],
      [1, "socket"],
      [1, "routes"],
    ]);
    if (kind === "editor") {
      if (!editor && board.editCode) {
        const login = await hit("/api/login", { method: "POST", body: { name: "Fuzz", alliance: "sdk1", other: "FUZZ", code: board.editCode } }, "editor");
        editor = login?.data?.token || "";
      }
      const op = r.pick(shapes());
      if (r.chance(0.3)) {
        // Several changes in one request: all are saved or none is, and a leader's batch cannot carry an admin's change.
        const ops = r.pick([r.pick(junk), [], [r.pick(junk)], [op, r.pick(shapes())], [op, r.pick(junk), r.pick(shapes())], Array.from({ length: r.pick([121, 400]) }, () => op), [{ t: "reset" }, op], [op, { t: "stageClear", s: 0 }]]);
        const batch = await hit("/api/op", { method: "POST", token: editor, body: { ops } }, "an editor (batch)");
        if (batch?.status === 403) editor = "";
        const bad = !Array.isArray(ops) || !ops.length || ops.length > 120 || ops.some((o) => !o || typeof o !== "object" || ["reset", "stageClear", "import", "hubAdd", "hubRemove", "hubMove", "cities", "alliance", "allianceRemove", "move", "moveReset", "meta"].includes(o.t));
        if (bad && batch?.status === 200) await anomaly(null, "fuzz", `a leader's batch was accepted: ${JSON.stringify(ops).slice(0, 160)}`);
        if (batch?.status === 200 && (!Array.isArray(batch.data?.applied) || !batch.data.applied.length || batch.data.applied.length > ops.length)) await anomaly(null, "fuzz", `a batch answered 200 with ${JSON.stringify(batch.data).slice(0, 120)}`);
        await sleep(r.int(60, 200));
        continue;
      }
      const res = await hit("/api/op", { method: "POST", token: editor, body: { op } }, "an editor");
      if (res?.status === 403) editor = "";
      // The list of hubs belongs to the admin: a leader may plan a hub, never add, move, remove or re-level one.
      const adminOnly = op && typeof op === "object" && (["hubAdd", "hubRemove", "hubMove", "stageClear"].includes(op.t) || (op.t === "hub" && op.patch && typeof op.patch === "object" && "level" in op.patch));
      if (adminOnly && res?.status === 200) await anomaly(null, "fuzz", `a leader's ${op.t} was accepted: ${JSON.stringify(op).slice(0, 120)}`);
    } else if (kind === "guest") {
      // Someone who has not signed in, and someone who signed in only to watch.
      if (!watcher && !board.viewCode) {
        const login = await hit("/api/login", { method: "POST", body: { name: "Fuzz Watcher", other: r.pick(["FUZZ", "<b>x</b>", "sa01", "💥"]) } }, "someone watching");
        watcher = login?.data?.token || "";
      }
      const token = r.chance(0.5) ? watcher : "";
      const res = await hit("/api/op", { method: "POST", token, body: { op: r.chance(0.5) ? r.pick(shapes()) : { t: "reset" } } }, "someone watching");
      if (res && res.status !== 403 && res.status !== 400) await anomaly(null, "fuzz", `a write from someone ${token ? "watching" : "not signed in"} answered ${res.status}`);
      const many = await hit("/api/op", { method: "POST", token, body: { ops: r.pick([[r.pick(shapes())], [{ t: "reset" }], r.pick(junk), []]) } }, "someone watching (batch)");
      if (many && many.status !== 403 && many.status !== 400) await anomaly(null, "fuzz", `a batch from someone ${token ? "watching" : "not signed in"} answered ${many.status}`);
      const peek = await hit("/api/state", {}, "nobody");
      if (peek && (peek.status !== 401 || peek.data?.plan || peek.data?.log)) await anomaly(null, "fuzz", `the plan was served to someone who has not signed in (${peek.status})`);
      const seen = await hit("/api/state", { token: watcher }, "someone watching");
      if (seen?.status === 401) watcher = "";
      for (const [who, t] of [["nobody", ""], ["someone watching", watcher], ["a leader", editor]]) {
        const log = await hit("/api/admin/signins", { token: t }, who);
        if (log && log.status === 200) await anomaly(null, "fuzz", `${who} could read the sign-in log`);
      }
      // Signing in is refused, never crashed, whatever is typed for the name and the alliance.
      // No passcode goes with it: wrong guesses are counted per address, and every simulated person shares this one.
      const odd = await hit("/api/login", { method: "POST", body: { name: r.pick(junk), alliance: r.pick(junk), other: r.pick(junk), ...(r.chance(0.5) ? { code: r.pick(["", null, "   "]) } : {}) } }, "nobody (odd sign-in)");
      if (odd?.status === 200 && (!odd.data?.you?.name || !odd.data.you.team || odd.data.you.role !== "guest")) {
        await anomaly(null, "fuzz", `an odd sign-in was accepted as ${JSON.stringify(odd.data.you)}`);
      }
    } else if (kind === "admin") {
      // Broken admin requests only: nothing here is a valid reset or import.
      const token = await tokenOf(admin).catch(() => "");
      const op = r.pick([
        { t: "alliance", a: { id: r.pick(junk), tag: r.pick(junk), name: r.pick(junk), color: r.pick(junk), power: r.pick(junk), corner: r.pick(junk) } },
        { t: "move", id: r.pick(junk), x: r.pick(junk), y: r.pick(junk) },
        { t: "hubMove", id: r.pick(junk), x: r.pick(junk), y: r.pick(junk) },
        { t: "hubAdd", id: r.pick(junk), level: r.pick(junk), x: r.pick(junk), y: r.pick(junk) },
        { t: "hubAdd", id: r.pick(HUB_IDS), level: r.pick(junk), x: r.pick(junk), y: r.pick(junk) },
        { t: "hubRemove", id: r.pick(junk) },
        { t: "cities", patches: { A1: { status: r.pick(junk) } } },
        { t: "import", plan: r.pick(junk) },
        { t: "meta", patch: r.pick([null, 0, "x", []]) },
        { t: "allianceRemove", id: r.pick(junk) },
      ]);
      await hit("/api/op", { method: "POST", token, body: { op } }, "an admin");
    } else if (kind === "raw") {
      await hit("/api/op", { method: "POST", token: editor, body: r.pick(raw) || " " }, "an editor (raw body)");
    } else if (kind === "forged") {
      const forged = `${Buffer.from(JSON.stringify({ n: "x", a: "", t: "STRY", r: r.pick(["admin", "constructor", "editor"]), k: r.int(1, 50), e: Date.now() + 1e9 })).toString("base64url")}.${r.pick(["AAAA", "", "x".repeat(43)])}`;
      const res = await hit("/api/op", { method: "POST", token: forged, body: { op: { t: "reset" } } }, "a forged session");
      if (res && res.status === 200) await anomaly(null, "fuzz", "a forged session was allowed to reset the plan");
      const peek = await hit("/api/admin", { token: forged }, "a forged session");
      if (peek && peek.status === 200) await anomaly(null, "fuzz", "a forged session could read the passcodes");
      const plan = await hit("/api/state", { token: forged }, "a forged session");
      if (plan && plan.status === 200) await anomaly(null, "fuzz", "a forged session could read the plan");
      const log = await hit("/api/admin/signins", { token: forged }, "a forged session");
      if (log && log.status === 200) await anomaly(null, "fuzz", "a forged session could read the sign-in log");
    } else if (kind === "routes") {
      const method = r.pick(["GET", "POST", "PUT", "DELETE"]);
      await hit(r.pick(["/api/admin", "/api/admin/signins", "/api/admin/signins/extra", "/api/nope", "/api/state/extra", "/api/op", "/api/login", "/api/setup"]), { method, token: editor, body: method !== "GET" && r.chance(0.5) ? { x: 1 } : undefined }, "an editor (odd route)");
      const peek = await hit("/api/admin", { token: editor }, "an editor");
      if (peek && peek.status === 200) await anomaly(null, "fuzz", "a leader could read the passcodes");
    } else if (kind === "socket") {
      await new Promise((resolve) => {
        const ws = new WebSocket(`${server.url.replace("http", "ws")}/api/ws`);
        const end = setTimeout(() => {
          try {
            ws.close();
          } catch {
            /* ignore */
          }
          resolve();
        }, 600);
        ws.onopen = () => {
          for (const frame of ["not json", JSON.stringify({ type: "auth", token: r.pick(junk) }), JSON.stringify({ type: "focus", id: r.pick(junk) }), JSON.stringify({ type: r.pick(junk) }), "x".repeat(9000), JSON.stringify([1, 2]), "null"]) {
            try {
              ws.send(frame);
            } catch {
              /* closed */
            }
          }
          fuzzCount += 1;
        };
        ws.onerror = () => {
          clearTimeout(end);
          resolve();
        };
      });
    }
    await sleep(r.int(250, 1400) / opt.speed);
  }
  gate.done.add(name);
}

// ----------------------------------------------------- silent listeners

/**
 * People who signed in to watch and only keep the page open. Each must hear every change
 * exactly once, in order, for as long as their session lasts.
 */
function listener(index) {
  const who = `listener ${index + 1}`;
  let stopped = false;
  let reported = false;
  let token = "";
  let asking = false;
  // A new passcode ends every session: sign in again, as the page would ask its person to.
  const signIn = async (ws) => {
    if (asking || stopped) return;
    asking = true;
    try {
      while (!stopped && ws.readyState === 1) {
        const body = { name: `Silent ${index + 1}`, other: "QUIET", ...(board.viewCode ? { code: board.viewCode } : {}) };
        const res = await api(server.url, "/api/login", { method: "POST", body }).catch(() => null);
        if (res?.status === 200) {
          token = res.data.token;
          ws.send(JSON.stringify({ type: "auth", token }));
          return;
        }
        await sleep(700); // the plan is private for a moment, or the passcode changed while asking
      }
    } finally {
      asking = false;
    }
  };
  const connect = () => {
    if (stopped) return;
    let last;
    const ws = new WebSocket(`${server.url.replace("http", "ws")}/api/ws`);
    ws.onopen = () => (token ? ws.send(JSON.stringify({ type: "auth", token })) : signIn(ws));
    ws.onmessage = (event) => {
      if (event.data === "pong") return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === "locked") {
        // Changes made while signed out are not ours to hear: start counting again from the next hello.
        last = undefined;
        signIn(ws);
      } else if (msg.type === "hello") last = last === undefined ? msg.version : Math.max(last, msg.version);
      else if (msg.type === "op") {
        listenerOps += 1;
        if (last === undefined && !reported) {
          reported = true;
          anomaly(null, who, `heard change ${msg.version} before being let in`);
        }
        if (last !== undefined && msg.version !== last + 1 && !reported) {
          reported = true;
          anomaly(null, who, `heard change ${msg.version} straight after ${last}: a change was skipped or repeated`);
        }
        last = msg.version;
      }
    };
    ws.onclose = () => setTimeout(connect, 400);
    ws.onerror = () => {};
    listener.sockets[index] = ws;
  };
  connect();
  return () => {
    stopped = true;
    try {
      listener.sockets[index]?.close();
    } catch {
      /* ignore */
    }
  };
}
listener.sockets = [];

// ------------------------------------------------------- comparisons

const rgb = (hex) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;

function planProblems(plan) {
  const out = [];
  const ids = new Set(plan.alliances.map((a) => a.id));
  if (ids.size !== plan.alliances.length) out.push("two alliances share an id");
  const corners = plan.alliances.map((a) => a.corner).filter(Boolean);
  if (new Set(corners).size !== corners.length) out.push("two alliances share a starting corner");
  for (const a of plan.alliances) {
    if (!/^#[0-9a-f]{6}$/.test(a.color)) out.push(`alliance ${a.id} has colour ${a.color}`);
    if (!a.tag || !a.name) out.push(`alliance ${a.id} has no tag or name`);
    if (a.corner && !["tl", "tr", "bl", "br"].includes(a.corner)) out.push(`alliance ${a.id} has corner ${a.corner}`);
    if (a.cap !== undefined && ![6, 7, 8].includes(a.cap)) out.push(`alliance ${a.id} has city cap ${JSON.stringify(a.cap)}`);
    for (const [stage, cap] of Object.entries(a.caps || {})) if (!/^[1-6]$/.test(stage) || ![7, 8].includes(cap)) out.push(`alliance ${a.id} has city cap ${JSON.stringify(cap)} at stage ${stage}`);
  }
  for (const key of Object.keys(plan)) if (!["meta", "alliances", "cities", "layout", "hubs"].includes(key)) out.push(`unexpected part "${key}" in the plan`);
  for (const [id, c] of Object.entries(plan.cities)) {
    if (!CITY_BY_ID[id]) out.push(`unknown city "${id}" stored`);
    for (const k of ["owner", "planned", "backup"]) if (c[k] && !ids.has(c[k])) out.push(`${id}.${k} points at missing alliance ${c[k]}`);
    if (c.status !== undefined && !STATUSES.includes(c.status)) out.push(`${id} has status ${c.status}`);
    if (c.priority !== undefined && !PRIORITIES.includes(c.priority)) out.push(`${id} has priority ${c.priority}`);
    if (String(c.notes || "").length > 600) out.push(`${id} notes are too long`);
    if (typeof (c.notes ?? "") !== "string" || typeof (c.coords ?? "") !== "string") out.push(`${id} has a non-text note or coordinates`);
    if (c.date && !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) out.push(`${id} has date ${c.date}`);
    if (c.stages !== undefined) {
      if (!c.stages || typeof c.stages !== "object" || !Object.keys(c.stages).length) out.push(`${id} has empty stage settings stored`);
      for (const [s, holder] of Object.entries(c.stages || {})) {
        if (!["1", "2", "3", "4", "5", "6"].includes(s)) out.push(`${id} has a setting for unlock stage "${s}"`);
        else if (CITY_BY_ID[id] && CITY_BY_ID[id].level > Number(s)) out.push(`${id} is held at stage ${s}, before its level opens`);
        if (typeof holder !== "string" || (holder && !ids.has(holder))) out.push(`${id} at stage ${s} points at missing alliance ${JSON.stringify(holder)}`);
      }
    }
  }
  for (const [s, row] of Object.entries(plan.meta?.unlock || {})) {
    if (!["1", "2", "3", "4", "5", "6", "7"].includes(s)) out.push(`the unlock schedule has stage "${s}"`);
    if (row.when !== undefined && (typeof row.when !== "string" || row.when.length > 24)) out.push(`unlock stage ${s} has a bad note`);
    if (s === "7" && row.off) out.push("the last unlock stage is switched off");
  }
  for (const [id, pos] of Object.entries(plan.layout)) {
    if (!CITY_BY_ID[id]) out.push(`unknown city "${id}" in the layout`);
    if (!(pos.x >= 1 && pos.x <= 99 && pos.y >= 1 && pos.y <= 99)) out.push(`${id} is placed off the map`);
  }
  for (const [id, h] of Object.entries(plan.hubs)) {
    if (!HUB_BY_ID[id]) out.push(`unknown trade hub "${id}" stored`);
    if (h.holder && !ids.has(h.holder)) out.push(`hub ${id} points at missing alliance ${h.holder}`);
    if (!(h.x >= 1 && h.x <= 99 && h.y >= 1 && h.y <= 99)) out.push(`hub ${id} has no place on the map (${h.x}, ${h.y})`);
    if (![0, 1, 2, 3].includes(h.level)) out.push(`hub ${id} has level ${JSON.stringify(h.level)}`);
  }
  if (typeof plan.meta?.title !== "string" || !plan.meta.title) out.push("the plan has no title");
  return out;
}

async function compareScreen(p, truth) {
  const live = await p.page
    .waitForFunction(() => window.__planner.store.status.state === "live", null, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  if (!live) return [`is not live (status ${(await state(p)).status})`];
  await collectLatency(p);
  const dom = await p.page.evaluate(() => {
    const text = (id) => document.getElementById(id).textContent;
    const ids = (sel) =>
      [...document.querySelectorAll(sel)]
        .map((n) => n.dataset.id)
        .sort()
        .join(",");
    return {
      stats: [text("stat-assigned"), text("stat-unassigned"), text("stat-contested"), text("stat-finalized"), text("stat-alliances"), text("stat-hubs")].join("|"),
      colorBy: window.__planner.ui.colorBy,
      stage: window.__planner.ui.stage,
      sealed: ids(".marker.sealed"),
      chips: [...document.querySelectorAll("#stage-chips .stage-chip")].map((n) => `${n.dataset.stage}${n.getAttribute("aria-pressed") === "true" ? "*" : ""}`).join(","),
      fills: Object.fromEntries([...document.querySelectorAll(".cell[data-id]")].map((c) => [c.dataset.id, c.style.fill])),
      tags: Object.fromEntries([...document.querySelectorAll('.marker[data-kind="city"] text.who')].map((n) => [n.closest(".marker").dataset.id, n.textContent])),
      legend: [...document.querySelectorAll("#legend .legend-chip")].map((n) => `${n.dataset.alliance}:${n.querySelector("b").textContent}:${n.querySelector("span").textContent}`).join(","),
      finalized: ids(".marker.locked"),
      contested: ids(".marker.contested"),
      held: ids(".hub.held"),
      unplaced: ids(".hub.unplaced"),
      hubs: [...document.querySelectorAll(".hub[data-id]")]
        .map((n) => `${n.dataset.id}:${n.querySelector("text").textContent}`)
        .sort()
        .join(","),
      roster: [...document.querySelectorAll("#roster-body tr[data-alliance]")].map((r) => `${r.dataset.alliance}:${r.querySelector("td.total")?.textContent}`).join(","),
      title: text("plan-title"),
      activity: text("activity"),
      blocked: !document.getElementById("map-blocked").hidden,
      lockNotice: !document.getElementById("chip-locked").hidden,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      jumps: window.__jumps.splice(0),
    };
  });
  const out = [];
  // Each person looks at the unlock stage they chose: the screen is held against the plan as that stage shows it.
  const active = stagesOf(truth.plan);
  if (!active.includes(dom.stage)) out.push(`is on unlock stage ${dom.stage}, which is switched off`);
  // The full plan's button comes first, then the stages in order.
  const wantChips = [...active.filter((s) => s === FULL_STAGE), ...active.filter((s) => s !== FULL_STAGE)].map((s) => `${s}${s === dom.stage ? "*" : ""}`).join(",");
  if (dom.chips !== wantChips) out.push(`the stage buttons read ${dom.chips}, the plan says ${wantChips}`);
  const plan = planAt(truth.plan, dom.stage);
  const stats = planStats(plan, dom.stage);
  const hubs = hubsOf(plan);
  const hubsHeld = hubs.filter((h) => h.holder && plan.alliances.some((a) => a.id === h.holder));
  const wantStats = [stats.assigned, stats.unassigned, stats.contested, stats.finalized, stats.alliances, `${hubs.filter((h) => h.holder).length} / ${hubs.length}`].join("|");
  if (dom.stats !== wantStats) out.push(`the counters read ${dom.stats}, the plan says ${wantStats}`);
  for (const city of CITIES) {
    const c = cityOf(plan, city.id);
    const a = plan.alliances.find((x) => x.id === (dom.colorBy === "owner" ? c.owner : c.planned));
    const want = a ? rgb(a.color) : "";
    if ((dom.fills[city.id] || "") !== want) {
      out.push(`${city.id} is painted ${dom.fills[city.id] || "blank"}, it should be ${want || "blank"}`);
      break;
    }
    // The alliance's tag under the label says the same as the colour.
    if ((dom.tags[city.id] || "") !== (a ? a.tag : "")) {
      out.push(`${city.id} is tagged ${dom.tags[city.id] || "nothing"}, it should be ${a ? a.tag : "nothing"}`);
      break;
    }
  }
  const sorted = (list) => list.sort().join(",");
  if (dom.sealed !== sorted(CITIES.filter((c) => c.level > dom.stage).map((c) => c.id))) out.push(`the cities shown as still locked do not match unlock stage ${dom.stage}`);
  if (dom.finalized !== sorted(CITIES.filter((c) => cityOf(plan, c.id).locked).map((c) => c.id))) out.push("the finalized markers do not match the plan");
  if (dom.contested !== sorted(CITIES.filter((c) => cityOf(plan, c.id).status === "Contested").map((c) => c.id))) out.push("the contested markers do not match the plan");
  if (dom.held !== sorted(hubsHeld.map((h) => h.id))) out.push("the held trade hubs do not match the plan");
  if (dom.unplaced !== sorted(hubs.filter((h) => !h.placed).map((h) => h.id))) out.push("the approximate trade hubs do not match the plan");
  const wantHubs = sorted(hubs.map((h) => `${h.id}:${h.level || "?"}`));
  if (dom.hubs !== wantHubs) out.push(`the map shows trade hubs ${dom.hubs || "none"}, the plan has ${wantHubs || "none"}`);
  const wantRoster = [...plan.alliances.map((a) => `${a.id}:${stats.perAlliance[a.id].cities}/${stats.perAlliance[a.id].cap}`), `__none:${stats.openCities}`].join(",");
  if (dom.roster !== wantRoster) out.push(`the alliance table reads ${dom.roster}, the plan says ${wantRoster}`);
  const wantLegend = plan.alliances.map((a) => `${a.id}:${a.tag}:${stats.perAlliance[a.id].cities}`).join(",");
  if (dom.legend !== wantLegend) out.push(`the strip of alliances under the map reads ${dom.legend}, the plan says ${wantLegend}`);
  if (dom.title !== plan.meta.title) out.push(`the title reads "${dom.title}", the plan says "${plan.meta.title}"`);
  if (truth.log[0] && !dom.activity.includes(truth.log[0].text)) out.push(`the latest change "${truth.log[0].text}" is not in Recent changes`);
  if (dom.blocked) out.push("shows the sign-in screen although this person is signed in");
  if (dom.lockNotice !== !!plan.meta.locked) out.push("the locked notice does not match the plan");
  if (dom.overflow > 0) out.push(`the page is ${dom.overflow}px wider than the screen`);
  if (dom.jumps.length) out.push(`the page jumped while this person was not touching it: ${[...new Set(dom.jumps)].slice(0, 3).join("; ")}`);
  return out;
}

async function checkpoint(label) {
  gate.paused = true;
  const waitStart = Date.now();
  while (!gate.quiet()) {
    if (Date.now() - waitStart > 150000) {
      const busy = people.filter((p) => !gate.idle.has(p.name) && !gate.done.has(p.name)).map((p) => `${p.name} (${p.doing || "between actions"})`);
      await anomaly(null, "checkpoint", `people did not finish what they were doing: ${busy.join(", ")}`);
      break;
    }
    await sleep(100);
  }
  const entry = { at: elapsed(), label };
  try {
    // A screen only shows the plan to someone signed in: anyone signed out a moment ago signs back in first.
    for (const p of people) {
      try {
        const s = await state(p);
        if (s.dialogs.some((d) => d !== "login-dialog")) await settle(p);
        await identity(p);
      } catch (err) {
        await anomaly(p, "checkpoint", `could not sign back in before the comparison: ${err.message}`);
      }
    }
    const token = await tokenOf(admin);
    let ms = -1;
    try {
      ms = await waitConverged(
        server.url,
        people.map((p) => [p.name, p.page]),
        { timeout: 25000, token },
      );
    } catch (err) {
      await anomaly(null, "checkpoint", err.message);
    }
    const truth = await serverState(server.url, token);
    for (const text of planProblems(truth.plan)) await anomaly(null, "checkpoint", `the stored plan is damaged: ${text}`);
    let bad = 0;
    for (const p of people) {
      for (const text of await compareScreen(p, truth)) {
        bad += 1;
        await anomaly(p, "checkpoint", `screen differs from the server: ${text}`);
      }
    }
    Object.assign(entry, { version: truth.version, ms, screens: people.length, differences: bad });
    console.log(`  [${entry.at}] ${label}: ${people.length} screens ${bad || ms < 0 ? "DIFFER from" : "match"} the server at change ${truth.version}${ms >= 0 ? ` (settled in ${ms} ms)` : ""} · ${Object.values(tally).reduce((n, o) => n + Object.values(o).reduce((a, b) => a + b, 0), 0)} actions · ${anomalies.length} anomalies`);
  } finally {
    checkpoints.push(entry);
    gate.paused = false;
  }
}

// ----------------------------------------------------------------- run

const pct = (list, q) => (list.length ? list.slice().sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))] : 0);

async function main() {
  rmSync(timelineFile, { force: true });
  console.log(`State 277 planner soak · seed ${seed} · ${opt.minutes} min · ${opt.users} browsers · ${opt.listeners} silent viewers`);
  server = await startServer({ port: opt.port });
  browser = await chromium.launch({ headless: !opt.headed });
  started = Date.now();

  // The admin opens the fresh planner first and chooses the admin passcode.
  const cast = CAST.slice(0, Math.max(2, Math.min(CAST.length, opt.users)));
  admin = await join(cast[0], 0);
  await admin.page.waitForSelector("#login-dialog[open]");
  await typeInto(admin, "#login-name", admin.name);
  await choose(admin, "#login-alliance", admin.alliance);
  await typeInto(admin, "#login-code", board.adminCode);
  await press(admin, "#login-submit", { what: "Create admin passcode" });
  await admin.page.waitForFunction(() => window.__planner.store.session.role === "admin", null, { timeout: 10000 });
  admin.signedInOnce = true;
  board.editCode = (await api(server.url, "/api/admin", { token: await tokenOf(admin) })).data.editCode;
  people = [admin];
  for (let i = 1; i < cast.length; i++) people.push(await join(cast[i], i));
  console.log(`  cast: ${people.map((p) => `${p.name} (${p.kind}, ${p.profile || `${p.viewport.width}x${p.viewport.height}`})`).join(", ")}`);

  const stopListeners = Array.from({ length: opt.listeners }, (_, i) => listener(i));
  deadline = Date.now() + opt.minutes * 60000;
  const lives = people.map((p) => live(p));
  lives.push(fuzzer());
  const checker = (async () => {
    let n = 0;
    while (Date.now() < deadline - opt.check * 500) {
      await sleep(opt.check * 1000);
      if (Date.now() >= deadline) break;
      await checkpoint(`check ${++n}`);
    }
  })();
  await Promise.all([...lives, checker]);
  await checkpoint("final check");
  stopListeners.forEach((stop) => stop());

  // Everyone who used the planner is in the sign-in log, and only the admin can read it.
  const signins = await api(server.url, "/api/admin/signins", { token: await tokenOf(admin) });
  if (signins.status !== 200) await anomaly(admin, "sign-in log", `the admin could not read the sign-in log (${signins.status})`);
  else {
    const { entries, total } = signins.data;
    for (const p of people) {
      const mine = entries.filter((e) => e.name === p.name && e.kind !== "refused");
      if (!mine.length && total <= entries.length) await anomaly(p, "sign-in log", "used the planner but is not in the sign-in log");
      const want = p.kind === "admin" ? "admin" : p.kind === "leader" ? "editor" : "";
      if (want && mine.length && !mine.some((e) => e.role === want)) await anomaly(p, "sign-in log", `is logged as ${[...new Set(mine.map((e) => e.role))].join(", ")}, never as ${want}`);
    }
    if (entries.some((e) => !e.name || !e.team)) await anomaly(null, "sign-in log", "an entry has no name or no alliance");
    if (entries.some((e) => e.role === "admin" && e.name !== admin.name)) await anomaly(null, "sign-in log", "someone other than the admin is logged as an admin");
    console.log(`  sign-in log: ${total} entries · ${entries.filter((e) => e.kind === "signin").length} sign-ins · ${entries.filter((e) => e.kind === "refused").length} wrong passcodes`);
  }
  for (const p of people.filter((x) => x.kind !== "admin").slice(0, 3)) {
    const peek = await api(server.url, "/api/admin/signins", { token: await tokenOf(p) });
    if (peek.status === 200) await anomaly(p, "sign-in log", "someone who is not an admin could read the sign-in log");
  }

  for (const p of people) await collectLatency(p);
  const lat = people.flatMap((p) => p.lat).filter((n) => n >= 0 && n < 60000);
  const truth = await serverState(server.url, await tokenOf(admin));
  const totalActions = Object.values(tally).reduce((n, o) => n + Object.values(o).reduce((a, b) => a + b, 0), 0);
  await admin.page.evaluate(() => window.scrollTo(0, 0));
  await admin.page.screenshot({ path: path.join(OUT, "simulate-final-desktop.png") }).catch(() => {});
  const phone = people.find((p) => p.device === "phone");
  if (phone) await phone.page.screenshot({ path: path.join(OUT, "simulate-final-phone.png") }).catch(() => {});

  const report = {
    verdict: anomalies.length || problems.length ? "FAIL" : "PASS",
    seed,
    minutes: opt.minutes,
    speed: opt.speed,
    people: people.map((p) => ({ name: p.name, kind: p.kind, device: p.profile || `${p.viewport.width}x${p.viewport.height}`, actions: p.actions })),
    silentViewers: opt.listeners,
    actions: totalActions,
    changesApplied: truth.version,
    changesHeardBySilentViewers: listenerOps,
    hostileRequests: fuzzCount,
    checkpoints,
    latencyMs: { samples: lat.length, median: pct(lat, 0.5), p95: pct(lat, 0.95), max: lat.length ? Math.max(...lat) : 0 },
    tally,
    slowestActionsMs: Object.fromEntries(Object.entries(durations).map(([k, v]) => [k, { median: pct(v, 0.5), max: Math.max(...v) }])),
    anomalies,
    problems,
  };
  writeFileSync(path.join(OUT, "simulate-report.json"), JSON.stringify(report, null, 2));

  console.log(`\n${report.verdict} · ${totalActions} actions by ${people.length} people · ${truth.version} changes applied · ${fuzzCount} hostile requests · ${checkpoints.length} comparisons`);
  console.log(`change reaches other screens in ${report.latencyMs.median} ms (median), ${report.latencyMs.p95} ms (95th), ${report.latencyMs.max} ms (worst) over ${lat.length} samples`);
  for (const [action, outcomes] of Object.entries(tally).sort()) console.log(`  ${action.padEnd(22)} ${Object.entries(outcomes).map(([k, v]) => `${k} ×${v}`).join(" · ")}`);
  if (anomalies.length) console.log(`\n${anomalies.length} anomalies:\n${anomalies.map((a) => `  ${a.n}. [${a.at}] ${a.who} · ${a.action}: ${a.message}`).join("\n")}`);
  if (problems.length) console.log(`\n${problems.length} browser problems:\n${problems.slice(0, 20).map((x) => `  ${x.who} · ${x.kind}: ${x.text}`).join("\n")}`);
  console.log(`\nReport: test/out/simulate-report.json · replay with --seed=${seed}`);

  await browser.close();
  await server.stop();
  server.cleanup();
  process.exit(report.verdict === "PASS" ? 0 : 1);
}

main().catch(async (err) => {
  console.error(err);
  await browser?.close().catch(() => {});
  await server?.stop().catch(() => {});
  process.exit(2);
});
