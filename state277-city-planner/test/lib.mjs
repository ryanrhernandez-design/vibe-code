// Shared helpers for the scenario tests and the multi-user simulator.

import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = path.join(ROOT, "test", "out");
mkdirSync(OUT, { recursive: true });

export function loadPlaywright() {
  try {
    return require("playwright");
  } catch {
    console.error("Playwright is needed to run this: npm i --no-save playwright && npx playwright install chromium");
    process.exit(2);
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Small seeded generator so a failing run can be replayed with --seed.
export function rng(seed) {
  let a = seed >>> 0 || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
    weighted(table) {
      const total = table.reduce((n, [w]) => n + w, 0);
      let roll = next() * total;
      for (const [w, value] of table) if ((roll -= w) < 0) return value;
      return table[table.length - 1][1];
    },
  };
}

export function args(defaults) {
  const out = { ...defaults };
  for (const a of process.argv.slice(2)) {
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a);
    if (!m) continue;
    const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const raw = m[2] ?? "true";
    out[key] = typeof defaults[key] === "number" ? Number(raw) : raw === "true" ? true : raw === "false" ? false : raw;
  }
  return out;
}

/** Starts the Worker locally with its own empty database. */
export async function startServer({ port = 8801, persist, env = {} } = {}) {
  const dir = persist || mkdtempSync(path.join(tmpdir(), "state277-"));
  const vars = Object.entries(env).flatMap(([k, v]) => ["--var", `${k}:${v}`]);
  const child = spawn("npx", ["wrangler", "dev", "--port", String(port), "--ip", "127.0.0.1", "--persist-to", dir, ...vars], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60000;
  for (;;) {
    try {
      const res = await fetch(`${url}/api/state`);
      if (res.ok || res.status === 401) break;
    } catch {
      /* not up yet */
    }
    if (child.exitCode !== null) throw new Error(`wrangler exited early:\n${log.slice(-2000)}`);
    if (Date.now() > deadline) throw new Error(`server did not start:\n${log.slice(-2000)}`);
    await sleep(400);
  }
  const stop = async () => {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      /* already gone */
    }
    await sleep(800);
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      /* already gone */
    }
  };
  return { url, dir, stop, log: () => log, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** JSON with keys sorted, so two plans built in a different order compare equal. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function api(url, pathName, { method = "GET", token, body } = {}) {
  const res = await fetch(url + pathName, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* not json */
  }
  return { status: res.status, data };
}

// ---------------------------------------------------------------- browser

const IGNORED_CONSOLE = [
  /Failed to load resource/i, // expected: 4xx answers and requests made while offline
  /net::ERR_/i,
  /WebSocket connection to/i,
  /fonts\.g(oogleapis|static)\.com/i,
];

/** Opens a page and records anything that would be a bug: script errors, console errors, 5xx. */
export async function openPage(context, url, name, problems) {
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push({ who: name, kind: "pageerror", text: e.message, stack: (e.stack || "").split("\n").slice(0, 4).join(" | ") }));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (IGNORED_CONSOLE.some((re) => re.test(text))) return;
    problems.push({ who: name, kind: "console", text });
  });
  page.on("response", (res) => {
    if (res.status() >= 500 && res.url().startsWith(url)) problems.push({ who: name, kind: "http", text: `${res.status()} ${res.url()}` });
  });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__planner && window.__planner.store.status.state !== "loading", null, { timeout: 15000 });
  return page;
}

export const snapshot = (page) => page.evaluate(() => window.__planner.snapshot());

export async function serverState(url, token) {
  const { data } = await api(url, "/api/state", { token });
  return data;
}

/**
 * Waits until no page has a change still on its way and every page shows exactly the
 * server's plan. Returns ms taken, or throws saying which page was behind.
 */
export async function waitConverged(url, pages, { timeout = 12000, token } = {}) {
  const started = Date.now();
  let last = "";
  for (;;) {
    let ok = true;
    const snaps = [];
    for (const [name, page] of pages) {
      try {
        const snap = await snapshot(page);
        snaps.push([name, snap]);
        if (snap.sending) {
          ok = false;
          last = `${name}: still sending a change`;
        }
      } catch {
        ok = false;
        last = `${name}: page not ready`;
      }
    }
    // Read the server after the pages: anything a page has finished sending is in this answer.
    const server = await serverState(url, token);
    const want = canonical(server.plan);
    for (const [name, snap] of snaps) {
      if (snap.version !== server.version || canonical(JSON.parse(snap.plan)) !== want) {
        ok = false;
        last = `${name}: page version ${snap.version}, server version ${server.version}, status ${snap.status}`;
      }
    }
    if (ok) return Date.now() - started;
    if (Date.now() - started > timeout) throw new Error(`pages did not converge within ${timeout} ms (${last})`);
    await sleep(150);
  }
}

// ----------------------------------------------------------- human input

/** A person, not a script: moves the pointer in, pauses, then presses. */
export async function humanClick(page, locator, r, { touch = false } = {}) {
  await locator.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
  const box = await locator.boundingBox();
  if (!box) throw new Error("target not visible");
  const x = box.x + box.width * (0.35 + r.next() * 0.3);
  const y = box.y + box.height * (0.35 + r.next() * 0.3);
  if (touch) {
    await page.touchscreen.tap(x, y);
  } else {
    await page.mouse.move(x, y, { steps: r.int(4, 12) });
    await sleep(r.int(20, 90));
    await page.mouse.down();
    await sleep(r.int(30, 110));
    await page.mouse.up();
  }
}

export async function humanType(locator, text, r) {
  await locator.fill("");
  await locator.pressSequentially(text, { delay: r.int(15, 60) });
}

/** Two-finger pinch on a phone, sent as real touch points. */
export async function pinch(page, cdp, center, fromGap, toGap, steps = 8) {
  const points = (gap) => [
    { x: center.x - gap / 2, y: center.y, id: 1 },
    { x: center.x + gap / 2, y: center.y, id: 2 },
  ];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(fromGap) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(fromGap + ((toGap - fromGap) * i) / steps) });
    await sleep(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

/** Map items (cities, hubs) a person would actually tap right now: wholly in view, nothing lying over any part. */
export function tappable(page, kind = "city") {
  return page.evaluate((k) => {
    const out = [];
    const selector = k === "hub" ? ".hub" : ".marker";
    const stage = document.getElementById("map-stage").getBoundingClientRect();
    for (const node of document.querySelectorAll(selector)) {
      const box = node.getBoundingClientRect();
      if (box.width === 0) continue;
      // People do not aim at a label that is cut off by the edge of the map or half under the sheet.
      if (box.left < stage.left + 2 || box.right > stage.right - 2 || box.top < Math.max(stage.top, 0) + 2 || box.bottom > Math.min(stage.bottom, innerHeight) - 2) continue;
      const points = [
        [box.left + box.width / 2, box.top + box.height / 2],
        [box.left + 2, box.top + 2],
        [box.right - 2, box.top + 2],
        [box.left + 2, box.bottom - 2],
        [box.right - 2, box.bottom - 2],
      ];
      const clear = points.every(([x, y], i) => {
        const top = document.elementFromPoint(x, y);
        if (!top) return false;
        // The middle must be the item itself; the corners only need to be map, not a sheet, toast or dialog.
        return i === 0 ? top.closest("[data-id]") === node : !!top.closest("#map-stage");
      });
      if (clear) out.push(node.dataset.id);
    }
    return out;
  }, kind);
}
