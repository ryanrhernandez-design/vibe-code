// Scripted multi-user scenarios. Four people share one plan: an admin on a desktop,
// two leaders (desktop and phone) and a viewer on a phone. Each scenario checks one
// promise the planner makes. Run with: npm run test:scenarios

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { OUT, loadPlaywright, startServer, openPage, snapshot, serverState, waitConverged, api, sleep, pinch, args } from "./lib.mjs";

const { chromium, devices } = loadPlaywright();
const opt = args({ port: 8811, only: "", headed: false });

const ADMIN_CODE = "scenario-admin-277";
const results = [];
const problems = [];
let server;
let browser;
let admin, leaderA, leaderB, viewer; // pages
let ctx = {};
let editCode = "";
let tokens = {};

const pages = () => [
  ["admin", admin],
  ["leaderA", leaderA],
  ["leaderB", leaderB],
  ["viewer", viewer],
];

function assert(cond, message) {
  if (!cond) throw new Error(message);
}
const equal = (a, b, message) => assert(a === b, `${message}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);

async function scenario(name, fn) {
  if (opt.only && !name.toLowerCase().includes(String(opt.only).toLowerCase())) return;
  const before = problems.length;
  const started = Date.now();
  try {
    await fn();
    const fresh = problems.slice(before);
    if (fresh.length) throw new Error(`page reported a problem: ${JSON.stringify(fresh[0])}`);
    results.push({ name, ok: true, ms: Date.now() - started });
    console.log(`  ok   ${name} (${Date.now() - started} ms)`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    console.log(`  FAIL ${name}\n       ${err.message}`);
    const slug = name.replace(/[^a-z0-9]+/gi, "-").slice(0, 60);
    for (const [who, page] of pages()) {
      if (page) await page.screenshot({ path: path.join(OUT, `fail-${slug}-${who}.png`) }).catch(() => {});
    }
  }
}

const role = (page) => page.evaluate(() => window.__planner.store.session.role);
const planOf = async (page) => JSON.parse((await snapshot(page)).plan);
const city = async (page, id) => (await planOf(page)).cities[id] || {};
const waitRole = (page, want) => page.waitForFunction((w) => window.__planner.store.session.role === w, want, { timeout: 8000 });
const converge = (timeout = 12000) => waitConverged(server.url, pages(), { timeout, token: tokens.admin });

async function signIn(page, { name, alliance = "", code }) {
  await page.click("#account-button");
  await page.fill("#login-name", name);
  if (alliance) await page.selectOption("#login-alliance", alliance);
  await page.fill("#login-code", code);
  await page.click("#login-submit");
}

async function openCity(page, id, touch = false) {
  const marker = page.locator(`.marker[data-id="${id}"]`);
  await marker.scrollIntoViewIfNeeded();
  if (touch) await marker.tap();
  else await marker.click();
  await page.waitForFunction((want) => window.__planner.ui.selected === want, id, { timeout: 4000 });
}

async function closeEditor(page) {
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
}

// The territory colour fades in, so wait for the fade to finish before reading it.
async function fillOf(page, id, want) {
  const read = () => page.evaluate((cid) => getComputedStyle(document.querySelector(`.cell[data-id="${cid}"]`)).fill, id);
  for (let i = 0; i < 30 && (await read()) !== want; i++) await sleep(100);
  return read();
}
// A <fieldset disabled> switches off every control inside it.
const fieldsOff = (page, id = "city-fields") => page.evaluate((fid) => document.getElementById(fid).disabled, id);
const rgb = (hex) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
const tokenOf = (page) => page.evaluate(() => window.__planner.store.token);

async function openAdmin() {
  await admin.click("#open-admin");
  await admin.waitForSelector("#admin-dialog[open]");
  await sleep(250);
}

async function main() {
  console.log("Starting a local server with an empty database");
  server = await startServer({ port: opt.port });
  browser = await chromium.launch({ headless: !opt.headed });
  ctx.admin = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
  ctx.leaderA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  ctx.leaderB = await browser.newContext({ ...devices["iPhone 13"] });
  ctx.viewer = await browser.newContext({ ...devices["Pixel 7"] });

  console.log("Scenarios");

  await scenario("first visit sets up the admin passcode", async () => {
    admin = await openPage(ctx.admin, server.url, "admin", problems);
    await admin.waitForSelector("#login-dialog[open]");
    equal(await admin.textContent("#login-title"), "Set up this planner", "setup title");
    await admin.fill("#login-name", "Ryan");
    await admin.fill("#login-code", "short");
    await admin.click("#login-submit");
    await admin.waitForSelector("#login-error:not([hidden])");
    assert((await admin.textContent("#login-error")).includes("at least 8"), "a short admin passcode is refused");
    await admin.fill("#login-code", ADMIN_CODE);
    await admin.click("#login-submit");
    await waitRole(admin, "admin");
    tokens.admin = await tokenOf(admin);
    await openAdmin();
    editCode = await admin.inputValue("#admin-edit-code");
    assert(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(editCode), `leader passcode was generated (${editCode})`);
    await admin.click("#admin-dialog [data-close]");
    leaderA = await openPage(ctx.leaderA, server.url, "leaderA", problems);
    leaderB = await openPage(ctx.leaderB, server.url, "leaderB", problems);
    viewer = await openPage(ctx.viewer, server.url, "viewer", problems);
    equal(await leaderA.locator("#login-dialog[open]").count(), 0, "no setup prompt once an admin exists");
  });

  await scenario("a wrong passcode is refused and the right one signs a leader in", async () => {
    await signIn(leaderA, { name: "Kira", alliance: "embr", code: "not-the-code" });
    await leaderA.waitForSelector("#login-error:not([hidden])");
    assert((await leaderA.textContent("#login-error")).includes("not right"), "wrong passcode message");
    equal(await role(leaderA), "guest", "still a guest");
    await leaderA.fill("#login-code", editCode);
    await leaderA.click("#login-submit");
    await waitRole(leaderA, "editor");
    assert((await leaderA.textContent("#account-button")).includes("Kira"), "account button shows the name");
    await signIn(leaderB, { name: "Mako", alliance: "nmvm", code: editCode });
    await waitRole(leaderB, "editor");
    tokens.leaderA = await tokenOf(leaderA);
    tokens.leaderB = await tokenOf(leaderB);
  });

  await scenario("a guest sees the plan but cannot change it", async () => {
    await openCity(viewer, "A12", true);
    assert(await fieldsOff(viewer), "fields are disabled for a guest");
    assert(await viewer.locator("#city-planned").isDisabled(), "the alliance picker cannot be used");
    assert(await viewer.locator("#city-actions").isHidden(), "no save button for a guest");
    assert(await viewer.locator("#editor-signin").isVisible(), "guest is offered sign in");
    const res = await api(server.url, "/api/op", { method: "POST", body: { op: { t: "city", id: "A12", patch: { planned: "stry" } } } });
    equal(res.status, 403, "the server refuses a guest write");
    await closeEditor(viewer);
  });

  await scenario("a leader's change shows on every screen", async () => {
    await openCity(leaderA, "A5");
    await leaderA.selectOption("#city-planned", "stry");
    equal(await leaderA.inputValue("#city-status"), "Proposed", "status moves to Proposed when an alliance is chosen");
    await leaderA.click("#save-city");
    const ms = await converge();
    console.log(`       every screen matched the server ${ms} ms after the save`);
    for (const [who, page] of pages()) {
      equal(await fillOf(page, "A5", rgb("#2346c4")), rgb("#2346c4"), `${who} paints A5 in STRY royal navy`);
      equal(await page.textContent("#stat-assigned"), "1", `${who} shows one assigned city`);
    }
    assert((await viewer.textContent("#ticker-text")).includes("A5"), "the ticker names the change");
    assert((await viewer.textContent("#activity")).includes("Kira"), "the log names who did it");
  });

  await scenario("two leaders editing different fields of one city both keep their change", async () => {
    await openCity(leaderA, "B4");
    await openCity(leaderB, "B4", true);
    await leaderA.fill("#city-notes", "Kira: rally here at reset");
    await leaderB.selectOption("#city-priority", "high");
    await leaderA.click("#save-city");
    await leaderB.waitForFunction(() => document.getElementById("form-hint").dataset.kind === "conflict", null, { timeout: 5000 });
    assert((await leaderB.textContent("#form-hint")).includes("Someone else"), "the second leader is told the city changed under them");
    equal(await leaderB.inputValue("#city-priority"), "high", "their unsaved choice is still in the form");
    await leaderB.click("#save-city");
    await converge();
    const record = await city(admin, "B4");
    equal(record.notes, "Kira: rally here at reset", "first leader's notes survive");
    equal(record.priority, "high", "second leader's priority survives");
    await closeEditor(leaderB);
  });

  await scenario("two leaders saving the same field at the same moment end up agreeing", async () => {
    await openCity(leaderA, "C1");
    await openCity(leaderB, "C1", true);
    await leaderA.selectOption("#city-planned", "embr");
    await leaderB.selectOption("#city-planned", "nmvm");
    await Promise.all([leaderA.click("#save-city"), leaderB.locator("#save-city").tap()]);
    await converge();
    const want = (await serverState(server.url)).plan.cities.C1.planned;
    assert(["embr", "nmvm"].includes(want), "one of the two answers won");
    for (const [who, page] of pages()) equal((await city(page, "C1")).planned, want, `${who} agrees on C1`);
    await closeEditor(leaderB);
  });

  await scenario("a form being edited shows what Save will leave: untouched fields follow the plan, edited ones stay", async () => {
    const op = (patch) => api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "city", id: "B6", patch } } });
    equal((await op({ planned: "embr", status: "Proposed", priority: "normal", notes: "" })).status, 200, "the city starts as EMBR's");
    await converge();
    await openCity(leaderA, "B6");
    // The leader picks the alliance the city already has, then writes a note.
    await leaderA.selectOption("#city-planned", "embr");
    await leaderA.fill("#city-notes", "Kira: ours since day one");
    // Meanwhile someone else gives the city to STRY and raises its priority.
    equal((await op({ planned: "stry", priority: "high" })).status, 200, "someone else changes the same city");
    await leaderA.waitForFunction(() => document.getElementById("city-priority").value === "high", null, { timeout: 5000 });
    equal(await leaderA.inputValue("#city-priority"), "high", "a field the leader did not touch follows the plan");
    equal(await leaderA.inputValue("#city-planned"), "embr", "the field they chose stays as they chose it");
    equal(await leaderA.inputValue("#city-notes"), "Kira: ours since day one", "and so does what they typed");
    assert((await leaderA.textContent("#form-hint")).includes("Someone else"), "they are told the city changed under them");
    await leaderA.click("#save-city");
    await converge();
    const record = await city(admin, "B6");
    equal(record.planned, "embr", "Save leaves what the form showed, not the value it replaced without saying");
    equal(record.notes, "Kira: ours since day one", "with the note");
    equal(record.priority, "high", "and the other person's untouched change survives");
    equal(await leaderA.inputValue("#city-planned"), "embr", "the form agrees with the plan after saving");
    await closeEditor(leaderA);
    await op({ planned: "", status: "Unassigned", priority: "normal", notes: "" });
    await converge();
  });

  await scenario("quick assign gives a city away with one tap", async () => {
    await leaderB.click("#toolbar-wrap > summary");
    await leaderB.selectOption("#paint", "nmvm");
    await leaderB.click("#toolbar-wrap > summary");
    for (const id of ["A33", "A38", "A30"]) {
      const marker = leaderB.locator(`.marker[data-id="${id}"]`);
      await marker.scrollIntoViewIfNeeded();
      await marker.tap();
      await leaderB.waitForFunction((cid) => JSON.parse(window.__planner.snapshot().plan).cities[cid]?.planned === "nmvm", id, { timeout: 5000 });
    }
    assert(await leaderB.locator("#chip-assign").isVisible(), "the status strip says quick assign is on");
    assert((await leaderB.textContent("#chip-assign")).includes("NMVM"), "and for which alliance");
    await leaderB.click("#toolbar-wrap > summary");
    await leaderB.selectOption("#paint", "");
    await leaderB.click("#toolbar-wrap > summary");
    await converge();
    equal((await city(admin, "A38")).status, "Proposed", "painted cities are marked Proposed");
  });

  await scenario("a finalized city can only be changed by an admin", async () => {
    await openCity(admin, "D1");
    await admin.selectOption("#city-planned", "sa01");
    await admin.selectOption("#city-status", "Confirmed");
    await admin.check("#city-locked");
    await admin.click("#save-city");
    await converge();
    await openCity(leaderA, "D1");
    assert(await fieldsOff(leaderA), "a leader cannot edit a finalized city");
    assert((await leaderA.textContent("#form-hint")).includes("Finalized"), "and is told why");
    const res = await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op: { t: "city", id: "D1", patch: { planned: "embr" } } } });
    equal(res.status, 400, "the server also refuses it");
    assert(res.data.error.includes("finalized"), "with a clear reason");
    const sneak = await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op: { t: "city", id: "A1", patch: { locked: true, notes: "x" } } } });
    equal(sneak.status, 200, "a leader's other fields save");
    await converge();
    equal(!!(await city(admin, "A1")).locked, false, "but a leader cannot finalize a city");
    assert(await admin.locator(`.marker[data-id="D1"].locked`).count(), "the map marks D1 as finalized");
  });

  await scenario("locking the plan freezes leaders at once", async () => {
    await openCity(leaderA, "A3");
    assert(!(await fieldsOff(leaderA)), "editable before the lock");
    await openAdmin();
    await admin.check("#admin-locked");
    await admin.click("#save-meta");
    await admin.click("#admin-dialog [data-close]");
    await leaderA.waitForFunction(() => document.getElementById("city-fields").disabled, null, { timeout: 5000 });
    assert(await leaderA.locator("#chip-locked").isVisible(), "everyone sees the plan is locked");
    assert(await viewer.locator("#chip-locked").isVisible(), "guests included");
    assert(await leaderA.locator("#paint").isDisabled(), "quick assign is switched off while locked");
    const res = await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op: { t: "city", id: "A3", patch: { planned: "embr" } } } });
    equal(res.status, 400, "the server refuses leader edits while locked");
    await openAdmin();
    await admin.uncheck("#admin-locked");
    await admin.click("#save-meta");
    await admin.click("#admin-dialog [data-close]");
    await leaderA.waitForFunction(() => !document.getElementById("city-fields").disabled, null, { timeout: 5000 });
  });

  await scenario("nothing moves under your finger when the admin locks the plan, posts a notice or renames it", async () => {
    await openCity(leaderA, "A14");
    await openCity(leaderB, "A14", true);
    await sleep(800); // let the phone finish sliding the editor up and scrolling the map into place
    // Where things sit on the glass: this is what a finger aims at.
    const where = (page) =>
      page.evaluate(() => {
        const top = (node) => Math.round(node.getBoundingClientRect().top);
        const id = (name) => top(document.getElementById(name));
        return JSON.stringify({ map: id("map-frame"), stats: id("stat-assigned"), status: id("city-status"), notes: id("city-notes"), a14: top(document.querySelector('.marker[data-id="A14"]')) });
      });
    const before = { leaderA: await where(leaderA), leaderB: await where(leaderB), viewer: await where(viewer) };
    const send = (patch) => api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "meta", patch } } });
    const steps = [
      ["locking", { locked: true }],
      ["a long notice", { note: "War starts Saturday 14:00 server time. Capital push is week 3, nobody hits early. Read the pinned message before moving." }],
      ["a long title", { title: "State 277 City Plan for the winter season, second draft" }],
      ["unlocking", { locked: false }],
      ["removing the notice", { note: "", title: "State 277 City Plan" }],
    ];
    for (const [what, patch] of steps) {
      await send(patch);
      await converge();
      for (const [who, page] of [["leaderA", leaderA], ["leaderB", leaderB], ["viewer", viewer]]) equal(await where(page), before[who], `${who}: positions after ${what}`);
    }
    await closeEditor(leaderA);
    await closeEditor(leaderB);
  });

  await scenario("tablets: an open record stays put when the plan is locked, the city finalized or changed by others", async () => {
    // On a tablet the sheet is only as tall as the form, so any row that came or went would move it.
    const tablet = await browser.newContext({ ...devices["iPad Mini"] });
    const page = await openPage(tablet, server.url, "tablet leader", problems);
    await signIn(page, { name: "Tess", alliance: "st3m", code: editCode });
    await page.waitForFunction(() => window.__planner.store.session.role === "editor", null, { timeout: 5000 });
    await sleep(400);
    const send = (op) => api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op } });
    const where = () =>
      page.evaluate(() => {
        const top = (name) => {
          const node = document.getElementById(name);
          return node.getClientRects().length ? Math.round(node.getBoundingClientRect().top) : null;
        };
        const names = window.__planner.ui.selected.startsWith("H") ? ["close-hub", "hub-holder", "hub-notes", "save-hub"] : ["close-editor", "city-planned", "city-notes", "save-city"];
        return JSON.stringify(Object.fromEntries(names.map((n) => [n, top(n)])));
      });
    const settle = async () => {
      await waitConverged(server.url, [...pages(), ["tablet", page]], { token: tokens.admin });
      await sleep(250);
    };

    await page.locator('.marker[data-id="A20"]').tap();
    await page.waitForFunction(() => window.__planner.ui.selected === "A20", null, { timeout: 4000 });
    await sleep(900);
    const city = await where();
    assert(!city.includes("null"), `close, fields and Save are all on the sheet (${city})`);
    const citySteps = [
      ["the plan is locked", { t: "meta", patch: { locked: true } }, true],
      ["the plan is unlocked", { t: "meta", patch: { locked: false } }, false],
      ["another leader changes the city", { t: "city", id: "A20", patch: { notes: "Scouted, two garrisons" } }, false],
      ["the admin finalizes the city", { t: "city", id: "A20", patch: { locked: true } }, true],
      ["the admin reopens the city", { t: "city", id: "A20", patch: { locked: false, notes: "" } }, false],
    ];
    for (const [what, op, readOnly] of citySteps) {
      await send(op);
      await settle();
      equal(await where(), city, `positions on the glass after ${what}`);
      equal(await page.locator("#save-city").isDisabled(), readOnly, `Save is ${readOnly ? "off" : "on"} after ${what}`);
      equal(await fieldsOff(page, "city-fields"), readOnly, `fields are ${readOnly ? "off" : "on"} after ${what}`);
    }
    await page.locator("#close-editor").tap();
    await page.waitForFunction(() => window.__planner.ui.selected === "", null, { timeout: 4000 });

    await sleep(450);
    await page.locator('.hub[data-id="H2"]').tap();
    await page.waitForFunction(() => window.__planner.ui.selected === "H2", null, { timeout: 4000 });
    await sleep(900);
    const hub = await where();
    assert(!hub.includes("null"), `close, fields and Save are all on the hub sheet (${hub})`);
    const spot = (await serverState(server.url, tokens.admin)).plan.hubs?.H2 || {};
    const hubSteps = [
      ["the plan is locked", { t: "meta", patch: { locked: true } }],
      ["the plan is unlocked", { t: "meta", patch: { locked: false } }],
      ["the admin confirms where the hub is", { t: "hubMove", id: "H2", x: 75, y: 68.4 }],
      ["the admin sets the hub's level", { t: "hub", id: "H2", patch: { level: 2 } }],
      ["another leader plans the hub", { t: "hub", id: "H2", patch: { notes: "Hold with two rallies" } }],
      ["the admin adds another hub", { t: "hubAdd", id: "H9", level: 1, x: 30, y: 30 }],
      ["the admin removes that hub again", { t: "hubRemove", id: "H9" }],
    ];
    for (const [what, op] of hubSteps) {
      const res = await send(op);
      equal(res.status, 200, `${what}: the server took the change`);
      await settle();
      equal(await where(), hub, `hub sheet positions on the glass after ${what}`);
    }
    await send({ t: "hub", id: "H2", patch: { notes: spot.notes || "", level: 1 } });
    await page.locator("#close-hub").tap();
    await page.waitForFunction(() => window.__planner.ui.selected === "", null, { timeout: 4000 });
    await converge();
    await tablet.close();
  });

  await scenario("removing an alliance clears it from every city", async () => {
    await admin.click("#manage-alliances");
    await admin.fill("#new-tag", "TEST");
    await admin.fill("#new-name", "Temporary Squad");
    await admin.click('#alliance-add button[type="submit"]');
    await admin.waitForFunction(() => JSON.parse(window.__planner.snapshot().plan).alliances.some((a) => a.id === "test"), null, { timeout: 5000 });
    await converge();
    await openCity(leaderA, "A10");
    await leaderA.selectOption("#city-planned", "test");
    await leaderA.click("#save-city");
    await converge();
    equal((await city(viewer, "A10")).planned, "test", "the new alliance can be planned");
    equal(await admin.locator('.alliance-item[data-alliance="test"]').count(), 1, "the new alliance has a row in the Manage dialog");
    await admin.click('.alliance-item[data-alliance="test"] button');
    assert((await admin.textContent("#confirm-text")).includes("used on one or more cities"), "the admin is warned it is in use");
    await admin.click("#confirm-yes");
    await converge();
    for (const [who, page] of pages()) {
      equal((await city(page, "A10")).planned, "", `${who}: A10 is open again`);
      equal(await page.locator('#city-planned option[value="test"]').count(), 0, `${who}: the alliance is gone from the lists`);
    }
    equal(await admin.locator('.alliance-item[data-alliance="test"]').count(), 0, "its row is gone from the Manage dialog");
    // Giving one alliance another's starting corner moves the corner: the other row must show that at once.
    await admin.selectOption('.alliance-item[data-alliance="st3m"] select', "tr");
    await admin.waitForFunction(() => JSON.parse(window.__planner.snapshot().plan).alliances.find((a) => a.id === "st3m").corner === "tr", null, { timeout: 5000 });
    equal(await admin.inputValue('.alliance-item[data-alliance="stry"] select'), "", "STRY's row shows it lost the corner");
    await admin.selectOption('.alliance-item[data-alliance="stry"] select', "tr");
    await admin.waitForFunction(() => JSON.parse(window.__planner.snapshot().plan).alliances.find((a) => a.id === "stry").corner === "tr", null, { timeout: 5000 });
    equal(await admin.inputValue('.alliance-item[data-alliance="st3m"] select'), "", "and ST3M's row shows it gave it back");
    // An emptied tag is refused and the row goes back to what is saved.
    await admin.fill('.alliance-item[data-alliance="sdk1"] input[aria-label="Alliance tag"]', "");
    await admin.press('.alliance-item[data-alliance="sdk1"] input[aria-label="Alliance tag"]', "Tab");
    await admin.waitForSelector("#alliance-error:not([hidden])");
    equal(await admin.inputValue('.alliance-item[data-alliance="sdk1"] input[aria-label="Alliance tag"]'), "SDK1", "the tag is restored");
    await admin.click("#alliance-dialog [data-close]");
  });

  await scenario("moving a city redraws the territories for everyone", async () => {
    const before = await viewer.getAttribute('.cell[data-id="A8"]', "d");
    await openAdmin();
    await admin.click("#toggle-move");
    await admin.waitForSelector("#map-mode:not([hidden])");
    const box = await admin.locator('.marker[data-id="A8"]').boundingBox();
    await admin.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await admin.mouse.down();
    await admin.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 22, { steps: 10 });
    await admin.mouse.up();
    await admin.waitForFunction(() => !!JSON.parse(window.__planner.snapshot().plan).layout.A8, null, { timeout: 5000 });
    await converge();
    assert((await viewer.getAttribute('.cell[data-id="A8"]', "d")) !== before, "the viewer's territory shape changed");
    // Trade hubs move the same way and stop being "position approximate".
    equal(await viewer.locator('.hub[data-id="H1"].unplaced').count(), 1, "a hub placed from a screenshot is shown as approximate");
    const hub = await admin.locator('.hub[data-id="H1"]').boundingBox();
    await admin.mouse.move(hub.x + hub.width / 2, hub.y + hub.height / 2);
    await admin.mouse.down();
    await admin.mouse.move(hub.x + hub.width / 2 - 26, hub.y + hub.height / 2 + 14, { steps: 8 });
    await admin.mouse.up();
    await admin.waitForFunction(() => !JSON.parse(window.__planner.snapshot().plan).hubs.H1?.approx, null, { timeout: 5000 });
    await admin.click("#move-done");
    await converge();
    equal(await viewer.locator('.hub[data-id="H1"].unplaced').count(), 0, "the hub the admin dragged is no longer shown as approximate");
    equal(await viewer.locator('.hub[data-id="H3"].unplaced').count(), 1, "the others still are");
  });

  await scenario("a trade hub can be planned for an alliance", async () => {
    await leaderA.locator('.hub[data-id="H3"]').click();
    await leaderA.waitForFunction(() => window.__planner.ui.selected === "H3");
    await leaderA.selectOption("#hub-holder", "embr");
    await leaderA.fill("#hub-coords", "X:640 Y:402");
    await leaderA.click("#save-hub");
    await converge();
    equal((await planOf(viewer)).hubs.H3.holder, "embr", "viewer sees the hub's planned holder");
    equal(await viewer.textContent("#stat-hubs").catch(() => ""), "1 / 3", "hub count readout");
  });

  await scenario("the admin adds a trade hub, sets its level and takes it off again", async () => {
    equal(await viewer.locator(".hub[data-id]").count(), 3, "the map starts with the three hubs seen in the game");
    equal((await viewer.textContent('.hub[data-id="H3"] text')).trim(), "?", "a hub whose level nobody has read yet shows a question mark");
    await openAdmin();
    await admin.click("#toggle-move");
    await admin.waitForSelector("#map-mode:not([hidden])");
    await admin.click("#add-hub");
    await admin.waitForFunction(() => !!JSON.parse(window.__planner.snapshot().plan).hubs.H4, null, { timeout: 5000 });
    await admin.click("#move-done");
    await converge();
    equal(await viewer.locator('.hub[data-id="H4"]').count(), 1, "the new hub appears on a viewer's map");
    equal(await leaderB.locator('.hub[data-id="H4"]').count(), 1, "and on a phone");
    equal(await viewer.textContent("#stat-hubs"), "1 / 4", "the hub count grows");
    const born = (await planOf(viewer)).hubs.H4;
    const boxes = await admin.evaluate(() => {
      const box = (node) => node.getBoundingClientRect();
      const hub = box(document.querySelector('.hub[data-id="H4"] .diamond'));
      const cx = hub.left + hub.width / 2;
      const cy = hub.top + hub.height / 2;
      return { hit: document.elementFromPoint(cx, cy)?.closest("[data-id]")?.dataset.id || "" };
    });
    equal(boxes.hit, "H4", "the new hub lands where nothing covers it");

    // The admin reads the level in the game and sets it; leaders plan hubs but cannot change the list.
    await admin.locator('.hub[data-id="H4"]').click();
    await admin.waitForFunction(() => window.__planner.ui.selected === "H4");
    equal(await admin.locator("#hub-level-field").isVisible(), true, "the admin is offered the level");
    await admin.selectOption("#hub-level-select", "2");
    await admin.click("#save-hub");
    await converge();
    equal((await viewer.textContent('.hub[data-id="H4"] text')).trim(), "2", "the level shows on the map for everyone");
    await leaderA.locator('.hub[data-id="H4"]').click();
    await leaderA.waitForFunction(() => window.__planner.ui.selected === "H4");
    equal(await leaderA.locator("#hub-level-field").isVisible(), false, "a leader is not offered the level");
    equal(await leaderA.locator("#remove-hub").isVisible(), false, "or the Remove button");
    for (const op of [
      { t: "hubAdd", id: "H5", level: 1, x: 40, y: 40 },
      { t: "hubRemove", id: "H4" },
      { t: "hubMove", id: "H4", x: 10, y: 10 },
      { t: "hub", id: "H4", patch: { level: 3 } },
    ]) {
      const res = await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op } });
      equal(res.status, 400, `a leader's ${op.t} is refused`);
    }
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "hubAdd", id: "H4", level: 1, x: 40, y: 40 } } })).status, 400, "a hub cannot be added twice");
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "hub", id: "H20", patch: { notes: "x" } } } })).status, 400, "a hub that is not on the map cannot be planned");
    const kept = (await serverState(server.url, tokens.admin)).plan.hubs;
    equal(JSON.stringify([kept.H4.x, kept.H4.y, kept.H4.level, !!kept.H5]), JSON.stringify([born.x, born.y, 2, false]), "none of that changed the plan");

    // A leader plans it; then the admin finds it was a mistake and removes it while the leader has it open.
    await leaderA.selectOption("#hub-holder", "stry");
    await leaderA.click("#save-hub");
    await converge();
    equal(await viewer.textContent("#stat-hubs"), "2 / 4", "the plan for the new hub counts");
    await admin.click("#remove-hub");
    await admin.waitForSelector("#confirm-dialog[open]");
    await admin.click("#confirm-yes");
    await converge();
    for (const [name, page] of pages()) equal(await page.locator('.hub[data-id="H4"]').count(), 0, `the hub is gone from ${name}'s map`);
    equal(await viewer.textContent("#stat-hubs"), "1 / 3", "the count drops back");
    equal(await admin.evaluate(() => window.__planner.ui.selected), "", "the admin's sheet closed");
    equal(await leaderA.evaluate(() => window.__planner.ui.selected), "", "the leader's open record closed");
    assert((await leaderA.textContent("#toast")).includes("H4 was removed"), "and the leader is told why");
    assert(!("H4" in (await serverState(server.url, tokens.admin)).plan.hubs), "nothing of the hub is left on the server");
  });

  await scenario("drafting from the starting corners proposes every open city", async () => {
    await openAdmin();
    await admin.click("#draft-corners");
    assert((await admin.textContent("#confirm-text")).includes("cities without a plan"), "the admin confirms first");
    await admin.click("#confirm-yes");
    await converge(15000);
    const plan = await planOf(viewer);
    equal(plan.cities.A6.planned, "embr", "top left corner goes to EMBR");
    equal(plan.cities.A7.planned, "stry", "top right corner goes to STRY");
    equal(plan.cities.A33.planned, "nmvm", "bottom left corner goes to NMVM");
    equal(plan.cities.A36.planned, "sa01", "bottom right corner goes to SA01");
    equal(plan.cities.Capital?.planned || "", "", "the Capital is left open");
    equal(plan.cities.D1.planned, "sa01", "a finalized city is not touched");
    equal(await viewer.textContent("#stat-unassigned"), "1", "only the Capital is unassigned");
    assert((await viewer.locator("#routes .route").count()) >= 4, "advance routes are drawn from each corner");
  });

  await scenario("going offline says so, refuses the save, then catches up", async () => {
    await openCity(leaderB, "B9", true);
    await ctx.leaderB.setOffline(true);
    await leaderB.waitForFunction(() => window.__planner.store.status.state === "offline", null, { timeout: 8000 });
    await leaderB.fill("#city-notes", "typed with no signal");
    await leaderB.locator("#save-city").tap();
    await leaderB.waitForSelector("#toast.bad:not([hidden])", { timeout: 5000 });
    assert((await leaderB.textContent("#toast")).includes("No connection"), "the failed save is explained");
    equal(await leaderB.inputValue("#city-notes"), "typed with no signal", "what they typed is still there");
    await openCity(leaderA, "A20");
    await leaderA.selectOption("#city-status", "Confirmed");
    await leaderA.click("#save-city");
    await sleep(600);
    await ctx.leaderB.setOffline(false);
    await leaderB.waitForFunction(() => window.__planner.store.status.state === "live", null, { timeout: 15000 });
    await leaderB.locator("#save-city").tap();
    await converge(15000);
    equal((await city(admin, "B9")).notes, "typed with no signal", "the retried save went through");
    equal((await city(leaderB, "A20")).status, "Confirmed", "and the phone caught up with what it missed");
    await closeEditor(leaderB);
  });

  await scenario("a reload keeps you signed in and shows the same plan", async () => {
    await leaderA.reload();
    await leaderA.waitForFunction(() => window.__planner && window.__planner.store.status.state === "live", null, { timeout: 15000 });
    equal(await role(leaderA), "editor", "still a leader after reload");
    await converge();
  });

  let exported = "";
  await scenario("export, wipe and import brings the plan back", async () => {
    const [download] = await Promise.all([admin.waitForEvent("download"), admin.click("#export-json")]);
    exported = path.join(OUT, "scenario-export.json");
    await download.saveAs(exported);
    const file = JSON.parse(readFileSync(exported, "utf8"));
    equal(file.state, 277, "the export says which state it is");
    const before = await planOf(admin);
    await openAdmin();
    await admin.click("#reset-plan");
    await admin.click("#confirm-yes");
    await converge();
    equal(await viewer.textContent("#stat-assigned"), "0", "everything is cleared for everyone");
    equal((await planOf(viewer)).alliances.length, before.alliances.length, "the roster survives a clear");
    const cleared = (await planOf(viewer)).hubs;
    equal(Object.keys(cleared).sort().join(","), "H1,H2,H3", "the hubs stay on the map through a clear");
    equal(cleared.H1.x, before.hubs.H1.x, "where the admin put them");
    equal(cleared.H3.holder || "", "", "with nothing planned for them");
    await openAdmin();
    await admin.setInputFiles("#import-file", exported);
    await admin.waitForSelector("#confirm-dialog[open]");
    await admin.click("#confirm-yes");
    await converge(15000);
    const after = await planOf(viewer);
    for (const id of ["A5", "B4", "C1", "D1", "A33", "B9"]) {
      for (const key of ["planned", "status", "priority", "notes", "locked"]) {
        equal(after.cities[id]?.[key], before.cities[id]?.[key], `${id}.${key} restored`);
      }
    }
    equal(after.hubs.H3.holder, "embr", "hub plans restored");
    equal(after.layout.A8.x, before.layout.A8.x, "moved city position restored");
  });

  await scenario("a plan exported by the original lastz.guide planner imports too", async () => {
    const foreign = {
      version: 2,
      state: 683,
      alliances: [{ id: "sin", tag: "SIN", name: "SIN", color: "#b74337" }],
      cities: { A1: { currentOwner: "", plannedAlliance: "sin", backupAlliance: "", status: "Confirmed", priority: "high", date: "2026-12-24", notes: "from the old tool", locked: false } },
    };
    const file = path.join(OUT, "foreign-plan.json");
    writeFileSync(file, JSON.stringify(foreign));
    await openAdmin();
    await admin.setInputFiles("#import-file", file);
    await admin.click("#confirm-yes");
    await converge();
    const plan = await planOf(viewer);
    equal(plan.cities.A1.planned, "sin", "old field names are understood");
    equal(plan.cities.A1.date, "2026-12-24", "dates carry over");
    equal(Object.keys(plan.hubs).sort().join(","), "H1,H2,H3", "a file with no trade hubs leaves the map's hubs in place");
    equal(plan.hubs.H3.holder || "", "", "with nothing planned for them");
    // Put the scenario plan back.
    await openAdmin();
    await admin.setInputFiles("#import-file", exported);
    await admin.click("#confirm-yes");
    await converge(15000);
  });

  await scenario("save image produces a real PNG", async () => {
    const [download] = await Promise.all([admin.waitForEvent("download", { timeout: 20000 }), admin.click("#export-png")]);
    const file = path.join(OUT, "scenario-plan.png");
    await download.saveAs(file);
    const bytes = readFileSync(file);
    equal(bytes.subarray(1, 4).toString(), "PNG", "it is a PNG");
    assert(bytes.length > 80000, `it has real content (${bytes.length} bytes)`);
  });

  await scenario("phone: pinch zooms, a drag pans, Fit resets", async () => {
    await leaderB.locator("#map-stage").scrollIntoViewIfNeeded();
    const cdp = await ctx.leaderB.newCDPSession(leaderB);
    const box = await leaderB.locator("#map-stage").boundingBox();
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await pinch(leaderB, cdp, center, 60, 220);
    const zoomed = await leaderB.evaluate(() => window.__planner.ui.view.w);
    assert(zoomed < 700, `pinching out zooms in (view width ${zoomed.toFixed(0)})`);
    const viewBefore = await leaderB.evaluate(() => ({ ...window.__planner.ui.view }));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: center.x, y: center.y, id: 1 }] });
    for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: center.x - i * 12, y: center.y - i * 6, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const viewAfter = await leaderB.evaluate(() => ({ ...window.__planner.ui.view }));
    assert(viewAfter.x > viewBefore.x, "dragging left pans the map right");
    equal(await leaderB.evaluate(() => window.__planner.ui.selected), "", "a pan does not open a city by accident");
    await sleep(450); // a finger takes at least this long to get from the map to the button
    await leaderB.locator("#zoom-reset").tap();
    equal(await leaderB.evaluate(() => window.__planner.ui.view.w), 1000, "Fit shows the whole map again");
    const markerBox = await leaderB.locator('.marker[data-id="C5"]').boundingBox();
    assert(markerBox.width > 16 && markerBox.width < 60, `labels stay a readable size on a phone (${markerBox.width.toFixed(0)} px)`);
  });

  await scenario("small phones: the page fits a 320 px screen and every tap lands", async () => {
    const small = await browser.newContext({ ...devices["iPhone SE"] });
    const page = await openPage(small, server.url, "small phone", problems);
    await sleep(1200);
    const fit = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, screen: document.documentElement.clientWidth }));
    assert(fit.page <= fit.screen, `the page (${fit.page} px) is no wider than the screen (${fit.screen} px)`);
    await page.locator("#map-frame").scrollIntoViewIfNeeded();
    for (const id of ["A6", "E4", "C5", "A36"]) {
      await sleep(450);
      await page.locator(`.marker[data-id="${id}"]`).tap();
      await page.waitForFunction((want) => window.__planner.ui.selected === want, id, { timeout: 4000 });
      await sleep(500);
      const sheet = await page.evaluate(() => {
        const box = document.getElementById("editor").getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, height: innerHeight, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth };
      });
      assert(sheet.top > sheet.height * 0.3 && sheet.bottom <= sheet.height + 1, `${id}: the editor sheet sits in the lower part of the screen`);
      assert(!sheet.wide, `${id}: still no sideways scrolling with the editor open`);
      await page.locator("#close-editor").tap();
      await page.waitForFunction(() => window.__planner.ui.selected === "", null, { timeout: 4000 });
    }
    await small.close();
  });

  await scenario("keyboard: a city can be opened with Enter and closed with Escape", async () => {
    await leaderA.focus('.marker[data-id="A1"]');
    await leaderA.keyboard.press("Enter");
    await leaderA.waitForFunction(() => window.__planner.ui.selected === "A1", null, { timeout: 3000 });
    await leaderA.keyboard.press("Escape");
    await leaderA.waitForFunction(() => window.__planner.ui.selected === "", null, { timeout: 3000 });
  });

  await scenario("others can see which city a signed-in person has open", async () => {
    await openCity(leaderA, "E2");
    await viewer.waitForFunction(() => !!document.querySelector('.viewer[data-name="Kira"]'), null, { timeout: 5000 });
    await admin.waitForFunction(() => [...document.querySelectorAll(".viewer text")].some((t) => t.textContent === "Kira"), null, { timeout: 5000 });
    await viewer.locator("#presence-button").tap();
    assert((await viewer.textContent("#presence-list")).includes("looking at E2"), "the online list says what Kira is looking at");
    await viewer.locator("#presence-dialog [data-close]").tap();
    await closeEditor(leaderA);
  });

  await scenario("hostile text is shown as text, never run", async () => {
    const evil = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "city", id: "A2", patch: { notes: evil, coords: evil } } } });
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "alliance", a: { id: "evil", tag: "<b>x</b>", name: evil, color: "#123456", power: 0, corner: "" } } } });
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "meta", patch: { title: "<u>277</u> plan", note: evil } } } });
    const evilLogin = await api(server.url, "/api/login", { method: "POST", body: { name: "<svg onload=window.__xss=3>", alliance: "evil", code: editCode } });
    await api(server.url, "/api/op", { method: "POST", token: evilLogin.data.token, body: { op: { t: "city", id: "A4", patch: { notes: "by the hostile name" } } } });
    await converge();
    await viewer.reload();
    await viewer.waitForFunction(() => window.__planner && window.__planner.store.status.state === "live", null, { timeout: 15000 });
    await openCity(viewer, "A2", true);
    for (const [who, page] of pages()) {
      equal(await page.evaluate(() => window.__xss), undefined, `${who}: nothing ran`);
      equal(await page.locator("#roster img, #activity img, #ticker img, #plan-title u, #roster b b").count(), 0, `${who}: no injected elements`);
    }
    await closeEditor(viewer);
    await viewer.evaluate(() => window.scrollTo(0, 0));
    await viewer.locator("#ticker").tap();
    assert((await viewer.textContent("#status-list")).includes("<img"), "the notice shows the raw text");
    equal(await viewer.locator("#status-list img, #status-list script").count(), 0, "and builds no elements from it");
    await viewer.locator("#status-dialog [data-close]").tap();
    await openCity(viewer, "A2", true);
    equal(await viewer.inputValue("#city-notes"), evil, "notes round-trip exactly");
    await closeEditor(viewer);
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "allianceRemove", id: "evil" } } });
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "meta", patch: { title: "State 277 City Plan", note: "" } } } });
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "city", id: "A2", patch: { notes: "", coords: "" } } } });
    await converge();
  });

  await scenario("malformed requests are refused cleanly", async () => {
    const t = tokens.admin;
    equal((await api(server.url, "/api/op", { method: "POST", token: t, body: "{not json" })).status, 400, "broken JSON");
    equal((await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "nonsense" } } })).status, 400, "unknown change type");
    equal((await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "city", id: "Z99", patch: { planned: "stry" } } } })).status, 400, "unknown city");
    equal((await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "city", id: "A1", patch: { planned: "nobody" } } } })).status, 400, "unknown alliance");
    equal((await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "city", id: "A1", patch: { status: "Stolen" } } } })).status, 400, "unknown status");
    equal((await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "alliance", a: { id: "X Y", tag: "a", name: "b", color: "red" } } } })).status, 400, "bad alliance");
    equal((await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "move", id: "A1", x: "NaN", y: 5 } } })).status, 400, "bad position");
    equal((await api(server.url, "/api/op", { method: "POST", token: t, body: JSON.stringify({ op: { t: "city", id: "A1", patch: { notes: "x".repeat(700000) } } }) })).status, 413, "oversized body");
    equal((await api(server.url, "/api/op", { method: "POST", token: "forged.token", body: { op: { t: "reset" } } })).status, 403, "forged session");
    const tampered = `${Buffer.from(JSON.stringify({ n: "x", a: "", r: "admin", k: 1, e: Date.now() + 1e9 })).toString("base64url")}.${t.split(".")[1]}`;
    equal((await api(server.url, "/api/op", { method: "POST", token: tampered, body: { op: { t: "reset" } } })).status, 403, "session with a swapped role");
    equal((await api(server.url, "/api/admin", { token: tokens.leaderA })).status, 403, "a leader cannot read the passcodes");
    equal((await api(server.url, "/api/setup", { method: "POST", body: { name: "x", code: "another-admin-code" } })).status, 409, "setup cannot be run twice");
    equal((await api(server.url, "/api/nope")).status, 404, "unknown route");
    const long = await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "city", id: "A1", patch: { notes: "n".repeat(5000) } } } });
    equal(long.status, 200, "long notes are accepted");
    await converge();
    equal((await city(admin, "A1")).notes.length, 600, "and cut to the 600 character limit");
    await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "city", id: "A1", patch: { notes: "" } } } });
  });

  await scenario("fifty changes fired at once all land, in one order, on every screen", async () => {
    const before = (await serverState(server.url)).version;
    const ids = ["A21", "A22", "A23", "A24", "A25", "A26", "A27", "A28", "A29", "A31"];
    const who = [tokens.admin, tokens.leaderA, tokens.leaderB];
    const seen = [];
    const sockets = await Promise.all(
      [0, 1].map(
        () =>
          new Promise((resolve) => {
            const ws = new WebSocket(`${server.url.replace("http", "ws")}/api/ws`);
            const versions = [];
            seen.push(versions);
            ws.onmessage = (e) => {
              try {
                const m = JSON.parse(e.data);
                if (m.type === "op") versions.push(m.version);
              } catch {
                /* pong */
              }
            };
            ws.onopen = () => {
              ws.send(JSON.stringify({ type: "auth", token: "" }));
              resolve(ws);
            };
          }),
      ),
    );
    const sends = [];
    for (let i = 0; i < 50; i++) {
      sends.push(api(server.url, "/api/op", { method: "POST", token: who[i % 3], body: { op: { t: "city", id: ids[i % ids.length], patch: { notes: `burst ${i}` } } } }));
    }
    const answers = await Promise.all(sends);
    equal(answers.filter((a) => a.status === 200).length, 50, "all fifty were accepted");
    const versions = answers.map((a) => a.data.version).sort((a, b) => a - b);
    equal(versions[0], before + 1, "versions start right after the previous one");
    equal(new Set(versions).size, 50, "every change got its own version");
    await converge(15000);
    await sleep(300);
    for (const list of seen) {
      equal(list.length, 50, "a live listener heard all fifty");
      assert(list.every((v, i) => i === 0 || v === list[i - 1] + 1), "in order, with no gaps");
    }
    sockets.forEach((ws) => ws.close());
  });

  await scenario("changing the leader passcode signs leaders out and retires the old code", async () => {
    const oldCode = editCode;
    await openAdmin();
    await admin.click("#new-edit-code");
    await admin.waitForFunction((old) => document.getElementById("admin-edit-code").value !== old, oldCode, { timeout: 5000 });
    editCode = await admin.inputValue("#admin-edit-code");
    await admin.click("#admin-dialog [data-close]");
    await waitRole(leaderA, "guest");
    await leaderA.waitForSelector("#toast:not([hidden])");
    assert((await leaderA.textContent("#toast")).includes("signed out"), "the leader is told they were signed out");
    equal(await role(admin), "admin", "the admin who made the change stays signed in");
    await signIn(leaderA, { name: "Kira", alliance: "embr", code: oldCode });
    await leaderA.waitForSelector("#login-error:not([hidden])");
    await leaderA.fill("#login-code", editCode);
    await leaderA.click("#login-submit");
    await waitRole(leaderA, "editor");
    await signIn(leaderB, { name: "Mako", alliance: "nmvm", code: editCode });
    await waitRole(leaderB, "editor");
    tokens.admin = await tokenOf(admin);
    tokens.leaderA = await tokenOf(leaderA);
    tokens.leaderB = await tokenOf(leaderB);
    await converge();
  });

  await scenario("a viewing passcode hides the plan from people without it", async () => {
    await openAdmin();
    await admin.fill("#admin-view-code", "view-277");
    await admin.click("#save-codes");
    await admin.waitForSelector("#toast:not([hidden])");
    await admin.click("#admin-dialog [data-close]");
    tokens.admin = await tokenOf(admin);
    equal((await api(server.url, "/api/state")).status, 401, "the plan is not served without a passcode");
    await viewer.waitForSelector("#map-blocked:not([hidden])", { timeout: 8000 });
    if (!(await viewer.locator("#login-dialog[open]").count())) await viewer.locator("#blocked-signin").tap();
    await viewer.fill("#login-name", "Scout");
    await viewer.fill("#login-code", "guess");
    await viewer.locator("#login-submit").tap();
    await viewer.waitForSelector("#login-error:not([hidden])");
    await viewer.fill("#login-code", "view-277");
    await viewer.locator("#login-submit").tap();
    await waitRole(viewer, "viewer");
    await viewer.waitForSelector("#map-blocked", { state: "hidden" });
    await openCity(viewer, "A12", true);
    assert(await fieldsOff(viewer), "a viewer still cannot edit");
    await closeEditor(viewer);
    // Leaders were signed out by the passcode change: sign them back in, then open the plan up again.
    for (const [page, who] of [[leaderA, { name: "Kira", alliance: "embr" }], [leaderB, { name: "Mako", alliance: "nmvm" }]]) {
      await page.waitForSelector("#map-blocked:not([hidden])", { timeout: 8000 });
      if (!(await page.locator("#login-dialog[open]").count())) await page.click("#blocked-signin");
      await page.fill("#login-name", who.name);
      await page.selectOption("#login-alliance", who.alliance);
      await page.fill("#login-code", editCode);
      await page.click("#login-submit");
      await waitRole(page, "editor");
    }
    await openAdmin();
    await admin.fill("#admin-view-code", "");
    await admin.click("#save-codes");
    await admin.waitForSelector("#toast:not([hidden])");
    await admin.click("#admin-dialog [data-close]");
    tokens.admin = await tokenOf(admin);
    equal((await api(server.url, "/api/state")).status, 200, "the plan is open to the link again");
    await viewer.waitForFunction(() => window.__planner.store.session.role === "guest" && !window.__planner.store.access.blocked, null, { timeout: 10000 });
    await converge(15000);
  });

  await scenario("a server restart loses nothing", async () => {
    const before = await serverState(server.url, tokens.admin);
    await server.stop();
    await sleep(500);
    server = await startServer({ port: opt.port, persist: server.dir });
    const after = await serverState(server.url, tokens.admin);
    equal(after.version, before.version, "same version after restart");
    equal(JSON.stringify(after.plan), JSON.stringify(before.plan), "same plan after restart");
    equal(after.log.length, before.log.length, "same history after restart");
    for (const [, page] of pages()) await page.waitForFunction(() => window.__planner.store.status.state === "live", null, { timeout: 45000 });
    equal(await role(admin), "admin", "the admin session survived the restart");
    await converge(20000);
  });

  await scenario("repeated wrong passcodes are throttled", async () => {
    let last;
    for (let i = 0; i < 9; i++) last = await api(server.url, "/api/login", { method: "POST", body: { name: "Guess", code: `wrong-${i}` } });
    equal(last.status, 429, "the ninth wrong guess is refused outright");
    assert(last.data.error.includes("Too many"), "with a wait time");
    const good = await api(server.url, "/api/login", { method: "POST", body: { name: "Kira", code: editCode } });
    equal(good.status, 429, "and guessing stays blocked for that address, even with the right code");
  });

  await browser.close();
  await server.stop();
  server.cleanup();

  const failed = results.filter((r) => !r.ok);
  writeFileSync(path.join(OUT, "scenarios.json"), JSON.stringify({ at: new Date().toISOString(), results, problems }, null, 2));
  console.log(`\n${results.length - failed.length} of ${results.length} scenarios passed`);
  if (problems.length) console.log(`Page problems recorded: ${problems.length}\n${JSON.stringify(problems.slice(0, 5), null, 1)}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await browser?.close().catch(() => {});
  await server?.stop().catch(() => {});
  process.exit(1);
});
