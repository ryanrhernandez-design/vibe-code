// Scripted multi-user scenarios. Four people share one plan: an admin on a desktop,
// two leaders (desktop and phone) and someone watching on a phone. Everyone signs in first. Each scenario checks one
// promise the planner makes. Run with: npm run test:scenarios

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { OUT, loadPlaywright, startServer, openPage, snapshot, serverState, waitConverged, api, sleep, pinch, args } from "./lib.mjs";
import { defaultPlan, upgradeHubs, upgradeRoster, formatPower, hubsOf, CITIES, CITY_BY_ID, capOf, capAt, citiesOf, citiesAt, holderAt, stageTargets } from "../public/core.js";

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

/**
 * Signs in through the dialog. Someone who has not signed in gets it without asking;
 * someone watching opens it from their account to add a passcode. No passcode means watching.
 */
async function signIn(page, { name, alliance = "stry", other = "", code = "" }) {
  if (await page.evaluate(() => !window.__planner.store.session.name)) {
    await page.waitForSelector("#login-dialog[open]", { timeout: 10000 });
  } else {
    await page.click("#account-button");
    await page.click("#account-code");
  }
  await page.fill("#login-name", name);
  await page.selectOption("#login-alliance", other ? "__other" : alliance);
  if (other) await page.fill("#login-other", other);
  await page.fill("#login-code", code);
  await page.click("#login-submit");
}
const VIEWER = { name: "Vee", other: "WOLF" };
/** Signs in with a name and an alliance only, and waits for the plan to open. */
async function watch(page, who = VIEWER) {
  await signIn(page, who);
  await page.waitForFunction((name) => window.__planner.store.session.name === name && !window.__planner.store.access.blocked, who.name, { timeout: 8000 });
}
/** Whether a screen holds the shared plan, or only the empty one a signed-out page starts with. */
const heldPlan = (page) =>
  page.evaluate(() => {
    const { store } = window.__planner;
    return store.version >= 0 ? "the plan" : store.log.length || Object.keys(store.plan.cities).length ? "leftovers" : "none";
  });
const signinLog = async (token = tokens.admin) => (await api(server.url, "/api/admin/signins", { token })).data;

async function openCity(page, id, touch = false) {
  const marker = page.locator(`.marker[data-id="${id}"]`);
  await marker.scrollIntoViewIfNeeded();
  if (touch) await marker.tap();
  else await marker.click();
  await page.waitForFunction((want) => window.__planner.ui.selected === want, id, { timeout: 4000 });
}

// Tap a city by where its label is. The Capital's ring spins, so its marker never counts as still.
async function tapMarker(page, id) {
  const at = await page.evaluate((cid) => {
    const pill = document.querySelector(`.marker[data-id="${cid}"] .pill`);
    pill.scrollIntoView({ block: "center", behavior: "instant" });
    const b = pill.getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  }, id);
  await page.touchscreen.tap(at[0], at[1]);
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
    await admin.fill("#login-name", "Nemo");
    await admin.fill("#login-code", ADMIN_CODE);
    await admin.click("#login-submit");
    await admin.waitForSelector("#login-error:not([hidden])");
    assert((await admin.textContent("#login-error")).includes("Choose your alliance"), "set-up asks for an alliance too");
    await admin.selectOption("#login-alliance", "stry");
    await admin.fill("#login-code", "short");
    await admin.click("#login-submit");
    await admin.waitForFunction(() => document.getElementById("login-error").textContent.includes("at least 8"), null, { timeout: 5000 });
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
    await leaderA.waitForSelector("#login-dialog[open]");
    equal(await leaderA.textContent("#login-title"), "Sign in", "no setup prompt once an admin exists");
  });

  await scenario("the sign-in dialog opens first and stays until the person has said who they are", async () => {
    const closed = await api(server.url, "/api/state");
    equal(closed.status, 401, "the plan is not served to someone who has not signed in");
    assert(!("plan" in closed.data) && !("log" in closed.data), "nothing of the plan is in that answer");
    equal(closed.data.roster.map((a) => a.tag).join(" "), "SA01 EMBR STRY NMVM ST3M PyR0 SA03 SDK1 UbK BLZF SA0F UP27", "only the alliances to choose from: the twelve on the board");
    const heard = await new Promise((resolve) => {
      const ws = new WebSocket(`${server.url.replace("http", "ws")}/api/ws`);
      ws.onopen = () => ws.send(JSON.stringify({ type: "auth", token: "" }));
      ws.onmessage = (e) => {
        ws.close();
        resolve(JSON.parse(e.data).type);
      };
    });
    equal(heard, "locked", "and no live changes either");

    await viewer.waitForSelector("#login-dialog[open]");
    equal(await heldPlan(viewer), "none", "the page holds no plan yet");
    assert(await viewer.locator("#login-close").isHidden(), "the dialog has no close button");
    await viewer.keyboard.press("Escape");
    await viewer.evaluate(() => document.getElementById("login-dialog").close());
    await sleep(300);
    assert(await viewer.locator("#login-dialog[open]").count(), "it cannot be put away");
    await viewer.locator("#login-submit").tap();
    await viewer.waitForSelector("#login-error:not([hidden])");
    assert((await viewer.textContent("#login-error")).includes("name"), "a name is asked for");
    await viewer.fill("#login-name", VIEWER.name);
    await viewer.locator("#login-submit").tap();
    await viewer.waitForFunction(() => document.getElementById("login-error").textContent.includes("Choose your alliance"), null, { timeout: 5000 });
    assert(await viewer.locator("#login-other-field").isHidden(), "the box for another alliance stays out of the way");
    await viewer.selectOption("#login-alliance", "__other");
    assert(await viewer.locator("#login-other-field").isVisible(), "until Other alliance is picked");
    await viewer.locator("#login-submit").tap();
    await sleep(300);
    assert(await viewer.locator("#login-dialog[open]").count(), "Other alliance with no name typed is not enough");
    equal((await api(server.url, "/api/login", { method: "POST", body: { name: "Vee" } })).status, 400, "the server asks for the alliance as well");
    equal((await api(server.url, "/api/login", { method: "POST", body: { name: "Vee", alliance: "no-such-alliance" } })).status, 400, "and does not take one it does not know");
    await viewer.fill("#login-other", VIEWER.other);
    await viewer.locator("#login-submit").tap();
    await viewer.waitForFunction(() => !window.__planner.store.access.blocked, null, { timeout: 8000 });
    await viewer.waitForSelector("#login-dialog", { state: "hidden" });
    equal(await role(viewer), "guest", "no passcode: here to watch");
    assert((await viewer.textContent("#account-button")).includes("Vee"), "the account button shows the name");
    assert((await viewer.textContent("#account-button")).includes("Watching"), "and that they are watching");
    equal(await heldPlan(viewer), "the plan", "the plan is on screen now");
    tokens.viewer = await tokenOf(viewer);
    const typed = await api(server.url, "/api/login", { method: "POST", body: { name: "Tag Typer", other: "stry" } });
    equal(typed.data.you.alliance, "stry", "a listed alliance typed by hand is still that alliance");
  });

  await scenario("a wrong passcode is refused and the right one signs a leader in", async () => {
    await signIn(leaderA, { name: "Kira", alliance: "embr", code: "not-the-code" });
    await leaderA.waitForSelector("#login-error:not([hidden])");
    assert((await leaderA.textContent("#login-error")).includes("not right"), "wrong passcode message");
    equal(await role(leaderA), "guest", "still not signed in");
    assert(await leaderA.evaluate(() => window.__planner.store.access.blocked), "and the plan is still closed");
    await leaderA.fill("#login-code", editCode);
    await leaderA.click("#login-submit");
    await waitRole(leaderA, "editor");
    assert((await leaderA.textContent("#account-button")).includes("Kira"), "account button shows the name");
    await leaderA.click("#account-button");
    assert(await leaderA.locator("#account-admin").isHidden(), "a leader is not offered Admin");
    equal(await leaderA.textContent("#account-code"), "Enter the admin passcode", "but can enter the admin passcode");
    await leaderA.click("#account-dialog [data-close]");
    await signIn(leaderB, { name: "Mako", alliance: "nmvm", code: editCode });
    await waitRole(leaderB, "editor");
    tokens.leaderA = await tokenOf(leaderA);
    tokens.leaderB = await tokenOf(leaderB);
  });

  await scenario("someone watching sees the plan but cannot change it", async () => {
    await openCity(viewer, "A12", true);
    assert(await fieldsOff(viewer), "fields are disabled for someone watching");
    assert(await viewer.locator("#city-planned").isDisabled(), "the alliance picker cannot be used");
    assert(await viewer.locator("#city-actions").isHidden(), "no save button");
    assert(await viewer.locator("#editor-signin").isVisible(), "they are offered the passcode dialog");
    const op = { t: "city", id: "A12", patch: { planned: "stry" } };
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.viewer, body: { op } })).status, 403, "the server refuses a write from someone watching");
    equal((await api(server.url, "/api/op", { method: "POST", body: { op } })).status, 403, "and from someone who has not signed in");
    await closeEditor(viewer);
  });

  await scenario("the admin, and only the admin, can see who signed in", async () => {
    for (const [who, token] of [["nobody", ""], ["someone watching", tokens.viewer], ["a leader", tokens.leaderA]]) {
      equal((await api(server.url, "/api/admin/signins", { token })).status, 403, `${who} cannot read the sign-in log`);
    }
    const { entries, total } = await signinLog();
    equal(total, entries.length, "the whole log fits in one answer");
    const row = (kind, name) => entries.find((e) => e.kind === kind && e.name === name);
    assert(row("setup", "Nemo")?.team === "STRY" && row("setup", "Nemo").role === "admin", "the set-up is on record");
    assert(row("refused", "Kira")?.team === "EMBR", "so is the wrong passcode, with the name and alliance given");
    equal(row("signin", "Kira")?.role, "editor", "and the leader's sign-in that followed");
    assert(row("signin", "Mako")?.device.includes("iPhone"), `the kind of device is noted (${row("signin", "Mako")?.device})`);
    assert(row("signin", "Vee")?.team === "WOLF" && row("signin", "Vee").role === "guest", "someone watching is logged with the alliance they typed");
    assert(entries.every((e, i) => i === 0 || e.at <= entries[i - 1].at), "newest first");
    assert(entries.every((e) => /^[0-9a-f]{6}$/.test(e.net)), "each entry carries a short network tag");
    equal(Object.keys(entries[0]).sort().join(), "at,country,device,kind,name,net,role,team", "and no address");
    assert(!JSON.stringify(entries).includes("127.0.0.1"), "the address itself is not kept");

    await openAdmin();
    await admin.click("#open-signins");
    await admin.waitForFunction(() => document.querySelectorAll("#signins-list li").length >= 5, null, { timeout: 5000 });
    const list = await admin.textContent("#signins-list");
    for (const text of ["Wrong passcode", "Signed in as leader", "Signed in to watch", "Set up the planner as admin", "WOLF"]) {
      assert(list.includes(text), `the log on screen says "${text}"`);
    }
    assert((await admin.textContent("#signins-lead")).includes("Only admins"), "and who can open it");
    const [download] = await Promise.all([admin.waitForEvent("download"), admin.click("#signins-save")]);
    const csv = readFileSync(await download.path(), "utf8").split("\r\n");
    equal(csv[0], '"When","Name","Alliance","What","Device","Country","Network"', "the saved file has a header row");
    equal(csv.length, entries.length + 1, "and one line for each entry");
    assert(csv.some((line) => line.includes('"Kira","EMBR","Wrong passcode"')), "with the same entries");
    await admin.click("#signins-dialog [data-close]");
    await admin.click("#admin-dialog [data-close]");
    assert(await viewer.locator("#open-admin").isHidden(), "someone watching has no Admin button");

    // Signing out closes the plan again on that screen; signing back in is one more entry.
    await viewer.locator("#account-button").tap();
    assert(await viewer.locator("#account-admin").isHidden(), "nor a way to Admin from their name");
    await viewer.locator("#sign-out").tap();
    await viewer.waitForSelector("#login-dialog[open]");
    equal(await heldPlan(viewer), "none", "a signed-out screen holds no plan");
    await watch(viewer);
    tokens.viewer = await tokenOf(viewer);
    equal((await signinLog()).entries.filter((e) => e.kind === "signin" && e.name === "Vee").length, 2, "each sign-in is its own entry");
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
    const want = (await serverState(server.url, tokens.admin)).plan.cities.C1.planned;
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

  await scenario("choosing cities: pick an alliance, tap every city it takes, up to its saved city cap", async () => {
    const waitPlanned = (id, want) =>
      leaderB.waitForFunction(([cid, w]) => (JSON.parse(window.__planner.snapshot().plan).cities[cid]?.planned || "") === w, [id, want], { timeout: 5000 });
    const count = () => leaderB.evaluate(() => `${document.getElementById("claim-count").dataset.have}/${document.getElementById("claim-count").dataset.cap}`);
    const waitCount = (want) =>
      leaderB.waitForFunction((w) => `${document.getElementById("claim-count").dataset.have}/${document.getElementById("claim-count").dataset.cap}` === w, want, { timeout: 5000 });
    const capOnServer = async () => (await serverState(server.url, tokens.admin)).plan.alliances.find((a) => a.id === "nmvm").cap;

    assert(await viewer.locator("#paint").isDisabled(), "someone watching cannot choose cities");
    assert(await viewer.locator('#cap-choice [data-cap="7"]').isDisabled(), "or set a city cap");
    equal(await leaderB.textContent("#cap-label"), "NMVM city cap · All", "a leader is shown the cap of the alliance they signed in for, and that it is the full plan's");
    equal(await leaderB.getAttribute('#cap-choice [data-cap="6"]', "aria-pressed"), "true", "which starts at six");

    // Open cities nearest NMVM's corner, the three this suite has always used first. Earlier
    // scenarios may have left NMVM a city or two: those count towards its cap as well.
    const before = await planOf(leaderB);
    const had = citiesOf(before, "nmvm");
    const near = CITIES.filter((c) => c.level !== 7 && !["A33", "A38", "A30"].includes(c.id) && !before.cities[c.id]?.planned && !before.cities[c.id]?.locked)
      .sort((a, b) => Math.hypot(a.x, 100 - a.y) - Math.hypot(b.x, 100 - b.y))
      .map((c) => c.id);
    const picks = ["A33", "A38", "A30", ...near].slice(0, 6 - had);
    const seventh = near.find((id) => !picks.includes(id));
    assert(picks.length >= 4, `NMVM starts this scenario with room for at least four cities (it has ${had})`);

    // The bar starts on the alliance this person signed in with, switched off: taps still open records.
    const picked = () => leaderB.evaluate(() => Object.keys(window.__planner.picks()).sort().join(","));
    const save = async () => {
      await leaderB.tap("#claim-save");
      await leaderB.waitForFunction(() => !window.__planner.ui.savingPicks && !Object.keys(window.__planner.picks()).length, null, { timeout: 5000 });
    };
    equal(await leaderB.inputValue("#paint"), "nmvm", "the list is already on the alliance the leader signed in with");
    equal(await leaderB.evaluate(() => window.__planner.ui.paint), "", "but choosing is off until they start it");
    equal((await leaderB.textContent("#claim-start")).trim(), "Choose cities for NMVM", "one button starts it, and says who for");
    assert(await leaderB.locator("#claim-save").isHidden(), "there is nothing to save before that");
    assert(await viewer.locator("#claim-actions").isHidden(), "someone watching is not offered the button");

    await leaderB.tap("#claim-start");
    await leaderB.waitForFunction(() => window.__planner.ui.paint === "nmvm");
    assert(await leaderB.locator("#claim-save").isDisabled(), "Save waits for a first pick");
    for (const id of picks) await tapMarker(leaderB, id);
    await leaderB.waitForFunction((n) => Object.keys(window.__planner.picks()).length === n, picks.length, { timeout: 5000 });
    equal(await leaderB.evaluate(() => window.__planner.ui.selected), "", "choosing does not open a record");
    equal(await count(), "6/6", "the bar counts the cities picked");
    equal(await picked(), [...picks].sort().join(","), "every tap is a pick");
    equal((await city(leaderB, picks[0])).planned || "", "", "and nothing is saved yet");
    equal(citiesOf((await serverState(server.url, tokens.admin)).plan, "nmvm"), had, "on the server either");
    const look = await leaderB.evaluate((id) => {
      const marker = document.querySelector(`.marker[data-id="${id}"]`);
      const cell = [...document.querySelectorAll(".cell")].filter((c) => c.classList.contains("picked")).length;
      return { marker: marker.classList.contains("picked"), cells: cell, label: marker.getAttribute("aria-label"), fill: getComputedStyle(document.querySelector(".cell.picked")).fill };
    }, picks[0]);
    assert(look.marker && look.cells === picks.length, "each picked territory is outlined on the map");
    assert(/planned for NMVM, Proposed/.test(look.label) && /not saved yet/.test(look.label), `and already reads as proposed for the alliance (${look.label})`);
    equal((await leaderB.textContent("#claim-save")).trim(), `Save ${picks.length} cities`, "Save says how many");
    const bar = await leaderB.evaluate(() => {
      const b = document.getElementById("claim-save").getBoundingClientRect();
      const m = document.getElementById("map-stage").getBoundingClientRect();
      return { h: b.height, onScreen: b.top >= 0 && b.bottom <= innerHeight, mapOnScreen: m.bottom > 0 && m.top < innerHeight };
    });
    assert(bar.h >= 52, `Save is a big button (${bar.h}px tall)`);
    assert(bar.onScreen && bar.mapOnScreen, "and it is on screen together with the map on a phone");
    assert(await leaderB.locator("#chip-assign").isVisible(), "the status strip says choosing is on");
    assert((await leaderB.textContent("#chip-assign")).includes("NMVM 6/6"), "for which alliance, and how far along");
    assert((await leaderB.textContent("#claim-now")).includes(`${picks.length} not saved`), "and the Save bar says how many picks are waiting");

    assert((await leaderB.textContent("#claim-count")).includes("that is its cap"), "the bar says the alliance is at its cap");
    await tapMarker(leaderB, seventh);
    await leaderB.waitForFunction(() => document.getElementById("toast").textContent.includes("already has 6 of 6 cities"), null, { timeout: 5000 });
    const covered = await leaderB.evaluate(() => {
      const t = document.getElementById("toast").getBoundingClientRect();
      return [...document.querySelectorAll("#cap-choice button, #claim-actions button")].some((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top;
      });
    });
    assert(!covered, "the message does not sit on the cap buttons or on Save");
    assert(!(await picked()).split(",").includes(seventh), "a seventh city is refused at a cap of six, before anything is sent");

    await save();
    for (const id of picks) await waitPlanned(id, "nmvm");
    equal((await city(leaderB, "A38")).status, "Proposed", "saved cities are marked Proposed");
    assert((await leaderB.textContent("#toast")).includes(`Saved ${picks.length} cities`), "Save says what it did");
    equal(await leaderB.evaluate(() => window.__planner.ui.paint), "nmvm", "choosing stays on after Save, for the next stage or a correction");
    const direct = await api(server.url, "/api/op", { method: "POST", token: tokens.leaderB, body: { op: { t: "city", id: seventh, patch: { planned: "nmvm" } } } });
    equal(direct.status, 400, "the server refuses a seventh city too");

    await leaderB.tap('#cap-choice [data-cap="7"]');
    await waitCount("6/7");
    equal(await capOnServer(), 7, "the new city cap is saved on the server");
    await sleep(700); // a second tap on one city within 600 ms is read as a double tap and ignored
    await tapMarker(leaderB, seventh);
    await waitCount("7/7");
    await save();
    await waitPlanned(seventh, "nmvm");
    equal(await count(), "7/7", "with the cap raised the seventh city goes in");

    await leaderB.tap('#cap-choice [data-cap="6"]');
    await leaderB.waitForFunction(() => document.getElementById("toast").textContent.includes("before lowering its cap"), null, { timeout: 5000 });
    equal(await capOnServer(), 7, "the cap cannot drop below the cities already planned");

    await tapMarker(leaderB, "Capital");
    await leaderB.waitForFunction(() => window.__planner.picks().Capital === "nmvm");
    equal(await count(), "7/7", "the Capital does not count towards the cap");
    await sleep(700);
    await tapMarker(leaderB, "Capital");
    await leaderB.waitForFunction(() => !("Capital" in window.__planner.picks()));
    assert(await leaderB.locator("#claim-save").isDisabled(), "a second tap takes a pick off again, and nothing is left to save");

    // One city is swapped for another while the alliance is at its cap: both go in one Save.
    const swapIn = near.find((id) => !picks.includes(id) && id !== seventh);
    await tapMarker(leaderB, seventh);
    await tapMarker(leaderB, swapIn);
    await leaderB.waitForFunction(([off, on]) => window.__planner.picks()[off] === "" && window.__planner.picks()[on] === "nmvm", [seventh, swapIn]);
    equal(await count(), "7/7", "one off and one on leaves the count where it was");
    await save();
    await waitPlanned(seventh, "");
    await waitPlanned(swapIn, "nmvm");

    // Cancel throws the picks away.
    await sleep(700);
    for (const id of [swapIn, ...picks.slice(3)]) await tapMarker(leaderB, id);
    await leaderB.waitForFunction((n) => Object.keys(window.__planner.picks()).length === n, 1 + picks.slice(3).length);
    equal(await count(), `${had + 3}/7`, "tapping a chosen city again takes it off");
    equal((await leaderB.textContent("#claim-done")).trim(), "Cancel", "with picks waiting, the second button is Cancel");
    await leaderB.tap("#claim-done");
    equal(await picked(), "", "Cancel drops the picks");
    equal(await leaderB.evaluate(() => window.__planner.ui.paint), "", "and ends choosing");
    equal((await city(leaderB, swapIn)).planned, "nmvm", "without saving any of them");

    await leaderB.tap("#claim-start");
    await sleep(700);
    for (const id of [swapIn, ...picks.slice(3)]) await tapMarker(leaderB, id);
    await leaderB.waitForFunction((n) => Object.keys(window.__planner.picks()).length === n, 1 + picks.slice(3).length);
    await save();
    for (const id of [swapIn, ...picks.slice(3)]) await waitPlanned(id, "");
    equal(await count(), `${had + 3}/7`, "the same picks, saved this time");

    // Several changes in one request are all saved or none is; watching does not allow any.
    const pair = [
      { t: "city", id: seventh, patch: { planned: "nmvm", status: "Proposed" } },
      { t: "city", id: "Nowhere", patch: { planned: "nmvm" } },
    ];
    const broken = await api(server.url, "/api/op", { method: "POST", token: tokens.leaderB, body: { ops: pair } });
    equal(broken.status, 400, "a batch with one bad change is refused");
    equal(((await serverState(server.url, tokens.admin)).plan.cities[seventh]?.planned || ""), "", "and its good change is not saved either");
    const watching = await api(server.url, "/api/op", { method: "POST", token: tokens.viewer, body: { ops: [pair[0]] } });
    equal(watching.status, 403, "someone watching cannot send a batch");
    for (const bad of [[], "x", [null], Array.from({ length: 500 }, () => pair[0])]) {
      const res = await api(server.url, "/api/op", { method: "POST", token: tokens.leaderB, body: { ops: bad } });
      equal(res.status, 400, `a malformed batch (${JSON.stringify(bad).slice(0, 20)}) is refused`);
    }

    await converge();
    const row = await admin.evaluate(() => document.querySelector('#roster-body tr[data-alliance="nmvm"] td.total').textContent);
    equal(row, `${had + 3}/7`, "the roster shows cities against the cap on every screen");
    assert((await admin.textContent("#activity")).includes("NMVM: city cap set to 7"), "and the log says who raised it");

    equal((await leaderB.textContent("#claim-done")).trim(), "Done", "with nothing waiting, the second button is Done");
    await leaderB.tap("#claim-done");
    equal(await leaderB.evaluate(() => window.__planner.ui.paint), "", "Done switches choosing off");
    equal(await leaderB.inputValue("#paint"), "nmvm", "and the list keeps who it was for");
    assert(await leaderB.locator("#chip-assign").isHidden(), "and the status strip stops saying so");
    await openCity(leaderB, "A33", true);
    await closeEditor(leaderB);
    await leaderB.reload();
    await leaderB.waitForFunction(() => window.__planner?.store.session.role === "editor", null, { timeout: 10000 });
    await leaderB.waitForFunction(() => document.querySelector('#cap-choice [data-cap="7"]')?.getAttribute("aria-pressed") === "true", null, { timeout: 5000 });
    equal(await count(), `${had + 3}/7`, "after a reload the cap and the count are as they were left");
  });

  await scenario("unlock stages: each stage has its own holdings, with the levels not open yet hatched out", async () => {
    const send = (op, token = tokens.leaderA) => api(server.url, "/api/op", { method: "POST", token, body: { op } });
    const stageOf = (page) => page.evaluate(() => window.__planner.ui.stage);
    const sealedOn = (page) => page.evaluate(() => document.querySelectorAll(".marker.sealed").length);
    const levelsAbove = (n) => CITIES.filter((c) => c.level > n).length;
    const chips = (page) => page.evaluate(() => [...document.querySelectorAll("#stage-chips .stage-chip")].map((n) => `${n.textContent}${n.getAttribute("aria-pressed") === "true" ? "*" : ""}`).join(" "));

    for (const [who, page] of pages()) {
      equal(await stageOf(page), 7, `${who}: the page opens on the full plan`);
      equal(await chips(page), "All* L1 L2 L3 L4 L5 L6", `${who}: with a button for every stage, the full plan first`);
      equal(await sealedOn(page), 0, `${who}: and nothing hatched out`);
    }
    const before = await planOf(admin);
    // Two Level 1 cities and a Level 3 city that nobody plans to take in the full plan.
    const free = (level) => CITIES.filter((c) => c.level === level && !before.cities[c.id]?.planned && !before.cities[c.id]?.locked).map((c) => c.id);
    const [low, low2] = free(1);
    const [high] = free(3);
    const embr = before.alliances.find((a) => a.id === "embr");

    await leaderA.click('.stage-chip[data-stage="2"]');
    equal(await stageOf(leaderA), 2, "a tap on L2 shows the Level 2 unlock");
    const colours = await leaderA.evaluate(() => {
      const of = (n) => getComputedStyle(document.querySelector(`.stage-chip[data-stage="${n}"]`));
      return { all: of(7).color, allBorder: of(7).borderTopColor, pressed: of(2).backgroundColor, other: of(3).color };
    });
    assert(colours.all !== colours.other && colours.all !== colours.pressed && colours.allBorder === colours.all, `the full plan's button has a colour of its own (${JSON.stringify(colours)})`);
    equal(await sealedOn(leaderA), levelsAbove(2), "every city above Level 2 is hatched out");
    equal(await leaderA.evaluate((id) => getComputedStyle(document.querySelector(`.cell[data-id="${id}"]`)).fill.includes("sealed-hatch"), high), true, "its territory is drawn hatched");
    assert((await leaderA.textContent("#stage-caption")).includes("Levels 1 to 2 open"), "the line under the buttons says what is open");
    equal(await stageOf(viewer), 7, "which stage is on screen is each person's own choice");
    equal(await sealedOn(viewer), 0, "nobody else's map changes");

    // Choosing cities at a stage says who holds them from then on. The full plan is not touched.
    const saveA = async () => {
      await leaderA.click("#claim-save");
      await leaderA.waitForFunction(() => !window.__planner.ui.savingPicks && !Object.keys(window.__planner.picks()).length, null, { timeout: 5000 });
    };
    await leaderA.selectOption("#paint", "embr");
    equal(await leaderA.evaluate(() => window.__planner.ui.paint), "embr", "picking an alliance in the list starts choosing for it");
    const held0 = citiesAt(before, "embr", 2);
    await leaderA.click(`.marker[data-id="${low}"]`);
    await leaderA.waitForFunction((id) => window.__planner.heldBy(id) === "embr", low, { timeout: 5000 });
    equal(await fillOf(leaderA, low, rgb(embr.color)), rgb(embr.color), "a tap shows the city as the alliance's at once");
    equal(await leaderA.evaluate((id) => window.__planner.savedBy(id), low), "", "before anything is saved");
    assert((await leaderA.textContent("#claim-now")).includes("Level 2 unlock"), "the Save bar names the stage the picks are for");
    await leaderA.click('.stage-chip[data-stage="3"]');
    await leaderA.waitForFunction(() => document.getElementById("toast").textContent.includes("Save or cancel the cities you picked first"), null, { timeout: 4000 });
    equal(await stageOf(leaderA), 2, "the stage cannot change under picks that are not saved");
    await saveA();
    assert((await leaderA.textContent("#toast")).includes("Saved 1 city from the Level 2 unlock"), "Save says which stage it saved for");
    await converge();
    const after = await planOf(viewer);
    equal(JSON.stringify(after.cities[low].stages), '{"2":"embr"}', "the server keeps who holds the city from that stage");
    equal(after.cities[low].planned || "", "", "and the full plan still has nobody on it");
    equal(await fillOf(leaderA, low, rgb(embr.color)), rgb(embr.color), "at the stage the territory is the alliance's colour");
    assert(await leaderA.evaluate((id) => document.querySelector(`.marker[data-id="${id}"]`).classList.contains("interim"), low), "with a dashed label: held for now");
    equal(await leaderA.evaluate(() => document.getElementById("claim-count").dataset.have), String(held0 + 1), "the bar counts what the alliance holds at this stage");
    assert((await leaderA.textContent("#claim-count")).includes("at the Level 2 unlock"), "and says which stage it is counting");
    equal(await viewer.evaluate((id) => document.querySelector(`.cell[data-id="${id}"]`).style.fill, low), "", "on the full plan that city is still open");
    assert((await admin.textContent("#activity")).includes(`${low}: EMBR holds it from the Level 2 unlock`), "the log says what was set, and for which stage");

    // A city whose level has not opened cannot be held yet.
    await leaderA.click(`.marker[data-id="${high}"]`);
    await leaderA.waitForFunction(() => document.getElementById("toast").textContent.includes("still locked at the Level 2 unlock"), null, { timeout: 5000 });
    equal((await send({ t: "stage", s: 2, id: high, holder: "embr" })).status, 400, "the server refuses it as well");
    equal((await send({ t: "stage", s: 7, id: low, holder: "embr" })).status, 400, "the last stage is the full plan and takes no stage settings");
    equal((await send({ t: "stage", s: 2, id: low2, holder: "embr" }, tokens.viewer)).status, 403, "someone watching cannot set a stage");

    // What is set at one stage lasts through the later ones, until something else is set.
    await leaderA.click('.stage-chip[data-stage="3"]');
    equal(await sealedOn(leaderA), levelsAbove(3), "at the Level 3 unlock fewer cities are hatched out");
    equal(await leaderA.evaluate((id) => window.__planner.heldBy(id), low), "embr", "the city taken at Level 2 is still held at Level 3");
    await leaderA.click('.stage-chip[data-stage="4"]');
    await sleep(700); // a second tap on one city within 600 ms is read as a double tap and ignored
    await leaderA.click(`.marker[data-id="${low}"]`);
    await leaderA.waitForFunction((id) => window.__planner.heldBy(id) === "", low, { timeout: 5000 });
    await saveA();
    await converge();
    const later = await planOf(admin);
    equal(JSON.stringify(later.cities[low].stages), '{"2":"embr","4":""}', "letting it go at Level 4 is one more setting");
    equal([1, 2, 3, 4, 5, 6, 7].map((n) => holderAt(later, low, n) || "-").join(" "), "- embr embr - - - -", "held from Level 2, let go from Level 4");
    await leaderA.click("#claim-done");
    equal(await leaderA.evaluate(() => window.__planner.ui.paint), "", "Done ends choosing at a stage as well");

    // Each unlock stage has its own city cap: the full plan's cap does not carry over to it.
    equal((await send({ t: "cap", id: "embr", cap: 8 })).status, 200, "EMBR's cap for the full plan goes up to 8");
    await converge();
    const raised = await planOf(admin);
    const embrNow = raised.alliances.find((a) => a.id === "embr");
    equal(capOf(embrNow), 8, "the full plan's cap is 8");
    equal([1, 2, 3, 4, 5, 6].map((n) => capAt(embrNow, n)).join(" "), "6 6 6 6 6 6", "and every unlock stage still has 6");
    const room = capAt(embrNow, 1) - citiesAt(raised, "embr", 1);
    const spare = CITIES.filter((c) => c.level === 1 && !raised.cities[c.id]?.locked && holderAt(raised, c.id, 1) !== "embr").map((c) => c.id);
    for (const id of spare.slice(0, room)) equal((await send({ t: "stage", s: 1, id, holder: "embr" })).status, 200, `${id} goes to EMBR at the Level 1 unlock`);
    const full = await send({ t: "stage", s: 1, id: spare[room], holder: "embr" });
    equal(full.status, 400, "one city past the stage's cap is refused, whatever the full plan allows");
    assert(/already holds 6 of 6 cities at the Level 1 unlock/.test(full.data.error), `and the message says where the cap was reached (${full.data.error})`);
    await converge();
    // The cap buttons are for the stage on screen.
    const capShown = () => leaderA.evaluate(() => `${document.getElementById("cap-label").textContent}: ${document.querySelector('#cap-choice [aria-pressed="true"]')?.dataset.cap}`);
    await leaderA.click('.stage-chip[data-stage="1"]');
    equal(await capShown(), "EMBR city cap · L1: 6", "at the Level 1 unlock the buttons show that stage's cap");
    await leaderA.click('.stage-chip[data-stage="7"]');
    equal(await capShown(), "EMBR city cap · All: 8", "on All they show the full plan's");
    await leaderA.click('.stage-chip[data-stage="1"]');
    await leaderA.click('#cap-choice [data-cap="7"]');
    await leaderA.waitForFunction(() => document.querySelector('#cap-choice [data-cap="7"]').getAttribute("aria-pressed") === "true", null, { timeout: 5000 });
    await converge();
    const split = (await planOf(admin)).alliances.find((a) => a.id === "embr");
    equal(JSON.stringify(split.caps), '{"1":7}', "the Level 1 cap is kept on its own");
    equal(capOf(split), 8, "the full plan's cap has not moved");
    equal(capAt(split, 2), 6, "nor has any other stage's");
    assert((await admin.textContent("#activity")).includes("EMBR: city cap at the Level 1 unlock set to 7"), "the log says which stage the cap is for");
    equal((await send({ t: "stage", s: 1, id: spare[room], holder: "embr" })).status, 200, "a seventh city now fits at the Level 1 unlock");
    equal((await send({ t: "stageCap", id: "embr", s: 1, cap: 6 })).status, 400, "the stage's cap cannot go below what the alliance holds there");
    for (const bad of [
      { t: "stageCap", id: "embr", s: 0, cap: 7 },
      { t: "stageCap", id: "embr", s: 7, cap: 7 },
      { t: "stageCap", id: "embr", s: 1, cap: 9 },
      { t: "stageCap", id: "nobody", s: 1, cap: 7 },
      { t: "stageCap", id: "embr", s: "x", cap: null },
      { t: "stageCap" },
    ]) equal((await send(bad)).status, 400, `a malformed stage cap is refused (${JSON.stringify(bad)})`);
    equal((await send({ t: "stageCap", id: "embr", s: 2, cap: 8 }, tokens.viewer)).status, 403, "someone watching cannot set it");
    equal((await send({ t: "cap", id: "embr", cap: capOf(embr) })).status, 200, "the full plan's cap goes back, and the Level 1 cap stays");
    await converge();
    equal(JSON.stringify((await planOf(admin)).alliances.find((a) => a.id === "embr").caps), '{"1":7}', "each is set on its own");
    await leaderA.click('.stage-chip[data-stage="7"]');

    // A city's own record at an unlock stage: its alliance is saved for that stage and held to that
    // stage's cap. (With the full plan at its cap, a leader on L1 could not give the alliance a city.)
    const mid = await planOf(admin);
    const sdk = mid.alliances.find((a) => a.id === "sdk1");
    const unplanned = (c) => !mid.cities[c.id]?.locked && !mid.cities[c.id]?.planned;
    const [rec1] = CITIES.filter((c) => c.level === 1 && unplanned(c) && !holderAt(mid, c.id, 1)).map((c) => c.id);
    const upper = CITIES.filter((c) => c.level >= 2 && c.level <= 6 && unplanned(c)).map((c) => c.id);
    const fill = upper.slice(0, capOf(sdk) - citiesOf(mid, "sdk1"));
    for (const id of fill) equal((await send({ t: "city", id, patch: { planned: "sdk1", status: "Proposed" } }, tokens.admin)).status, 200, `${id} goes to SDK1 in the full plan`);
    await converge();
    equal(citiesOf(await planOf(admin), "sdk1"), capOf(sdk), "SDK1's full plan is at its cap");
    await leaderA.click('.stage-chip[data-stage="1"]');
    await openCity(leaderA, rec1);
    equal(await leaderA.textContent("#city-planned-label"), "Planned alliance · L1", "at a stage the record's alliance field says which stage it is for");
    equal(await leaderA.inputValue("#city-planned"), "", "and shows who holds the city then");
    await leaderA.selectOption("#city-planned", "sdk1");
    equal(await leaderA.inputValue("#city-status"), "Unassigned", "the status, which is the full plan's, is left alone");
    await leaderA.click("#save-city");
    await leaderA.waitForFunction((id) => window.__planner.savedBy(id) === "sdk1", rec1, { timeout: 5000 });
    assert((await leaderA.textContent("#toast")).includes("for the Level 1 unlock"), "the message says which stage was saved");
    await converge();
    const kept = await planOf(admin);
    equal(holderAt(kept, rec1, 1), "sdk1", "SDK1 holds the city at the Level 1 unlock, with its full plan at the cap");
    equal(kept.cities[rec1].planned || "", "", "the full plan has not been given the city");
    equal(citiesOf(kept, "sdk1"), capOf(sdk), "and still counts what it did");
    // On All the same form is the full plan, where the full plan's cap holds.
    await leaderA.click('.stage-chip[data-stage="7"]');
    equal(await leaderA.textContent("#city-planned-label"), "Planned alliance", "on All the field is the full plan's again");
    equal(await leaderA.inputValue("#city-planned"), "", "which has nobody for this city");
    await leaderA.selectOption("#city-planned", "sdk1");
    await leaderA.click("#save-city");
    await leaderA.waitForFunction(() => /already has \d+ of \d+ cities/.test(document.getElementById("toast").textContent), null, { timeout: 5000 });
    await closeEditor(leaderA);
    // A level still locked at the stage has no holder to choose there.
    await leaderA.click('.stage-chip[data-stage="1"]');
    await openCity(leaderA, upper[fill.length]);
    assert(await leaderA.locator("#city-planned").isDisabled(), "a city still locked at the stage cannot be given an alliance there");
    assert((await leaderA.textContent("#form-hint")).includes("Still locked"), "and the form says why");
    // Clear, at a stage, takes the city off at that stage and no more.
    await openCity(leaderA, rec1);
    assert(!(await leaderA.locator("#city-planned").isDisabled()), "an open level can be chosen again");
    await leaderA.click("#clear-city");
    await leaderA.waitForFunction((id) => window.__planner.savedBy(id) === "", rec1, { timeout: 5000 });
    await closeEditor(leaderA);
    await leaderA.click('.stage-chip[data-stage="7"]');
    for (const id of fill) equal((await send({ t: "city", id, patch: { planned: "", status: "Unassigned" } }, tokens.admin)).status, 200, `${id} is open again`);
    await converge();

    // Someone watching steps through the stages and the targets.
    await viewer.evaluate(() => document.getElementById("map-frame").scrollIntoView({ block: "start", behavior: "instant" }));
    await viewer.locator('.stage-chip[data-stage="1"]').tap();
    equal(await stageOf(viewer), 1, "someone watching can look at any stage");
    equal(await fillOf(viewer, spare[0], rgb(embr.color)), rgb(embr.color), "and sees what the leaders set for it");
    assert(await viewer.locator("#paint").isDisabled(), "but cannot choose cities there either");
    const truth = (await serverState(server.url, tokens.admin)).plan;
    const targets = stageTargets(truth, 1);
    assert(targets.length >= room, `the Level 1 unlock has targets (${targets.length})`);
    assert((await viewer.textContent("#stage-caption")).includes(`${targets.length} target`), "the line counts them");
    await viewer.locator("#target-next").tap();
    await viewer.waitForFunction((id) => document.querySelector(`.marker[data-id="${id}"]`).classList.contains("found"), targets[0].id, { timeout: 4000 });
    assert((await viewer.textContent("#stage-caption")).startsWith(`1 of ${targets.length}`), "a tap on the arrow steps to the first target and names it");
    assert((await viewer.textContent("#stage-caption")).includes(targets[0].id), "by its city");
    equal(await viewer.evaluate(() => window.__planner.ui.selected), "", "without opening a record");
    await viewer.locator("#target-next").tap();
    await viewer.waitForFunction((id) => document.querySelector(`.marker[data-id="${id}"]`).classList.contains("found"), targets[1].id, { timeout: 4000 });
    equal(await viewer.locator("#map .found").count(), 1, "the outline moves along: one target at a time");
    await viewer.locator("#stage-caption").tap();
    await viewer.waitForSelector("#targets-dialog[open]");
    equal(await viewer.locator("#targets-list .target").count(), targets.length, "the full list has every target of the stage");
    const last = targets[targets.length - 1];
    await viewer.locator(`#targets-list .target[data-id="${last.id}"]`).tap();
    await viewer.waitForFunction((id) => !document.getElementById("targets-dialog").open && document.querySelector(`.marker[data-id="${id}"]`).classList.contains("found"), last.id, { timeout: 4000 });

    // An alliance over its cap at a stage shows on that stage's button and in the roster.
    const tight = CITIES.filter((c) => c.level === 2 && !truth.cities[c.id]?.planned && !truth.cities[c.id]?.locked).map((c) => c.id);
    equal((await send({ t: "city", id: tight[0], patch: { planned: "embr", status: "Proposed" } })).status, 200, "the full plan may still give EMBR a Level 2 city");
    await converge();
    assert(await viewer.evaluate(() => document.querySelector('.stage-chip[data-stage="2"]').classList.contains("over")), "the Level 2 button is flagged: EMBR is over its cap there");
    await viewer.locator('.stage-chip[data-stage="2"]').tap();
    assert(await viewer.evaluate(() => document.querySelector('#roster-body tr[data-alliance="embr"] td.total').classList.contains("over")), "and the roster shows the count in red at that stage");
    equal((await send({ t: "city", id: tight[0], patch: { planned: "", status: "Unassigned" } })).status, 200, "taken off again");

    // The picture that Save image makes is of the stage on screen.
    const [download] = await Promise.all([leaderA.waitForEvent("download", { timeout: 20000 }), leaderA.click("#export-png")]);
    const file = path.join(OUT, "scenario-stage.png");
    await download.saveAs(file);
    equal(readFileSync(file).subarray(1, 4).toString(), "PNG", "Save image works at a stage");
    await leaderA.click('.stage-chip[data-stage="7"]');
    await viewer.locator('.stage-chip[data-stage="7"]').tap();
    await converge();
  });

  await scenario("unlock stages: the admin notes when levels open, merges levels that open together, and the stages play through", async () => {
    const stageOf = (page) => page.evaluate(() => window.__planner.ui.stage);
    const chips = (page) => page.evaluate(() => [...document.querySelectorAll("#stage-chips .stage-chip")].map((n) => n.textContent).join(" "));
    await leaderA.click('.stage-chip[data-stage="3"]');
    await openAdmin();
    await admin.fill("#unlock-when-2", "Day 4");
    await admin.check("#unlock-off-3");
    await admin.click("#save-unlock");
    await admin.waitForFunction(() => document.getElementById("toast").textContent.includes("Unlock schedule saved"), null, { timeout: 5000 });
    await admin.click("#admin-dialog [data-close]");
    await converge();
    for (const [who, page] of pages()) equal(await chips(page), "All L1 L2 L4 L5 L6", `${who}: Level 3 opens with Level 4, so it has no stage of its own`);
    equal(await stageOf(leaderA), 4, "someone on the stage that went moves on to the one it joined");
    await leaderA.click('.stage-chip[data-stage="2"]');
    assert((await leaderA.textContent("#stage-caption")).includes("Day 4"), "the note on when a level opens shows under the buttons");
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op: { t: "meta", patch: { unlock: {} } } } })).status, 400, "a leader cannot change the schedule");
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op: { t: "stage", s: 3, id: "A1", holder: "" } } })).status, 400, "and nothing can be set for a stage that is switched off");

    // Play runs from the first stage to the full plan, every territory changing together, and stops there.
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "meta", patch: { unlock: { 2: { when: "Day 4" }, 3: { off: true }, 4: { off: true }, 5: { off: true } } } } } });
    await converge();
    await viewer.evaluate(() => document.getElementById("map-frame").scrollIntoView({ block: "start", behavior: "instant" }));
    equal(await stageOf(viewer), 7, "the watcher starts on the full plan");
    await viewer.locator("#stage-play").tap();
    const seen = [];
    for (let i = 0; i < 60; i++) {
      const now = await viewer.evaluate(() => `${window.__planner.ui.stage}${window.__planner.ui.playing ? "" : " stopped"}`);
      if (seen[seen.length - 1] !== now) seen.push(now);
      if (now === "7 stopped") break;
      await sleep(200);
    }
    equal(seen.join(", "), "1, 2, 6, 7 stopped", "Play starts at the first stage, steps through each one in use and stops on the full plan");
    await viewer.locator("#stage-play").tap();
    await viewer.waitForFunction(() => window.__planner.ui.playing && window.__planner.ui.stage === 1, null, { timeout: 3000 });
    await viewer.locator('.stage-chip[data-stage="6"]').tap();
    equal(await viewer.evaluate(() => `${window.__planner.ui.stage} ${window.__planner.ui.playing}`), "6 false", "a tap on a stage stops the play there");
    await viewer.locator('.stage-chip[data-stage="7"]').tap();
    await leaderA.click('.stage-chip[data-stage="7"]');

    // Clearing the stage plans leaves the full plan alone.
    const before = await planOf(admin);
    assert(Object.values(before.cities).some((c) => c.stages), "there are stage settings to clear");
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op: { t: "stageClear", s: 0 } } })).status, 400, "only an admin can clear the stage plans");
    await openAdmin();
    await admin.click("#clear-stages");
    await admin.waitForSelector("#confirm-dialog[open]");
    await admin.click("#confirm-yes");
    await admin.waitForFunction(() => document.getElementById("toast").textContent.includes("Stage plans cleared"), null, { timeout: 5000 });
    await admin.click("#admin-dialog [data-close]");
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "meta", patch: { unlock: {} } } } });
    await converge();
    const after = await planOf(viewer);
    assert(!Object.values(after.cities).some((c) => c.stages), "every stage setting is gone");
    equal(JSON.stringify(CITIES.map((c) => after.cities[c.id]?.planned || "")), JSON.stringify(CITIES.map((c) => before.cities[c.id]?.planned || "")), "and the full plan is exactly as it was");
    for (const [who, page] of pages()) equal(await chips(page), "All L1 L2 L3 L4 L5 L6", `${who}: every stage is back`);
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
    assert(await viewer.locator("#chip-locked").isVisible(), "people watching included");
    assert(await leaderA.locator("#paint").isDisabled(), "choosing cities is switched off while locked");
    assert(await leaderA.locator('#cap-choice [data-cap="8"]').isDisabled(), "and so is the city cap");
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
      ["the admin adds another hub", { t: "hubAdd", id: "H19", level: 1, x: 30, y: 30 }],
      ["the admin removes that hub again", { t: "hubRemove", id: "H19" }],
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
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op: { t: "stage", s: 2, id: "A9", holder: "test" } } })).status, 200, "and can hold a city at an unlock stage");
    equal(await admin.locator('.alliance-item[data-alliance="test"]').count(), 1, "the new alliance has a row in the Manage dialog");
    await admin.click('.alliance-item[data-alliance="test"] button');
    assert((await admin.textContent("#confirm-text")).includes("used on one or more cities"), "the admin is warned it is in use");
    await admin.click("#confirm-yes");
    await converge();
    for (const [who, page] of pages()) {
      equal((await city(page, "A10")).planned, "", `${who}: A10 is open again`);
      equal(JSON.stringify((await city(page, "A9")).stages || {}), "{}", `${who}: and so is what it held at an unlock stage`);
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

  await scenario("the Capital's territory is a hexagon cut out of its neighbours", async () => {
    const shape = await viewer.evaluate(() => {
      const svg = document.querySelector("#map");
      svg.scrollIntoView({ block: "center" });
      const d = document.querySelector('.cell[data-id="Capital"]').getAttribute("d");
      const pts = d.slice(1, -1).split("L").map((s) => s.split(",").map(Number));
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const radii = pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
      const at = (x, y) => {
        const pt = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM());
        return document.elementFromPoint(pt.x, pt.y)?.closest("[data-id]")?.dataset.id || "";
      };
      // just inside each corner, and just outside the middle of each side
      const inside = pts.map((p) => at(cx + (p[0] - cx) * 0.9, cy + (p[1] - cy) * 0.9));
      const outside = pts.map((p, i) => {
        const q = pts[(i + 1) % pts.length];
        return at(cx + ((p[0] + q[0]) / 2 - cx) * 1.12, cy + ((p[1] + q[1]) / 2 - cy) * 1.12);
      });
      return { count: pts.length, spread: Math.max(...radii) - Math.min(...radii), flat: Math.abs(pts[0][1] - cy) < 0.2, inside, outside };
    });
    equal(shape.count, 6, "six corners");
    assert(shape.spread < 0.3, `all the same distance from the Capital (spread ${shape.spread})`);
    assert(shape.flat, "with a corner pointing left and right, as in the game");
    equal(shape.inside.join(","), "Capital,Capital,Capital,Capital,Capital,Capital", "everything inside the hexagon is the Capital");
    assert(!shape.outside.includes("Capital") && !shape.outside.includes(""), `just outside each side is a neighbour (${shape.outside.join(",")})`);
    // A neighbour keeps one outline that follows the hexagon's edge: opening it draws that outline.
    await viewer.locator('.marker[data-id="F3"]').click();
    await viewer.waitForFunction(() => window.__planner.ui.selected === "F3", null, { timeout: 4000 });
    const same = await viewer.evaluate(() => document.querySelector(".selection").getAttribute("d") === document.querySelector('.cell[data-id="F3"]').getAttribute("d"));
    assert(same, "the selection outline is the neighbour's territory, bite included");
    await viewer.keyboard.press("Escape");
    await viewer.waitForFunction(() => window.__planner.ui.selected === "", null, { timeout: 4000 });
  });

  await scenario("a plan saved with the first three hubs gains the rest, and keeps what an admin changed", async () => {
    const old = () => ({ H1: { level: 1, x: 73.5, y: 51.6, approx: true }, H2: { level: 1, x: 74.1, y: 68.9, approx: true }, H3: { level: 0, x: 62.7, y: 64.2, approx: true } });
    const fresh = defaultPlan();
    // untouched: becomes exactly today's list, and a plan made for a hub survives
    const untouched = { ...defaultPlan(), hubs: old() };
    untouched.hubs.H3.holder = "embr";
    equal(upgradeHubs(untouched), true, "an old plan is changed");
    equal(JSON.stringify(hubsOf(untouched).map((h) => [h.id, h.level, h.x, h.y, h.placed])), JSON.stringify(hubsOf(fresh).map((h) => [h.id, h.level, h.x, h.y, h.placed])), "it ends up with the same ten hubs as a new plan");
    equal(untouched.hubs.H3.holder, "embr", "the holder planned for a hub is kept");
    equal(upgradeHubs(untouched), false, "doing it again changes nothing");
    // an admin already moved one, re-levelled one and removed one
    const worked = { ...defaultPlan(), hubs: old() };
    worked.hubs.H1 = { level: 1, x: 70, y: 50 };
    worked.hubs.H3.level = 1;
    delete worked.hubs.H2;
    upgradeHubs(worked);
    equal(JSON.stringify(worked.hubs.H1), JSON.stringify({ level: 1, x: 70, y: 50 }), "a hub the admin dragged stays where they put it");
    equal(worked.hubs.H3.level, 1, "a level the admin set is kept");
    equal("H2" in worked.hubs, false, "a hub the admin removed is not brought back");
    equal(Object.keys(worked.hubs).length, 9, "the seven new hubs are added");
    // an admin already added a hub of their own where a new one belongs
    const added = { ...defaultPlan(), hubs: { ...old(), H4: { level: 2, x: 56, y: 46, approx: true } } };
    upgradeHubs(added);
    equal(JSON.stringify(added.hubs.H4), JSON.stringify({ level: 2, x: 56, y: 46, approx: true }), "their hub is left alone");
    equal("H5" in added.hubs, false, "and no second hub is put on top of it");
    equal(Object.keys(added.hubs).length, 9, "the other new hubs are still added");
    equal(upgradeHubs(defaultPlan()), false, "a new plan needs nothing");

    // The second list had the level 3 hub level with E4. It goes up to the corner under the Capital.
    const spot = { x: fresh.hubs.H4.x, y: fresh.hubs.H4.y };
    equal(JSON.stringify(spot), JSON.stringify({ x: 45.1, y: 56.7 }), "a new plan has the level 3 hub under the Capital's lower-left side");
    const second = () => {
      const plan = defaultPlan();
      plan.hubs.H4 = { level: 3, x: 45.3, y: 59.6, holder: "stry", notes: "ours" };
      return plan;
    };
    const asSaved = second();
    equal(upgradeHubs(asSaved, 2), true, "a plan saved with the second list is changed");
    equal(JSON.stringify(asSaved.hubs.H4), JSON.stringify({ level: 3, ...spot, holder: "stry", notes: "ours" }), "the level 3 hub moves, and what was planned for it stays");
    equal(JSON.stringify({ ...asSaved.hubs, H4: 0 }), JSON.stringify({ ...fresh.hubs, H4: 0 }), "no other hub moves");
    equal(upgradeHubs(asSaved, 2), false, "doing it again changes nothing");
    equal(upgradeHubs(second(), 3), false, "a plan already on the current list is left alone");
    const dragged = second();
    dragged.hubs.H4 = { level: 3, x: 80, y: 20, approx: true };
    delete dragged.hubs.H7; // removed by an admin since
    upgradeHubs(dragged, 2);
    equal(JSON.stringify(dragged.hubs.H4), JSON.stringify({ level: 3, ...spot }), "it moves from wherever it had been dragged to: it was reported as misplaced");
    equal("H7" in dragged.hubs, false, "and a hub removed since is not brought back");
    const swapped = second();
    swapped.hubs.H4.level = 2; // an admin re-levelled it and made H9 the level 3 hub
    swapped.hubs.H9.level = 3;
    upgradeHubs(swapped, 2);
    equal(JSON.stringify([swapped.hubs.H4.x, swapped.hubs.H4.y, swapped.hubs.H9.x, swapped.hubs.H9.y]), JSON.stringify([45.3, 59.6, spot.x, spot.y]), "if another hub is the only level 3 one, that is the one that moves");
    const none = second();
    none.hubs.H4.level = 1;
    equal(upgradeHubs(none, 2), false, "with no level 3 hub on the map, nothing moves");
    const two = second();
    two.hubs.H4.level = 0;
    two.hubs.H1.level = 3;
    two.hubs.H2.level = 3;
    equal(upgradeHubs(two, 2), false, "nor with two of them and neither being H4");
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
    // Trade hubs move the same way.
    equal(await viewer.locator(".hub.unplaced").count(), 0, "the hubs read off the game are not marked approximate");
    const was = (await planOf(viewer)).hubs.H1;
    const hub = await admin.locator('.hub[data-id="H1"]').boundingBox();
    await admin.mouse.move(hub.x + hub.width / 2, hub.y + hub.height / 2);
    await admin.mouse.down();
    await admin.mouse.move(hub.x + hub.width / 2 - 26, hub.y + hub.height / 2 + 14, { steps: 8 });
    await admin.mouse.up();
    await admin.waitForFunction((x) => JSON.parse(window.__planner.snapshot().plan).hubs.H1?.x !== x, was.x, { timeout: 5000 });
    await admin.click("#move-done");
    await converge();
    const now = (await planOf(viewer)).hubs.H1;
    assert(now.x < was.x && now.y > was.y, `the viewer sees the hub where the admin dragged it (${was.x},${was.y} -> ${now.x},${now.y})`);
  });

  await scenario("a trade hub can be planned for an alliance", async () => {
    await leaderA.locator('.hub[data-id="H3"]').click();
    await leaderA.waitForFunction(() => window.__planner.ui.selected === "H3");
    await leaderA.selectOption("#hub-holder", "embr");
    await leaderA.fill("#hub-coords", "X:640 Y:402");
    await leaderA.click("#save-hub");
    await converge();
    equal((await planOf(viewer)).hubs.H3.holder, "embr", "viewer sees the hub's planned holder");
    equal(await viewer.textContent("#stat-hubs").catch(() => ""), "1 / 10", "hub count readout");
  });

  await scenario("the admin adds a trade hub, sets its level and takes it off again", async () => {
    equal(await viewer.locator(".hub[data-id]").count(), 10, "the map starts with the ten hubs seen in the game");
    equal((await viewer.textContent('.hub[data-id="H4"] text')).trim(), "3", "each shows its level");
    await openAdmin();
    await admin.click("#toggle-move");
    await admin.waitForSelector("#map-mode:not([hidden])");
    await admin.click("#add-hub");
    await admin.waitForFunction(() => !!JSON.parse(window.__planner.snapshot().plan).hubs.H11, null, { timeout: 5000 });
    await admin.click("#move-done");
    await converge();
    equal(await viewer.locator('.hub[data-id="H11"]').count(), 1, "the new hub appears on a viewer's map");
    equal(await leaderB.locator('.hub[data-id="H11"]').count(), 1, "and on a phone");
    equal(await viewer.textContent("#stat-hubs"), "1 / 11", "the hub count grows");
    const boxes = await admin.evaluate(() => {
      const box = (node) => node.getBoundingClientRect();
      const hub = box(document.querySelector('.hub[data-id="H11"] .diamond'));
      const cx = hub.left + hub.width / 2;
      const cy = hub.top + hub.height / 2;
      return { hit: document.elementFromPoint(cx, cy)?.closest("[data-id]")?.dataset.id || "" };
    });
    equal(boxes.hit, "H11", "the new hub lands where nothing covers it");
    equal((await viewer.textContent('.hub[data-id="H11"] text')).trim(), "?", "a hub whose level nobody has read yet shows a question mark");
    equal(await viewer.locator('.hub[data-id="H11"].unplaced').count(), 1, "and it is marked approximate until the admin drags it into place");
    await openAdmin();
    await admin.click("#toggle-move");
    await admin.waitForSelector("#map-mode:not([hidden])");
    const fresh = await admin.locator('.hub[data-id="H11"]').boundingBox();
    await admin.mouse.move(fresh.x + fresh.width / 2, fresh.y + fresh.height / 2);
    await admin.mouse.down();
    await admin.mouse.move(fresh.x + fresh.width / 2 + 9, fresh.y + fresh.height / 2 + 7, { steps: 6 });
    await admin.mouse.up();
    await admin.waitForFunction(() => !JSON.parse(window.__planner.snapshot().plan).hubs.H11?.approx, null, { timeout: 5000 });
    await admin.click("#move-done");
    await converge();
    equal(await viewer.locator(".hub.unplaced").count(), 0, "once dragged it is no longer shown as approximate");
    const born = (await planOf(viewer)).hubs.H11;

    // The admin reads the level in the game and sets it; leaders plan hubs but cannot change the list.
    await admin.locator('.hub[data-id="H11"]').click();
    await admin.waitForFunction(() => window.__planner.ui.selected === "H11");
    equal(await admin.locator("#hub-level-field").isVisible(), true, "the admin is offered the level");
    await admin.selectOption("#hub-level-select", "2");
    await admin.click("#save-hub");
    await converge();
    equal((await viewer.textContent('.hub[data-id="H11"] text')).trim(), "2", "the level shows on the map for everyone");
    await leaderA.locator('.hub[data-id="H11"]').click();
    await leaderA.waitForFunction(() => window.__planner.ui.selected === "H11");
    equal(await leaderA.locator("#hub-level-field").isVisible(), false, "a leader is not offered the level");
    equal(await leaderA.locator("#remove-hub").isVisible(), false, "or the Remove button");
    for (const op of [
      { t: "hubAdd", id: "H12", level: 1, x: 40, y: 40 },
      { t: "hubRemove", id: "H11" },
      { t: "hubMove", id: "H11", x: 10, y: 10 },
      { t: "hub", id: "H11", patch: { level: 3 } },
    ]) {
      const res = await api(server.url, "/api/op", { method: "POST", token: tokens.leaderA, body: { op } });
      equal(res.status, 400, `a leader's ${op.t} is refused`);
    }
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "hubAdd", id: "H11", level: 1, x: 40, y: 40 } } })).status, 400, "a hub cannot be added twice");
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "hub", id: "H20", patch: { notes: "x" } } } })).status, 400, "a hub that is not on the map cannot be planned");
    const kept = (await serverState(server.url, tokens.admin)).plan.hubs;
    equal(JSON.stringify([kept.H11.x, kept.H11.y, kept.H11.level, !!kept.H12]), JSON.stringify([born.x, born.y, 2, false]), "none of that changed the plan");

    // A leader plans it; then the admin finds it was a mistake and removes it while the leader has it open.
    await leaderA.selectOption("#hub-holder", "stry");
    await leaderA.click("#save-hub");
    await converge();
    equal(await viewer.textContent("#stat-hubs"), "2 / 11", "the plan for the new hub counts");
    await admin.click("#remove-hub");
    await admin.waitForSelector("#confirm-dialog[open]");
    await admin.click("#confirm-yes");
    await converge();
    for (const [name, page] of pages()) equal(await page.locator('.hub[data-id="H11"]').count(), 0, `the hub is gone from ${name}'s map`);
    equal(await viewer.textContent("#stat-hubs"), "1 / 10", "the count drops back");
    equal(await admin.evaluate(() => window.__planner.ui.selected), "", "the admin's sheet closed");
    equal(await leaderA.evaluate(() => window.__planner.ui.selected), "", "the leader's open record closed");
    assert((await leaderA.textContent("#toast")).includes("H11 was removed"), "and the leader is told why");
    assert(!("H11" in (await serverState(server.url, tokens.admin)).plan.hubs), "nothing of the hub is left on the server");
  });

  await scenario("drafting from the starting corners fills each corner alliance up to its city cap", async () => {
    const before = await planOf(viewer);
    const corners = before.alliances.filter((a) => a.corner);
    equal(corners.length, 4, "four alliances have a starting corner");
    for (const a of corners) assert(citiesOf(before, a.id) < capOf(a), `${a.tag} has room before the draft`);
    await openAdmin();
    await admin.click("#draft-corners");
    assert((await admin.textContent("#confirm-text")).includes("city cap"), "the admin confirms first, and is told about the cap");
    await admin.click("#confirm-yes");
    await converge(15000);
    const plan = await planOf(viewer);
    for (const a of corners) equal(citiesOf(plan, a.id), capOf(a), `${a.tag} is drafted up to its cap and no further`);
    equal(capOf(plan.alliances.find((a) => a.id === "nmvm")), 7, "an alliance with a higher cap gets the extra city");
    equal(plan.cities.A6.planned, "embr", "top left corner goes to EMBR");
    equal(plan.cities.A7.planned, "stry", "top right corner goes to STRY");
    equal(plan.cities.A33.planned, "nmvm", "bottom left corner goes to NMVM");
    equal(plan.cities.A36.planned, "sa01", "bottom right corner goes to SA01");
    equal(plan.cities.Capital?.planned || "", "", "the Capital is left open");
    equal(plan.cities.D1.planned, "sa01", "a finalized city is not touched");
    for (const [id, c] of Object.entries(before.cities)) if (c.planned) equal(plan.cities[id].planned, c.planned, `${id} keeps the plan it had`);
    const open = CITIES.filter((c) => !plan.cities[c.id]?.planned).length;
    equal(await viewer.textContent("#stat-unassigned"), String(open), "every other city stays open for the leaders to choose");
    assert((await viewer.locator("#routes .route").count()) >= 4, "advance routes are drawn from each corner");
    await openAdmin();
    await admin.click("#draft-corners");
    await admin.waitForFunction(() => document.getElementById("toast").textContent.includes("Nothing to draft"), null, { timeout: 5000 });
    await admin.click("#admin-dialog [data-close]");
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
    const staged = CITY_BY_ID.A5.level;
    const holder = (await city(admin, "A5")).planned === "sdk1" ? "sa03" : "sdk1";
    equal((await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "stage", s: staged, id: "A5", holder } } })).status, 200, "a stage setting to carry through the file");
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "meta", patch: { unlock: { 2: { when: "Day 4" } } } } } });
    await converge();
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
    equal(Object.keys(cleared).sort().join(","), "H1,H10,H2,H3,H4,H5,H6,H7,H8,H9", "the hubs stay on the map through a clear");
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
    equal(JSON.stringify(after.cities.A5.stages), JSON.stringify({ [staged]: holder }), "what is held at an unlock stage is restored");
    equal(after.meta.unlock?.[2]?.when, "Day 4", "and so is the unlock schedule");
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "stageClear", s: 0 } } });
    await api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "meta", patch: { unlock: {} } } } });
    await converge();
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
    equal(Object.keys(plan.hubs).sort().join(","), "H1,H10,H2,H3,H4,H5,H6,H7,H8,H9", "a file with no trade hubs leaves the map's hubs in place");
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
    await page.waitForSelector("#login-dialog[open]");
    await page.selectOption("#login-alliance", "__other");
    const gate = await page.evaluate(() => {
      const box = document.getElementById("login-dialog").getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: innerWidth, height: innerHeight };
    });
    assert(gate.left >= 0 && gate.right <= gate.width, "the sign-in dialog is no wider than a 320 px screen");
    assert(gate.top >= 0 && gate.bottom <= gate.height, "and no taller, with every field showing");
    await page.fill("#login-name", "Pip");
    await page.fill("#login-other", "TINY");
    await page.locator("#login-submit").scrollIntoViewIfNeeded();
    await page.locator("#login-submit").tap();
    await page.waitForFunction(() => window.__planner.store.session.name === "Pip" && !window.__planner.store.access.blocked, null, { timeout: 8000 });
    await sleep(1200);
    const fit = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, screen: document.documentElement.clientWidth }));
    assert(fit.page <= fit.screen, `the page (${fit.page} px) is no wider than the screen (${fit.screen} px)`);
    const roster = await page.evaluate(() => {
      const table = document.getElementById("roster-body").closest("table");
      const edge = table.parentElement.getBoundingClientRect().right;
      const last = [...table.querySelectorAll("tbody tr:first-child td")].pop().getBoundingClientRect();
      const powers = [...table.querySelectorAll(".pw")].map((el) => el.getBoundingClientRect());
      return { inside: last.right <= edge + 1, powers: powers.length, cut: powers.filter((b) => b.right > edge || b.width < 30).length };
    });
    assert(roster.inside, "the alliance table's last column is inside its panel");
    assert(roster.powers >= 8 && !roster.cut, `every alliance's power is written out in full there (${roster.powers} shown, ${roster.cut} cut)`);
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

  await scenario("small phones: every trade hub opens its own record, and the animated rings never take a tap", async () => {
    const small = await browser.newContext({ ...devices["Galaxy S9+"] });
    const page = await openPage(small, server.url, "small phone hubs", problems);
    await watch(page, { name: "Hubert", alliance: "sa03" });
    await sleep(1200);
    const showMap = async () => {
      await page.evaluate(() => document.getElementById("map-frame").scrollIntoView({ block: "start" }));
      await sleep(350);
    };
    await showMap();
    const look = await page.evaluate(() => {
      const hubs = [...document.querySelectorAll(".hub")];
      const covered = [];
      for (const hub of hubs) {
        const box = hub.querySelector(".diamond").getBoundingClientRect();
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        const owner = top?.closest("[data-id]");
        if (owner !== hub) covered.push(`${hub.dataset.id} is under ${owner?.dataset.id || top?.tagName}`);
      }
      const solid = [...document.querySelectorAll(".hub .halo, .marker .ring")].filter((node) => getComputedStyle(node).pointerEvents !== "none");
      return { ids: hubs.map((hub) => hub.dataset.id), covered, rings: document.querySelectorAll(".hub .halo, .marker .ring").length, solid: solid.length };
    });
    assert(look.ids.length >= 10, `the ten hubs are on the map (${look.ids.length})`);
    equal(look.covered.join("; "), "", "no hub is hidden under a city label, with the whole map on a 320 px screen");
    assert(look.rings > look.ids.length, "the hubs have halos and the Capital has its ring");
    equal(look.solid, 0, "halos and the Capital's ring let a tap through to what is under them");
    for (const id of look.ids) {
      const at = await page.evaluate((hid) => {
        const box = document.querySelector(`.hub[data-id="${hid}"] .diamond`).getBoundingClientRect();
        return [box.x + box.width / 2, box.y + box.height / 2];
      }, id);
      await page.touchscreen.tap(at[0], at[1]);
      await page.waitForFunction((want) => window.__planner.ui.selected === want, id, { timeout: 4000 });
      await closeEditor(page);
      await page.waitForFunction(() => window.__planner.ui.selected === "", null, { timeout: 4000 });
      await showMap();
      await sleep(250); // two taps closer together than this read as a double tap
    }
    await small.close();
  });

  await scenario("the map stays where it is before sign-in, watching, as a leader and as an admin, whatever the name", async () => {
    // Being signed out by a passcode change must not move the map under a finger, so the page
    // above the map has to be the same height for every role.
    const measure = (page) =>
      page.evaluate(async () => {
        document.getElementById("toolbar-wrap").open = true;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return {
          top: Math.round(document.getElementById("map-frame").getBoundingClientRect().top + scrollY),
          spare: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
    const screens = [
      ["a wide desktop", { viewport: { width: 1440, height: 900 } }],
      ["a laptop", { viewport: { width: 1280, height: 800 } }],
      ["a tablet", devices["iPad Mini"]],
      ["a phone", devices["iPhone 13"]],
      ["a 320 px phone", { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }],
    ];
    for (const [name, spec] of screens) {
      const context = await browser.newContext(spec);
      const page = await openPage(context, server.url, `layout on ${name}`, problems);
      await page.waitForSelector("#login-dialog[open]");
      await sleep(700);
      const closed = await measure(page);
      equal(closed.spare, 0, `${name}: the sign-in screen is no wider than the screen`);
      const long = { name: "Commander Longname 277 X", other: "Long Alliance Name 24 Ch" }; // 24 letters each, the longest allowed
      await watch(page, long);
      await sleep(250);
      const watching = await measure(page);
      equal(watching.top, closed.top, `${name}: the map is where it was once someone watching has signed in`);
      equal(watching.spare, 0, `${name}: a long name does not make the page wider than the screen`);
      await signIn(page, { ...long, code: editCode });
      await waitRole(page, "editor");
      await sleep(250);
      const leader = await measure(page);
      equal(leader.top, closed.top, `${name}: the map is where it was once a leader has signed in`);
      equal(leader.spare, 0, `${name}: the leader's page is no wider than the screen`);
      await page.evaluate(() => window.__planner.store.logout());
      await page.waitForSelector("#login-dialog[open]");
      await sleep(250);
      equal((await measure(page)).top, closed.top, `${name}: signing out does not move the map either`);
      await signIn(page, { name: "Nemo", code: ADMIN_CODE });
      await waitRole(page, "admin");
      await sleep(250);
      const boss = await measure(page);
      equal(boss.top, closed.top, `${name}: the map is in the same place for an admin`);
      equal(boss.spare, 0, `${name}: the admin's page is no wider than the screen`);
      // The passcodes are two taps from the admin's own name, with the toolbar folded or not.
      await page.evaluate(() => {
        document.getElementById("toolbar-wrap").open = false;
        scrollTo(0, 0);
      });
      await page.click("#account-button");
      await page.click("#account-admin");
      await page.waitForSelector("#admin-dialog[open]");
      await page.waitForFunction((code) => document.getElementById("admin-edit-code").value === code, editCode, { timeout: 5000 });
      const reach = await page.evaluate(() => {
        const box = (id) => document.getElementById(id).getBoundingClientRect();
        return { field: box("admin-edit-code").bottom, height: innerHeight, account: document.getElementById("account-dialog").open };
      });
      assert(reach.field <= reach.height, `${name}: the leader passcode is on screen as soon as Admin opens`);
      assert(!reach.account, `${name}: the account dialog is out of the way`);
      await page.locator("#save-codes").scrollIntoViewIfNeeded();
      assert(await page.locator("#save-codes").isVisible(), `${name}: Save passcodes can be reached`);
      await page.click("#admin-dialog [data-close]");
      await context.close();
    }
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
    await viewer.waitForFunction(() => (window.__planner.store.presence?.people || []).some((p) => p.name === "Kira" && p.focus === "E2"), null, { timeout: 5000 });
    // A small mark on the territory itself: the eye alone on a phone, the eye and a short name where there is room.
    const markOn = (page) =>
      page.evaluate(() => {
        const mark = document.querySelector('#watchers .watch[data-id="E2"]');
        if (!mark) return null;
        const box = mark.getBoundingClientRect();
        const label = document.querySelector('.marker[data-id="E2"] .pill').getBoundingClientRect();
        return {
          text: mark.querySelector("text").textContent,
          title: mark.querySelector("title").textContent,
          w: Math.round(box.width),
          h: Math.round(box.height),
          near: Math.abs(box.left - label.left) < 30 && Math.abs(box.bottom - label.top) < 12,
          flagged: document.querySelector('.marker[data-id="E2"]').classList.contains("watched"),
          moving: getComputedStyle(mark).animationName !== "none" || mark.querySelector("animate, animateMotion, animateTransform") !== null,
        };
      });
    for (const [who, page, wide] of [["viewer", viewer, false], ["admin", admin, true]]) {
      await page.waitForFunction(() => document.querySelector('#watchers .watch[data-id="E2"]'), null, { timeout: 5000 });
      const mark = await markOn(page);
      assert(mark.flagged && mark.near, `${who}: the mark sits on E2's label`);
      assert(mark.title.includes("Kira"), `${who}: it says who has the city open (${mark.title})`);
      equal(mark.text, wide ? "Kira" : "", `${who}: ${wide ? "with the name beside it" : "the eye alone, with the whole map on a phone"}`);
      assert(mark.w <= (wide ? 70 : 22) && mark.h <= 18, `${who}: it is a small mark (${mark.w} by ${mark.h})`);
      assert(!mark.moving, `${who}: and it stays still`);
    }
    equal(await leaderA.locator("#watchers .watch").count(), 0, "nobody's own open city is marked for them");
    await viewer.locator("#presence-button").tap();
    assert((await viewer.textContent("#presence-list")).includes("looking at E2"), "the online list says what Kira is looking at");
    // The line in the list leads to the territory on the map.
    await viewer.locator('#presence-list .where[data-id="E2"]').first().tap();
    await viewer.waitForFunction(() => !document.getElementById("presence-dialog").open && document.querySelector('.marker[data-id="E2"]').classList.contains("found"), null, { timeout: 4000 });
    equal(await viewer.evaluate(() => window.__planner.ui.selected), "", "showing it on the map opens nothing");
    await openCity(viewer, "E2", true);
    assert((await viewer.textContent("#city-also")).includes("Kira"), "the open record says who else has it open");
    await closeEditor(viewer);
    await closeEditor(leaderA);
    for (const page of [viewer, admin]) await page.waitForFunction(() => !document.querySelector("#watchers .watch") && !document.querySelector("#map .watched"), null, { timeout: 5000 });
  });

  await scenario("the Guide says how the page works and shows where each control is", async () => {
    const mapTop = (page) => page.evaluate(() => Math.round(document.getElementById("map-frame").getBoundingClientRect().top + scrollY));
    const openGuide = async (page, touch) => {
      const button = page.locator("#open-guide");
      if (touch) await button.tap();
      else await button.click();
      await page.waitForSelector("#guide-dialog[open]", { timeout: 4000 });
    };
    /** Presses one Show me and says what ended up outlined, once the page has stopped scrolling. */
    const showMe = async (page, spot, touch) => {
      const button = page.locator(`#guide-dialog .guide-show[data-spot="${spot}"]`);
      await button.scrollIntoViewIfNeeded();
      if (touch) await button.tap();
      else await button.click();
      await page.waitForFunction(() => !document.getElementById("guide-dialog").open && document.querySelector(".spot"), null, { timeout: 4000 });
      const read = () =>
        page.evaluate(() => {
          const marked = [...document.querySelectorAll(".spot")];
          if (marked.length !== 1) return { id: "", count: marked.length };
          const box = marked[0].getBoundingClientRect();
          return {
            id: marked[0].id,
            count: 1,
            top: Math.round(box.top),
            onScreen: box.width > 0 && box.height > 0 && box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth,
            outlined: getComputedStyle(marked[0]).outlineStyle !== "none",
          };
        });
      let hit = await read();
      for (let i = 0; i < 12; i++) {
        await sleep(150);
        const next = await read();
        const still = next.top === hit.top;
        hit = next;
        if (still && hit.onScreen) break;
      }
      return hit;
    };

    // Someone watching, on a phone.
    const top = await mapTop(viewer);
    equal(await viewer.locator(".tip, #guide-tips").count(), 0, "the page itself carries no tips: the Guide is one button at the top");
    await openGuide(viewer, true);
    equal(await viewer.locator("#guide-dialog .guide-item").count(), 8, "the Guide has eight short sections");
    const words = await viewer.textContent("#guide-dialog");
    for (const word of ["Who is who", "Unlock stages", "Step through the targets", "Choose cities", "City cap", "Save"]) assert(words.includes(word), `the Guide covers: ${word}`);
    const spots = await viewer.evaluate(() => [...document.querySelectorAll("#guide-dialog .guide-show")].map((b) => b.dataset.spot));
    equal(spots.join(" "), "map-key legend stage-chips stage-caption claim-start cap-choice presence-button account-button", "each section has a Show me");
    for (const [i, spot] of spots.entries()) {
      if (i) await openGuide(viewer, true);
      const hit = await showMe(viewer, spot, true);
      // Someone watching has no Choose cities button: the bar it belongs to is outlined instead.
      equal(hit.id, spot === "claim-start" ? "claim" : spot, `watching, Show me ${i + 1} outlines the control it is about`);
      assert(hit.outlined && hit.onScreen, `${spot}: outlined, and scrolled onto the screen`);
    }
    equal(await viewer.evaluate(() => window.__planner.ui.selected), "", "Show me opens nothing");
    await viewer.locator("#sync").tap();
    equal(await viewer.locator(".spot").count(), 0, "the next tap anywhere takes the outline off");
    await openGuide(viewer, true);
    await showMe(viewer, "stage-chips", true);
    await viewer.waitForFunction(() => !document.querySelector(".spot"), null, { timeout: 7000 });

    equal(await mapTop(viewer), top, "none of that moved the map");

    // A leader on a phone: Show me finds the real Choose cities button, and the bar around it while choosing.
    await openGuide(leaderB, true);
    equal((await showMe(leaderB, "claim-start", true)).id, "claim-start", "a leader is shown the Choose cities button itself");
    await leaderB.locator("#claim-start").tap();
    await leaderB.waitForFunction(() => document.body.classList.contains("choosing"), null, { timeout: 3000 });
    await openGuide(leaderB, true);
    equal((await showMe(leaderB, "claim-start", true)).id, "claim", "while choosing, the bar the cities are chosen from");
    await openGuide(leaderB, true);
    const cap = await showMe(leaderB, "cap-choice", true);
    assert(cap.id === "cap-choice" && cap.onScreen, "the city cap buttons are shown above the Save bar");
    const covered = await leaderB.evaluate(() => {
      const box = document.getElementById("cap-choice").getBoundingClientRect();
      const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return !document.getElementById("cap-choice").contains(at);
    });
    assert(!covered, "and not underneath it");
    await leaderB.locator("#claim-done").tap();
    await leaderB.waitForFunction(() => !document.body.classList.contains("choosing"), null, { timeout: 3000 });
    equal(Object.keys(await leaderB.evaluate(() => window.__planner.picks())).length, 0, "nothing was picked along the way");

    // The admin on a wide screen: the button says what it is.
    equal(await admin.evaluate(() => getComputedStyle(document.getElementById("open-guide"), "::after").content), '"Guide"', "on a wide screen the button reads Guide");
    await openGuide(admin, false);
    const wide = await showMe(admin, "claim-start", false);
    assert(wide.id === "claim-start" && wide.onScreen, "the admin is shown the Choose cities button");
    await admin.click("#sync");
    equal(await admin.locator(".spot").count(), 0, "a click takes the outline off");
    await converge();
  });

  await scenario("who is who: each held territory carries its alliance's tag, and a strip under the map lists every colour", async () => {
    const mapTop = (page) => page.evaluate(() => Math.round(document.getElementById("map-frame").getBoundingClientRect().top + scrollY));
    /** What the map and the strip under it say, for the stage on screen. */
    const read = (page) =>
      page.evaluate(() => {
        const box = (el) => {
          const r = el.getBoundingClientRect();
          return { top: Math.round(r.top + scrollY), h: Math.round(r.height) };
        };
        const whos = [...document.querySelectorAll('#map .marker[data-kind="city"] text.who')];
        return {
          tags: Object.fromEntries(whos.map((el) => [el.closest(".marker").dataset.id, el.textContent])),
          quiet: whos.every((el) => getComputedStyle(el).animationName === "none" && getComputedStyle(el).pointerEvents === "none"),
          tall: Math.max(0, ...whos.filter((el) => el.textContent).map((el) => el.getBoundingClientRect().height)),
          chips: [...document.querySelectorAll("#legend .legend-chip")].map((c) => `${c.dataset.alliance}:${c.querySelector("b").textContent}:${c.querySelector("span").textContent}`),
          legend: box(document.getElementById("legend")),
          bar: box(document.getElementById("stage-bar")),
          fits: document.documentElement.scrollWidth <= innerWidth,
          // Chips that are not whole inside the strip: off its side, or cut short.
          cut: (() => {
            const strip = document.getElementById("legend").getBoundingClientRect();
            return [...document.querySelectorAll("#legend .legend-chip")]
              .filter((c) => {
                const r = c.getBoundingClientRect();
                const tag = c.querySelector("b");
                return r.left < strip.left - 1 || r.right > strip.right + 1 || r.bottom > strip.bottom + 1 || tag.scrollWidth > tag.clientWidth + 1;
              })
              .map((c) => c.dataset.alliance)
              .join(",");
          })(),
          rows: new Set([...document.querySelectorAll("#legend .legend-chip")].map((c) => Math.round(c.getBoundingClientRect().top))).size,
        };
      });
    const expected = (plan, stage) => {
      const tagOf = Object.fromEntries(plan.alliances.map((a) => [a.id, a.tag]));
      return {
        tags: Object.fromEntries(CITIES.map((c) => [c.id, tagOf[holderAt(plan, c.id, stage)] || ""])),
        chips: plan.alliances.map((a) => `${a.id}:${a.tag}:${citiesAt(plan, a.id, stage)}`),
      };
    };
    const wrong = (got, want) => CITIES.filter((c) => got.tags[c.id] !== want.tags[c.id]).map((c) => `${c.id}=${got.tags[c.id]}`).join(" ");
    const toStage = async (page, n, touch) => {
      const chip = page.locator(`.stage-chip[data-stage="${n}"]`);
      if (touch) await chip.tap();
      else await chip.click();
      await page.waitForFunction((s) => window.__planner.ui.stage === s, n, { timeout: 3000 });
    };
    const send = (op) => api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op } });

    await converge();
    let { plan } = await serverState(server.url, tokens.admin);
    await toStage(viewer, 7, true);
    const top = await mapTop(viewer);

    // Someone watching on a phone, with the full plan on screen.
    let want = expected(plan, 7);
    let got = await read(viewer);
    equal(wrong(got, want), "", "every territory with a colour carries that alliance's tag, and an open one carries none");
    equal(got.chips.join(" "), want.chips.join(" "), "the strip under the map lists each alliance in roster order, with its tag and its city count");
    assert(got.quiet, "the tags stay still and never take a tap");
    assert(got.fits, "nothing reaches past the side of the phone's screen");
    equal(plan.alliances.length, 12, "the roster is the twelve alliances on the board");
    equal(got.cut, "", "all twelve are in view in the strip at once, with nothing to scroll to");
    equal(got.rows, 3, "in three rows of four on a phone");
    const first = got;

    // A city gains an alliance: its tag and the count follow, and nothing on the page moves.
    const roomy = plan.alliances.find((a) => citiesOf(plan, a.id) < capOf(a));
    const open = CITIES.find((c) => c.level === 1 && !plan.cities[c.id]?.planned && !plan.cities[c.id]?.locked);
    assert(roomy && open, "there is an open Level 1 city and an alliance with room for it");
    equal((await send({ t: "city", id: open.id, patch: { planned: roomy.id, status: "Proposed" } })).status, 200, `${open.id} is planned for ${roomy.tag}`);
    await converge();
    await viewer.waitForFunction(([id, tag]) => document.querySelector(`.marker[data-id="${id}"] text.who`).textContent === tag, [open.id, roomy.tag], { timeout: 4000 });
    ({ plan } = await serverState(server.url, tokens.admin));
    want = expected(plan, 7);
    got = await read(viewer);
    equal(wrong(got, want), "", `${open.id} now reads ${roomy.tag}, and no other tag changed`);
    equal(got.chips.join(" "), want.chips.join(" "), "and the strip counts one more city for it");
    assert(got.tall > 0 && got.tall <= 16, `a tag is small type (${Math.round(got.tall)} px tall)`);
    equal(got.legend.h, first.legend.h, "the strip is as tall as it was");
    equal(got.bar.top, first.bar.top, "so the stage buttons under it did not move");

    // An earlier stage: the tags are that stage's holders, and a level still locked has none.
    await toStage(viewer, 1, true);
    want = expected(plan, 1);
    got = await read(viewer);
    equal(wrong(got, want), "", "at the Level 1 unlock the tags say who holds each city then");
    assert(CITIES.filter((c) => c.level > 1).every((c) => got.tags[c.id] === ""), "a territory still locked at that stage carries no tag");
    equal(got.tags[open.id], roomy.tag, `${open.id} is ${roomy.tag}'s at that stage too`);
    equal(got.chips.join(" "), want.chips.join(" "), "and the strip counts the cities held at that stage");
    equal(got.legend.h, first.legend.h, "the strip keeps its height from stage to stage");
    equal(got.bar.top, first.bar.top, "and the stage buttons stay put");
    await toStage(viewer, 7, true);

    // A tap on the strip picks one alliance out; a second tap shows everyone again.
    const lit = () =>
      viewer.evaluate(() => {
        const cities = [...document.querySelectorAll('#map .marker[data-kind="city"]')];
        return {
          filter: window.__planner.ui.filters.alliance,
          select: document.getElementById("filter-alliance").value,
          pressed: [...document.querySelectorAll('#legend [aria-pressed="true"]')].map((c) => c.dataset.alliance).join(","),
          bright: cities.filter((m) => !m.classList.contains("dim")).map((m) => m.dataset.id).sort().join(","),
          count: cities.length,
        };
      });
    await viewer.locator(`#legend [data-alliance="${roomy.id}"]`).tap();
    await viewer.waitForFunction((id) => window.__planner.ui.filters.alliance === id, roomy.id, { timeout: 3000 });
    let state = await lit();
    equal(state.pressed, roomy.id, "the tapped alliance is marked in the strip");
    equal(state.select, roomy.id, "and in the filter above the map");
    equal(state.bright, CITIES.filter((c) => plan.cities[c.id]?.planned === roomy.id).map((c) => c.id).sort().join(","), "only its territories stay lit");
    await viewer.locator(`#legend [data-alliance="${roomy.id}"]`).tap();
    await viewer.waitForFunction(() => window.__planner.ui.filters.alliance === "", null, { timeout: 3000 });
    state = await lit();
    equal(state.pressed, "", "a second tap lets go of it");
    equal(state.bright.split(",").length, state.count, "and every territory is lit again");
    equal(await mapTop(viewer), top, "none of that moved the map");

    // A leader choosing on a phone: the tag follows each pick at once, before anything is saved.
    await toStage(leaderB, 7, true);
    const mine = plan.alliances.find((a) => a.id === "nmvm"); // leader B signed in with NMVM
    equal(await leaderB.inputValue("#paint"), mine.id, "the leader's own alliance is the one being chosen for");
    await leaderB.locator("#claim-start").tap();
    await leaderB.waitForFunction(() => document.body.classList.contains("choosing"), null, { timeout: 3000 });
    const room = citiesOf(plan, mine.id) < capOf(mine);
    const candidates = CITIES.filter((c) => c.level !== 7 && !plan.cities[c.id]?.locked && (plan.cities[c.id]?.planned === mine.id || (room && !plan.cities[c.id]?.planned))).map((c) => c.id);
    // One whose label is not under a trade hub, so the tap is the city's.
    const pick = await leaderB.evaluate((ids) => {
      for (const id of ids) {
        const pill = document.querySelector(`.marker[data-id="${id}"] .pill`);
        pill.scrollIntoView({ block: "center", behavior: "instant" });
        const b = pill.getBoundingClientRect();
        if (document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest(".marker")?.dataset.id === id) return id;
      }
      return "";
    }, candidates);
    assert(pick, "there is a city the leader can tap");
    await tapMarker(leaderB, pick);
    await leaderB.waitForFunction((id) => id in window.__planner.picks(), pick, { timeout: 3000 });
    const tagOf = Object.fromEntries(plan.alliances.map((a) => [a.id, a.tag]));
    const during = await leaderB.evaluate((id) => ({ shown: window.__planner.heldBy(id), saved: window.__planner.savedBy(id), tag: document.querySelector(`.marker[data-id="${id}"] text.who`).textContent }), pick);
    assert(during.shown !== during.saved, "the pick is on the map and not saved yet");
    equal(during.tag, tagOf[during.shown] || "", "and the tag already says what the pick would make it");
    await leaderB.tap("#claim-done");
    await leaderB.waitForFunction(() => !document.body.classList.contains("choosing") && !Object.keys(window.__planner.picks()).length, null, { timeout: 3000 });
    equal(await leaderB.evaluate((id) => document.querySelector(`.marker[data-id="${id}"] text.who`).textContent, pick), tagOf[during.saved] || "", "Cancel puts the saved tag back");

    // A wide screen: the same tags, and the strip is one row.
    await toStage(admin, 7, false);
    const wide = await read(admin);
    want = expected(plan, 7);
    equal(wrong(wide, want), "", "the admin's wide screen carries the same tags");
    equal(wide.chips.join(" "), want.chips.join(" "), "and the same strip");
    equal(wide.cut, "", "with all twelve in view there too");
    equal(wide.rows, 2, "in two rows of six");
    assert(wide.legend.h < first.legend.h, `which is shorter than the phone's three (${wide.legend.h} px against ${first.legend.h})`);

    // The strip is as tall as the roster needs and no taller: back to eight, it is one row on a
    // wide screen and two on a phone, and the ninth alliance brings the extra row back.
    const extra = plan.alliances.slice(8);
    for (const a of extra) equal((await send({ t: "allianceRemove", id: a.id })).status, 200, `${a.tag} is taken off the roster`);
    await converge();
    await viewer.waitForFunction(() => document.querySelectorAll("#legend .legend-chip").length === 8, null, { timeout: 4000 });
    await admin.waitForFunction(() => document.querySelectorAll("#legend .legend-chip").length === 8, null, { timeout: 4000 });
    let small = await read(viewer);
    let smallWide = await read(admin);
    equal(`${small.rows} ${small.cut}|${smallWide.rows} ${smallWide.cut}`, "2 |1 ", "eight alliances: two rows of four on a phone and one row on a wide screen, all in view");
    assert(small.legend.h < first.legend.h && smallWide.legend.h < wide.legend.h, "and the strip is a row shorter on both");
    equal(await mapTop(viewer), top, "the map did not move");
    for (const a of extra) equal((await send({ t: "alliance", a: { id: a.id, tag: a.tag, name: a.name, color: a.color, power: a.power, corner: a.corner } })).status, 200, `${a.tag} is put back`);
    await converge();
    await viewer.waitForFunction(() => document.querySelectorAll("#legend .legend-chip").length === 12, null, { timeout: 4000 });
    await admin.waitForFunction(() => document.querySelectorAll("#legend .legend-chip").length === 12, null, { timeout: 4000 });
    small = await read(viewer);
    smallWide = await read(admin);
    equal(`${small.rows} ${small.cut} ${small.legend.h}|${smallWide.rows} ${smallWide.cut} ${smallWide.legend.h}`, `3  ${first.legend.h}|2  ${wide.legend.h}`, "twelve again: the strip is as it was");
    ({ plan } = await serverState(server.url, tokens.admin));
    equal(plan.alliances.map((a) => a.id).join(" "), defaultPlan().alliances.map((a) => a.id).join(" "), "and the roster is in its order again");

    // Tidy up.
    equal((await send({ t: "city", id: open.id, patch: { planned: "", status: "Unassigned" } })).status, 200, `${open.id} is open again`);
    await converge();
    await viewer.waitForFunction((id) => document.querySelector(`.marker[data-id="${id}"] text.who`).textContent === "", open.id, { timeout: 4000 });
  });

  await scenario("alliance power is in plain sight, and a roster saved with the first board's numbers is brought up to date", async () => {
    await converge();
    let { plan } = await serverState(server.url, tokens.admin);
    equal(defaultPlan().alliances.map((a) => `${a.tag} ${formatPower(a.power)}`).join(", "), "SA01 33.44B, EMBR 32.36B, STRY 32.03B, NMVM 27.39B, ST3M 24.90B, PyR0 23.29B, SA03 22.41B, SDK1 17.19B, UbK 16.35B, BLZF 13.02B, SA0F 12.50B, UP27 8.49B", "a new plan starts with the Alliance Power board as it reads now: twelve alliances");
    const shown = defaultPlan().alliances.map((a) => a.color);
    equal(new Set(shown).size, 12, "each in a map colour of its own");
    /** The power each place on the page shows, and whether the roster's is in full view. */
    const read = (page) =>
      page.evaluate(() => {
        const rows = [...document.querySelectorAll("#roster-body tr[data-alliance]")].filter((r) => r.dataset.alliance !== "__none");
        const hidden = [];
        const dim = [];
        for (const r of rows) {
          const pw = r.querySelector(".pw");
          if (!pw) continue;
          pw.scrollIntoView({ block: "center", behavior: "instant" });
          const b = pw.getBoundingClientRect();
          // Both ends of the number are on screen, with nothing over them.
          if (document.elementFromPoint(b.left + 2, b.top + b.height / 2) !== pw || document.elementFromPoint(b.right - 2, b.top + b.height / 2) !== pw) hidden.push(r.dataset.alliance);
          const name = r.querySelector(".sub small");
          if (getComputedStyle(pw).color === getComputedStyle(name).color || Number(getComputedStyle(pw).fontWeight) < 600) dim.push(r.dataset.alliance);
        }
        return {
          roster: rows.map((r) => `${r.dataset.alliance}:${r.querySelector(".pw")?.textContent || ""}`).join(" "),
          strip: [...document.querySelectorAll("#legend .legend-chip")].map((c) => `${c.dataset.alliance}:${c.querySelector("small").textContent}`).join(" "),
          hidden: hidden.join(","),
          dim: dim.join(","),
        };
      });
    const wanted = (p) => p.alliances.map((a) => `${a.id}:${formatPower(a.power)}`).join(" ");
    for (const [who, page] of [["watching on a phone", viewer], ["a leader on a phone", leaderB], ["the admin's wide screen", admin]]) {
      const got = await read(page);
      equal(got.roster, wanted(plan), `${who}: the alliance table gives each alliance's power`);
      equal(got.hidden, "", `${who}: with the whole number in view, not cut short`);
      equal(got.dim, "", `${who}: in bold type, brighter than the name beside it`);
      equal(got.strip, wanted(plan), `${who}: and the strip under the map gives it too`);
    }

    // The roster editor changes it everywhere at once.
    const stry = plan.alliances.find((a) => a.id === "stry");
    const set = (power) => api(server.url, "/api/op", { method: "POST", token: tokens.admin, body: { op: { t: "alliance", a: { id: stry.id, tag: stry.tag, name: stry.name, color: stry.color, power, corner: stry.corner } } } });
    equal((await set(41234567890)).status, 200, "the admin gives STRY a new power");
    await converge();
    for (const page of [viewer, admin]) {
      await page.waitForFunction(() => document.querySelector('#roster-body tr[data-alliance="stry"] .pw')?.textContent === "41.23B" && document.querySelector('#legend [data-alliance="stry"] small').textContent === "41.23B", null, { timeout: 4000 });
    }
    equal((await set(stry.power)).status, 200, "and puts it back");
    await converge();
    ({ plan } = await serverState(server.url, tokens.admin));
    equal((await read(viewer)).roster, wanted(plan), "the table follows");

    // A roster saved with an earlier reading of the board: eight alliances, with that reading's power.
    const FIRST = { sa01: 33428039443, embr: 32005321687, stry: 31542725749, nmvm: 26643507355, st3m: 24779374622, pyr0: 23372940125, sa03: 23113099687, sdk1: 17827768746 };
    const SECOND = { sa01: 33438225762, embr: 32361451012, stry: 32003978747, nmvm: 27388800897, st3m: 24899026953, pyr0: 23785679240, sa03: 23700464882, sdk1: 18105681172 };
    const savedWith = (board) => {
      const made = defaultPlan();
      made.alliances = made.alliances.filter((a) => a.id in board);
      for (const a of made.alliances) a.power = board[a.id];
      return made;
    };
    const now = JSON.stringify(defaultPlan().alliances);
    const powerOf = (made, id) => made.alliances.find((a) => a.id === id)?.power;
    for (const [seed, board, name] of [[1, FIRST, "first"], [2, SECOND, "second"]]) {
      const old = savedWith(board);
      equal(upgradeRoster(old, seed), true, `a roster saved with the ${name} reading is changed`);
      equal(JSON.stringify(old.alliances), now, "to the board as it reads now: the newer power, and the four new alliances after the eight it had");
      equal(upgradeRoster(old, 3), false, "which is then left alone");
      const edited = savedWith(board);
      edited.alliances.find((a) => a.id === "stry").power = 40000000000; // an admin typed this
      edited.alliances = edited.alliances.filter((a) => a.id !== "pyr0"); // took one alliance off the roster
      edited.alliances.push({ id: "new1", tag: "NEW1", name: "Newcomers", color: "#123456", power: board.sa01, corner: "" }); // added one
      edited.alliances.push({ id: "a-9", tag: "ubk", name: "Unbroken", color: "#654321", power: 5, corner: "" }); // and had already added UbK by hand
      equal(upgradeRoster(edited, seed), true, `${name} reading: a roster an admin worked on is brought up to date too`);
      equal(powerOf(edited, "stry"), 40000000000, "but a power an admin typed is left as it is");
      equal(powerOf(edited, "new1"), board.sa01, "and so is an alliance the admin added");
      equal(powerOf(edited, "sa03"), powerOf(defaultPlan(), "sa03"), "the untouched ones follow the board");
      assert(!edited.alliances.some((a) => a.id === "pyr0"), "a removed alliance stays removed");
      equal(edited.alliances.filter((a) => a.tag.toLowerCase() === "ubk").map((a) => `${a.id}:${a.power}`).join(" "), "a-9:5", "an alliance already on the roster under that tag is not added a second time");
      equal(edited.alliances.slice(-3).map((a) => a.id).join(" "), "blzf sa0f up27", "the other three join at the end");
    }
    // A power typed by hand that happens to equal the first reading is not touched on a roster saved with the second.
    const typed = savedWith(SECOND);
    typed.alliances.find((a) => a.id === "sdk1").power = FIRST.sdk1;
    upgradeRoster(typed, 2);
    equal(powerOf(typed, "sdk1"), FIRST.sdk1, "only the reading a roster was saved with counts as untouched");
    const full = savedWith(SECOND);
    for (let i = 0; full.alliances.length < 39; i++) full.alliances.push({ id: `x${i}`, tag: `X${i}`, name: `Extra ${i}`, color: "#123456", power: 0, corner: "" });
    upgradeRoster(full, 2);
    equal(`${full.alliances.length} ${full.alliances.at(-1).id}`, "40 ubk", "a roster with room for one more takes one and stops at the limit of forty");
    equal(upgradeRoster(defaultPlan(), 3), false, "a new plan needs nothing");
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
    const tampered = `${Buffer.from(JSON.stringify({ n: "x", a: "", t: "STRY", r: "admin", k: 1, e: Date.now() + 1e9 })).toString("base64url")}.${t.split(".")[1]}`;
    equal((await api(server.url, "/api/op", { method: "POST", token: tampered, body: { op: { t: "reset" } } })).status, 403, "session with a swapped role");
    equal((await api(server.url, "/api/admin", { token: tokens.leaderA })).status, 403, "a leader cannot read the passcodes");
    equal((await api(server.url, "/api/setup", { method: "POST", body: { name: "x", alliance: "stry", code: "another-admin-code" } })).status, 409, "setup cannot be run twice");
    equal((await api(server.url, "/api/nope")).status, 404, "unknown route");
    const long = await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "city", id: "A1", patch: { notes: "n".repeat(5000) } } } });
    equal(long.status, 200, "long notes are accepted");
    await converge();
    equal((await city(admin, "A1")).notes.length, 600, "and cut to the 600 character limit");
    await api(server.url, "/api/op", { method: "POST", token: t, body: { op: { t: "city", id: "A1", patch: { notes: "" } } } });
  });

  await scenario("fifty changes fired at once all land, in one order, on every screen", async () => {
    const before = (await serverState(server.url, tokens.admin)).version;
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
              ws.send(JSON.stringify({ type: "auth", token: tokens.viewer }));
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
    await leaderA.waitForFunction(() => !window.__planner.store.session.name, null, { timeout: 8000 });
    await leaderA.waitForSelector("#toast:not([hidden])");
    assert((await leaderA.textContent("#toast")).includes("signed out"), "the leader is told they were signed out");
    await leaderA.waitForSelector("#login-dialog[open]");
    equal(await heldPlan(leaderA), "none", "and their screen no longer holds the plan");
    equal(await role(admin), "admin", "the admin who made the change stays signed in");
    await signIn(leaderA, { name: "Kira", alliance: "embr", code: oldCode });
    await leaderA.waitForSelector("#login-error:not([hidden])");
    await leaderA.fill("#login-code", editCode);
    await leaderA.click("#login-submit");
    await waitRole(leaderA, "editor");
    await signIn(leaderB, { name: "Mako", alliance: "nmvm", code: editCode });
    await waitRole(leaderB, "editor");
    await watch(viewer); // a new passcode ends every session, so people watching sign in again too
    tokens.admin = await tokenOf(admin);
    tokens.leaderA = await tokenOf(leaderA);
    tokens.leaderB = await tokenOf(leaderB);
    tokens.viewer = await tokenOf(viewer);
    await converge();
  });

  await scenario("a viewing passcode hides the plan from people without it", async () => {
    await openAdmin();
    await admin.fill("#admin-view-code", "view-277");
    await admin.click("#save-codes");
    await admin.waitForSelector("#toast:not([hidden])");
    await admin.click("#admin-dialog [data-close]");
    tokens.admin = await tokenOf(admin);
    equal((await api(server.url, "/api/state", { token: tokens.viewer })).status, 401, "a session from before the passcode no longer opens the plan");
    const noCode = await api(server.url, "/api/login", { method: "POST", body: { name: "Vee", other: "WOLF" } });
    equal(noCode.status, 403, "a name and an alliance are not enough for a private plan");
    await viewer.waitForSelector("#map-blocked:not([hidden])", { timeout: 8000 });
    await viewer.waitForSelector("#login-dialog[open]");
    assert((await viewer.textContent("#login-lead")).includes("private"), "the dialog says the plan is private");
    assert(await viewer.locator("#login-code-hint").isHidden(), "and no longer says the passcode can be left empty");
    await viewer.fill("#login-name", "Scout");
    await viewer.selectOption("#login-alliance", "__other");
    await viewer.fill("#login-other", "WOLF");
    await viewer.locator("#login-submit").tap();
    await viewer.waitForFunction(() => document.getElementById("login-error").textContent.includes("Enter the passcode"), null, { timeout: 5000 });
    await viewer.fill("#login-code", "guess");
    await viewer.locator("#login-submit").tap();
    await viewer.waitForFunction(() => document.getElementById("login-error").textContent.includes("not right"), null, { timeout: 5000 });
    await viewer.fill("#login-code", "view-277");
    await viewer.locator("#login-submit").tap();
    await waitRole(viewer, "viewer");
    await viewer.waitForSelector("#map-blocked", { state: "hidden" });
    await openCity(viewer, "A12", true);
    assert(await fieldsOff(viewer), "a viewer still cannot edit");
    await closeEditor(viewer);
    // Everyone was signed out by the passcode change. Open the plan up again, then sign them back in.
    await openAdmin();
    await admin.fill("#admin-view-code", "");
    await admin.click("#save-codes");
    await admin.waitForSelector("#toast:not([hidden])");
    await admin.click("#admin-dialog [data-close]");
    tokens.admin = await tokenOf(admin);
    equal((await api(server.url, "/api/state")).status, 401, "open again, the plan still asks who you are");
    for (const [page, who] of [[leaderA, { name: "Kira", alliance: "embr" }], [leaderB, { name: "Mako", alliance: "nmvm" }]]) {
      await page.waitForFunction(() => !window.__planner.store.session.name && !window.__planner.store.access.viewLocked, null, { timeout: 8000 });
      await signIn(page, { ...who, code: editCode });
      await waitRole(page, "editor");
    }
    await viewer.waitForFunction(() => !window.__planner.store.session.name && !window.__planner.store.access.viewLocked, null, { timeout: 8000 });
    await viewer.waitForFunction(() => !document.getElementById("login-code-hint").hidden, null, { timeout: 5000 });
    await watch(viewer);
    equal(await role(viewer), "guest", "with no viewing passcode, a name and an alliance open the plan again");
    tokens.leaderA = await tokenOf(leaderA);
    tokens.leaderB = await tokenOf(leaderB);
    tokens.viewer = await tokenOf(viewer);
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

  await scenario("the sign-in log outlives a restart, and coming back later is logged as a return visit", async () => {
    const before = await signinLog();
    equal(before.entries.filter((e) => e.kind === "visit").length, 0, "reloads and reconnects within half an hour are not logged again");
    await server.stop();
    await sleep(500);
    // The same database, with the half hour that counts as "away" set to nothing.
    server = await startServer({ port: opt.port, persist: server.dir, env: { VISIT_GAP_MINUTES: "0" } });
    for (const [, page] of pages()) await page.waitForFunction(() => window.__planner.store.status.state === "live", null, { timeout: 45000 });
    await sleep(500);
    const after = await signinLog();
    assert(after.total >= before.total + 4, `nothing was lost and four people came back (${before.total} entries before, ${after.total} after)`);
    for (const name of ["Nemo", "Kira", "Mako", "Vee"]) {
      assert(after.entries.some((e) => e.kind === "visit" && e.name === name), `${name}'s return is on record`);
    }
    equal(after.entries.find((e) => e.kind === "visit" && e.name === "Vee").role, "guest", "with what they came back as");
    await openAdmin();
    await admin.click("#open-signins");
    await admin.waitForFunction(() => document.getElementById("signins-list").textContent.includes("Came back"), null, { timeout: 5000 });
    await admin.uncheck("#signins-visits");
    assert(!(await admin.textContent("#signins-list")).includes("Came back"), "return visits can be hidden");
    assert((await admin.textContent("#signins-list")).includes("Signed in"), "leaving the sign-ins");
    await admin.check("#signins-visits");
    await admin.click("#signins-dialog [data-close]");
    await admin.click("#admin-dialog [data-close]");
    await converge(20000);
  });

  await scenario("repeated wrong passcodes are throttled", async () => {
    let last;
    for (let i = 0; i < 9; i++) last = await api(server.url, "/api/login", { method: "POST", body: { name: "Guess", other: "X", code: `wrong-${i}` } });
    equal(last.status, 429, "the ninth wrong guess is refused outright");
    assert(last.data.error.includes("Too many"), "with a wait time");
    const good = await api(server.url, "/api/login", { method: "POST", body: { name: "Kira", alliance: "embr", code: editCode } });
    equal(good.status, 429, "and guessing stays blocked for that address, even with the right code");
    equal((await signinLog()).entries.filter((e) => e.kind === "refused" && e.name === "Guess").length, 8, "every wrong guess that was looked at is in the sign-in log");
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
