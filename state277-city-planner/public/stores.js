// Where the shared plan lives. Three interchangeable stores with one interface:
//
//   ServerStore  the Cloudflare Worker in ../src/worker.js (passcodes, live WebSocket sync)
//   ClaudeStore  the page published as a Claude artifact (Claude sign-in, shared database)
//   LocalStore   no server reachable: this browser only
//
// Every store exposes: kind, plan, log, session, access, status, presence,
// on(event, fn), send(op), and (where supported) login / setup / logout / admin*.

import { defaultPlan, defaultMeta, checkOp, applyOp, describeOp, cityOf, allianceOf, CITY_BY_ID, HUB_BY_ID, isEmptyCity, hubExists, bareHub, upgradeHubs, HUB_SEED, upgradeRoster, ROSTER_SEED, withoutAlliance } from "./core.js";

class Emitter {
  constructor() {
    this.handlers = {};
  }
  on(event, fn) {
    (this.handlers[event] ||= []).push(fn);
  }
  emit(event, data) {
    for (const fn of this.handlers[event] || []) fn(data);
  }
}

const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      /* private mode: carry on without it */
    }
  },
};

class BaseStore extends Emitter {
  constructor() {
    super();
    this.plan = defaultPlan();
    this.log = [];
    this.session = { role: "guest", name: "", alliance: "" };
    this.access = { viewLocked: false, setupNeeded: false, blocked: false };
    this.status = { state: "loading", text: "Loading" };
    this.presence = null;
    this.features = { login: false, passcodes: false };
  }
  setStatus(state, text) {
    this.status = { state, text };
    this.emit("status");
  }
  get canEdit() {
    return this.session.role === "editor" || this.session.role === "admin";
  }
  get isAdmin() {
    return this.session.role === "admin";
  }
  /**
   * Several changes saved together. With no server to take them as one, they are tried out
   * on a copy first, each seeing the ones before it, and only then sent one by one.
   */
  async sendAll(ops) {
    const role = this.kind === "local" ? "admin" : this.session.role;
    const trial = structuredClone(this.plan);
    const good = [];
    for (const op of ops) {
      const checked = checkOp(op, trial, role);
      if (checked.noop) continue;
      if (checked.error) throw new Error(checked.error);
      applyOp(trial, checked.op);
      good.push(checked.op);
    }
    if (!good.length) throw new Error("Nothing to change.");
    for (const op of good) await this.send(op);
  }
}

// ------------------------------------------------------------------ server

const TOKEN_KEY = "state277.session";

export class ServerStore extends BaseStore {
  constructor() {
    super();
    this.kind = "server";
    this.features = { login: true, passcodes: true, signins: true };
    this.version = -1;
    this.roster = []; // the alliances to choose from at sign-in, while the plan itself is still closed
    this.token = storage.get(TOKEN_KEY) || "";
    this.retry = 0;
  }

  async api(path, options = {}) {
    const headers = { ...(options.body ? { "content-type": "application/json" } : {}) };
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    const res = await fetch(path, { method: options.method || "GET", headers, body: options.body ? JSON.stringify(options.body) : undefined, cache: "no-store" });
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* not JSON */
    }
    return { res, data };
  }

  /** True if this origin really runs the planner server. */
  static async probe() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      const data = await res.json();
      return !!data && (typeof data.version === "number" || !!data.access);
    } catch {
      return false;
    }
  }

  async start() {
    await this.refresh();
    this.connect();
    setInterval(() => {
      // Safety net while the live connection is down.
      if (!this.live && !document.hidden) this.refresh();
    }, 20000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        this.refresh();
        if (!this.live) this.connect();
      }
    });
    // Phones drop and regain signal all the time: say so, and catch up the moment it is back.
    window.addEventListener("offline", () => {
      this.live = false;
      this.setStatus("offline", "Offline");
    });
    window.addEventListener("online", () => {
      this.retry = 0;
      this.refresh().then(() => this.reconnect());
    });
  }

  /**
   * Fetches the whole plan. Answers can arrive late or out of order (a slow phone, a
   * sign-in half way through), so an answer is only used if it is still the newest
   * request and was asked with the session we still hold.
   */
  async refresh(second = false) {
    const sent = this.token;
    const seq = (this.refreshSeq = (this.refreshSeq || 0) + 1);
    let out;
    try {
      out = await this.api("/api/state");
    } catch {
      if (seq === this.refreshSeq) this.setStatus("offline", "Offline");
      return;
    }
    if (seq !== this.refreshSeq) return; // a newer request is already on its way
    if (sent !== this.token) return this.refresh(); // signed in or out meanwhile: ask again as who we are now
    const { res, data } = out;
    if (res.status === 401 && data) {
      // Nobody sees the plan before signing in. We are not signed in, our session ended,
      // or the plan needs a passcode we do not hold: forget what was on screen.
      const hadSession = !!this.token;
      if (hadSession) this.dropSession();
      this.access = { ...data.access, blocked: true };
      this.roster = Array.isArray(data.roster) ? data.roster : [];
      this.plan = defaultPlan();
      this.log = [];
      this.version = -1;
      this.presence = null;
      this.emit("change");
      this.emit("session");
      if (hadSession) this.emit("signedout");
      this.setStatus("locked", this.access.viewLocked ? "Passcode needed" : "Sign in to open the plan");
      return;
    }
    if (!res.ok || !data || typeof data.version !== "number") {
      this.setStatus("offline", "Server unavailable");
      return;
    }
    // A live change can overtake this answer. Never step back to an older plan: ask once more.
    if (data.version < this.version && !second) return this.refresh(true);
    const expired = this.token && !data.you.name;
    if (expired) this.dropSession();
    this.plan = { ...defaultPlan(), ...data.plan };
    this.log = data.log;
    this.version = data.version;
    this.access = { ...data.access, blocked: false };
    this.session = expired ? this.session : data.you;
    this.presence = data.presence;
    this.emit("session");
    this.emit("change");
    this.emit("presence");
    if (expired) this.emit("signedout");
    this.setStatus(this.live ? "live" : "syncing", this.live ? "Live" : "Connecting");
  }

  dropSession() {
    this.token = "";
    storage.set(TOKEN_KEY, null);
    this.session = { role: "guest", name: "", alliance: "", team: "" };
  }

  connect() {
    if (this.ws && this.ws.readyState <= 1) return;
    clearTimeout(this.reconnectTimer);
    let ws;
    try {
      ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/ws`);
    } catch {
      return this.scheduleReconnect();
    }
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return ws.close();
      this.retry = 0;
      // Always say who we are, signed in or not: the answer is "hello", or "signout" when
      // the plan needs a passcode we do not have.
      ws.send(JSON.stringify({ type: "auth", token: this.token || "" }));
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (ws.readyState !== 1) return;
        ws.send("ping");
        clearTimeout(this.pongTimer);
        this.pongTimer = setTimeout(() => ws.close(), 10000);
      }, 30000);
    };
    ws.onmessage = (event) => {
      if (this.ws !== ws) return; // a connection we have already replaced
      if (event.data === "pong") return clearTimeout(this.pongTimer);
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === "hello") {
        this.live = true;
        this.presence = msg.presence;
        this.emit("presence");
        if (this.focusId) this.focus(this.focusId);
        if (msg.version !== this.version) this.refresh();
        else this.setStatus("live", "Live");
      } else if (msg.type === "op") {
        this.receive(msg);
      } else if (msg.type === "presence") {
        this.presence = msg.presence;
        this.emit("presence");
      } else if (msg.type === "locked") {
        // The plan needs a passcode we do not hold. Stay connected and wait for a sign-in.
        this.live = false;
        if (!this.access.blocked || this.token) this.refresh();
      } else if (msg.type === "signout") {
        // Passcodes changed. If that was us, the new session is already on its way;
        // otherwise let the server say whether our session survived.
        // The server is hanging up on this connection: open a fresh one straight away
        // instead of waiting for the old one to finish closing.
        if (!this.rekeying) this.refresh().then(() => this.reconnect());
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.live = false;
      clearInterval(this.pingTimer);
      clearTimeout(this.pongTimer);
      if (this.status.state === "live") this.setStatus("syncing", "Reconnecting");
      this.scheduleReconnect();
    };
    ws.onerror = () => ws.close();
  }

  scheduleReconnect() {
    clearTimeout(this.reconnectTimer);
    const delay = Math.min(15000, 1000 * 2 ** this.retry++) + Math.random() * 500;
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  reconnect() {
    const old = this.ws;
    this.ws = null;
    this.live = false;
    try {
      old?.close();
    } catch {
      /* ignore */
    }
    this.connect();
  }

  receive({ version, op, entry }) {
    if (version <= this.version) return; // already applied (our own change, usually)
    if (version !== this.version + 1) return void this.refresh();
    applyOp(this.plan, op, { by: entry.by, at: entry.at });
    this.version = version;
    this.log.unshift(entry);
    if (this.log.length > 60) this.log.length = 60;
    this.emit("change", { op, entry });
  }

  async send(op) {
    let out;
    try {
      out = await this.api("/api/op", { method: "POST", body: { op } });
    } catch {
      throw new Error("No connection. Your change was not saved.");
    }
    const { res, data } = out;
    if (!res.ok) {
      if (res.status === 403 && this.token) await this.refresh();
      throw new Error(data?.error || "The server did not accept that change.");
    }
    this.receive(data);
  }

  /** Several changes saved together: the server takes all of them or none. */
  async sendAll(ops) {
    let out;
    try {
      out = await this.api("/api/op", { method: "POST", body: { ops } });
    } catch {
      throw new Error("No connection. Your changes were not saved.");
    }
    const { res, data } = out;
    if (!res.ok) {
      if (res.status === 403 && this.token) await this.refresh();
      throw new Error(data?.error || "The server did not accept those changes.");
    }
    for (const one of data.applied || []) this.receive(one);
  }

  /** Tells everyone else which city or hub this person has open. */
  focus(id) {
    this.focusId = id || "";
    if (this.ws?.readyState === 1 && this.session.name) this.ws.send(JSON.stringify({ type: "focus", id: this.focusId }));
  }

  /** `alliance` is one from the roster, or empty with its name typed in `other`. No passcode means watching. */
  async login({ name, alliance, other, code }) {
    const { res, data } = await this.api("/api/login", { method: "POST", body: { name, alliance, other, code } });
    if (!res.ok) throw new Error(data?.error || "Could not sign in.");
    await this.adopt(data);
  }

  async setup({ name, alliance, other, code }) {
    const { res, data } = await this.api("/api/setup", { method: "POST", body: { name, alliance, other, code } });
    if (!res.ok) throw new Error(data?.error || "Could not finish setup.");
    await this.adopt(data);
  }

  /** Who signed in, was refused or came back. Admins only. */
  async signins() {
    const { res, data } = await this.api("/api/admin/signins");
    if (!res.ok) throw new Error(data?.error || "Could not load the sign-in log.");
    return data;
  }

  /** Takes the session the server just issued, and waits until the plan it opens has arrived. */
  async adopt(data) {
    this.token = data.token;
    storage.set(TOKEN_KEY, data.token);
    this.session = data.you;
    this.emit("session");
    await this.refresh();
    this.reconnect();
  }

  async logout() {
    this.dropSession();
    this.emit("session");
    await this.refresh();
    this.reconnect();
  }

  async adminGet() {
    const { res, data } = await this.api("/api/admin");
    if (!res.ok) throw new Error(data?.error || "Could not load the passcodes.");
    return data;
  }

  async adminSet(patch) {
    // Changing a passcode ends every session, ours included: the answer carries our new one.
    this.rekeying = true;
    try {
      const { res, data } = await this.api("/api/admin", { method: "POST", body: patch });
      if (!res.ok) throw new Error(data?.error || "Could not save the passcodes.");
      this.token = data.token;
      storage.set(TOKEN_KEY, data.token);
      this.session = data.you;
      this.refresh().then(() => this.reconnect());
      return data;
    } finally {
      this.rekeying = false;
    }
  }
}

// ------------------------------------------------------------------- local

const LOCAL_KEY = "state277.local-plan.v1";

export class LocalStore extends BaseStore {
  constructor(reason) {
    super();
    this.kind = "local";
    this.reason = reason || "";
    this.session = { role: "admin", name: "You", alliance: "" };
  }

  async start() {
    try {
      const saved = JSON.parse(storage.get(LOCAL_KEY) || "null");
      if (saved?.plan?.alliances) {
        this.plan = { ...defaultPlan(), ...saved.plan };
        this.plan.hubs ||= {};
        this.log = Array.isArray(saved.log) ? saved.log : [];
        if ((saved.hubSeed || 1) < HUB_SEED || (saved.powerSeed || 1) < ROSTER_SEED) {
          if ((saved.hubSeed || 1) < HUB_SEED) upgradeHubs(this.plan, saved.hubSeed || 1);
          if ((saved.powerSeed || 1) < ROSTER_SEED) upgradeRoster(this.plan, saved.powerSeed || 1);
          storage.set(LOCAL_KEY, JSON.stringify({ plan: this.plan, log: this.log, hubSeed: HUB_SEED, powerSeed: ROSTER_SEED }));
        }
      }
    } catch {
      /* start fresh */
    }
    this.setStatus("local", "This device only");
    this.emit("session");
    this.emit("change");
  }

  async send(op) {
    const checked = checkOp(op, this.plan, "admin");
    if (checked.error) throw new Error(checked.error);
    const entry = { at: Date.now(), by: "You", alliance: "", text: describeOp(this.plan, checked.op) };
    applyOp(this.plan, checked.op, { by: "You", at: entry.at });
    this.log.unshift(entry);
    if (this.log.length > 60) this.log.length = 60;
    storage.set(LOCAL_KEY, JSON.stringify({ plan: this.plan, log: this.log, hubSeed: HUB_SEED, powerSeed: ROSTER_SEED }));
    this.emit("change", { op: checked.op, entry });
  }
}

// ------------------------------------------------------------------ claude

// Published as a Claude artifact: the shared database holds one document per city,
// alliance and moved marker, and viewers are identified by their Claude sign-in.
export class ClaudeStore extends BaseStore {
  constructor(db, user) {
    super();
    this.kind = "claude";
    this.db = db;
    this.user = user;
    this.names = {};
    this.parts = { cities: null, alliances: null, layout: null, hubs: null, meta: null, log: null };
  }

  async start() {
    const user = this.user;
    const [owner, admin, writer, uid] = await Promise.all([
      user?.isOwner?.() ?? false,
      user?.canEdit?.() ?? false,
      user?.can?.("data.write") ?? null,
      user?.id?.() ?? null,
    ]);
    this.uid = uid || "";
    // `null` means the platform has not said: keep the inputs and let a refused write decide.
    const role = owner || admin ? "admin" : writer === false ? "viewer" : "editor";
    this.session = { role, name: "", alliance: "" };
    this.emit("session");

    const loadTimer = setTimeout(() => {
      if (this.status.state === "loading") this.setStatus("offline", "Can't reach the shared plan yet");
    }, 10000);
    const settle = (snap) => {
      // A cached copy may be out of date: keep waiting for the store's own answer.
      if (snap.metadata?.fromCache) return;
      clearTimeout(loadTimer);
      if (this.status.state !== "live") this.setStatus("live", "Live");
    };
    const onError = () => {
      clearTimeout(loadTimer);
      this.setStatus("offline", "The shared plan is unavailable");
    };
    const watchCollection = (name) =>
      this.db.collection(name).onSnapshot((snap) => {
        this.parts[name] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        settle(snap);
        this.rebuild();
      }, onError);
    watchCollection("cities");
    watchCollection("alliances");
    watchCollection("layout");
    watchCollection("hubs");
    this.db.doc("plan/meta").onSnapshot((snap) => {
      this.parts.meta = snap.exists ? snap.data() : {};
      this.rebuild();
    }, onError);
    this.db.doc("activity/log").onSnapshot((snap) => {
      this.parts.log = snap.exists ? snap.data().entries || [] : [];
      this.rebuild();
    }, onError);
  }

  rebuild() {
    const { cities, alliances, layout, hubs, meta, log } = this.parts;
    const plan = { meta: { ...defaultMeta(), ...(meta || {}) }, alliances: [], cities: {}, layout: {}, hubs: {} };
    plan.alliances = (alliances || [])
      .slice()
      .sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.tag).localeCompare(String(b.tag)))
      .map((a) => ({
        id: a.id,
        tag: String(a.tag ?? ""),
        name: String(a.name ?? ""),
        color: /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : "#888888",
        power: Number(a.power) || 0,
        corner: a.corner || "",
        order: a.order || 0,
        ...(a.cap ? { cap: Number(a.cap) } : {}),
        ...(a.caps && typeof a.caps === "object" ? { caps: { ...a.caps } } : {}),
      }));
    for (const c of cities || []) if (CITY_BY_ID[c.id]) plan.cities[c.id] = { ...c };
    for (const p of layout || []) if (CITY_BY_ID[p.id]) plan.layout[p.id] = { x: Number(p.x), y: Number(p.y) };
    for (const h of hubs || []) {
      if (!HUB_BY_ID[h.id]) continue;
      const { id, ...rest } = h;
      plan.hubs[id] = rest;
    }
    this.plan = plan;
    this.log = (log || []).slice(0, 60);
    this.resolveNames();
    this.emit("change");
  }

  async resolveNames() {
    const ids = new Set();
    for (const e of this.log) if (e.uid) ids.add(e.uid);
    for (const c of Object.values(this.plan.cities)) if (c.uid) ids.add(c.uid);
    for (const h of Object.values(this.plan.hubs)) if (h.uid) ids.add(h.uid);
    const missing = [...ids].filter((id) => !(id in this.names));
    if (!missing.length || !this.user?.profiles) return;
    for (const id of missing) this.names[id] = "";
    try {
      const profiles = await this.user.profiles(missing);
      for (const id of missing) this.names[id] = profiles?.[id]?.name || "";
      this.emit("change");
    } catch {
      /* names stay blank */
    }
  }

  nameOf(uid) {
    return this.names[uid] || "Someone";
  }

  async write(fn) {
    try {
      await fn();
    } catch (err) {
      if (err?.code === "invalid_argument" && this.session.role !== "admin") {
        // The platform refused: this viewer cannot write shared data.
        this.session = { ...this.session, role: "viewer" };
        this.emit("session");
        throw new Error("You can view this plan but not change it. Ask the owner for Contributor access.");
      }
      if (err?.code === "quota_exceeded") throw new Error("The shared plan is full. Ask the owner to clear old data.");
      throw new Error("That change could not be saved. Try again.");
    }
  }

  async send(op) {
    const checked = checkOp(op, this.plan, this.session.role);
    if (checked.error) throw new Error(checked.error);
    op = checked.op;
    const db = this.db;
    const at = Date.now();
    const text = describeOp(this.plan, op);
    const stamp = this.uid ? { uid: this.uid, at } : { at };
    const cityDoc = (id, patch) => {
      const record = { ...cityOf(this.plan, id), ...patch, ...stamp };
      delete record.id;
      // Nothing stored and nothing to say: skip the write.
      if (isEmptyCity(record) && !this.plan.cities[id]) return Promise.resolve();
      return db.doc(`cities/${id}`).set(record);
    };
    await this.write(async () => {
      switch (op.t) {
        case "city":
          await cityDoc(op.id, op.patch);
          break;
        case "cities":
          for (const [id, patch] of Object.entries(op.patches)) await cityDoc(id, patch);
          break;
        case "stage":
        case "stageClear": {
          // The shared rules work out each city's new record; every record that changed is written.
          const next = applyOp({ ...this.plan, cities: { ...this.plan.cities } }, op).cities;
          for (const [id, record] of Object.entries(next)) {
            if (record === this.plan.cities[id]) continue;
            const { id: _, ...doc } = record;
            await db.doc(`cities/${id}`).set({ ...doc, ...stamp });
          }
          break;
        }
        case "alliance": {
          const existing = allianceOf(this.plan, op.a.id);
          if (op.a.corner) {
            for (const other of this.plan.alliances) {
              if (other.id !== op.a.id && other.corner === op.a.corner) {
                const { id, ...rest } = other;
                await db.doc(`alliances/${id}`).set({ ...rest, corner: "" });
              }
            }
          }
          const { id, ...rest } = op.a;
          // Editing the roster row does not touch the city cap, which is set on its own.
          await db.doc(`alliances/${id}`).set({ ...(existing?.cap ? { cap: existing.cap } : {}), ...(existing?.caps ? { caps: existing.caps } : {}), ...rest, order: existing?.order || at });
          break;
        }
        case "cap": {
          const existing = allianceOf(this.plan, op.id);
          if (existing) {
            const { id, ...rest } = existing;
            await db.doc(`alliances/${id}`).set({ ...rest, cap: op.cap });
          }
          break;
        }
        case "stageCap": {
          // The shared rules work out the alliance's new record, with that stage's cap in it.
          const next = allianceOf(applyOp({ ...this.plan, alliances: this.plan.alliances.map((a) => ({ ...a })) }, op), op.id);
          if (next) {
            const { id, ...rest } = next;
            await db.doc(`alliances/${id}`).set({ ...rest, caps: rest.caps || {} });
          }
          break;
        }
        case "allianceRemove":
          await db.doc(`alliances/${op.id}`).delete();
          for (const [id, c] of Object.entries(this.plan.cities)) {
            const patch = {};
            for (const key of ["owner", "planned", "backup"]) if (c[key] === op.id) patch[key] = "";
            const stages = withoutAlliance(c.stages, op.id);
            if (stages) patch.stages = stages;
            if (Object.keys(patch).length) await cityDoc(id, patch);
          }
          for (const [id, h] of Object.entries(this.plan.hubs)) {
            if (h.holder === op.id) await db.doc(`hubs/${id}`).set({ ...h, holder: "" });
          }
          break;
        case "move":
          await db.doc(`layout/${op.id}`).set({ x: op.x, y: op.y });
          break;
        case "moveReset":
          for (const id of Object.keys(this.plan.layout)) await db.doc(`layout/${id}`).delete();
          break;
        case "hub":
          await db.doc(`hubs/${op.id}`).set({ ...(this.plan.hubs[op.id] || {}), ...op.patch, ...stamp });
          break;
        case "hubMove": {
          const { approx, ...rest } = this.plan.hubs[op.id] || {};
          await db.doc(`hubs/${op.id}`).set({ ...rest, x: op.x, y: op.y });
          break;
        }
        case "hubAdd":
          await db.doc(`hubs/${op.id}`).set({ level: op.level, x: op.x, y: op.y, approx: true, ...stamp });
          break;
        case "hubRemove":
          await db.doc(`hubs/${op.id}`).delete();
          break;
        case "meta":
          await db.doc("plan/meta").set({ ...this.plan.meta, ...op.patch });
          break;
        case "reset":
          for (const id of Object.keys(this.plan.cities)) await db.doc(`cities/${id}`).delete();
          for (const [id, h] of Object.entries(this.plan.hubs)) {
            if (hubExists(this.plan, id)) await db.doc(`hubs/${id}`).set(bareHub(h));
            else await db.doc(`hubs/${id}`).delete();
          }
          break;
        case "import": {
          for (const id of Object.keys(this.plan.cities)) if (!op.plan.cities[id]) await db.doc(`cities/${id}`).delete();
          for (const a of this.plan.alliances) if (!op.plan.alliances.some((x) => x.id === a.id)) await db.doc(`alliances/${a.id}`).delete();
          for (const id of Object.keys(this.plan.layout)) if (!op.plan.layout[id]) await db.doc(`layout/${id}`).delete();
          for (const id of Object.keys(this.plan.hubs)) if (!op.plan.hubs[id]) await db.doc(`hubs/${id}`).delete();
          for (const [id, h] of Object.entries(op.plan.hubs)) await db.doc(`hubs/${id}`).set(h);
          let order = 1;
          for (const a of op.plan.alliances) {
            const { id, ...rest } = a;
            await db.doc(`alliances/${id}`).set({ ...rest, order: order++ });
          }
          for (const [id, c] of Object.entries(op.plan.cities)) await db.doc(`cities/${id}`).set({ ...c, ...stamp });
          for (const [id, p] of Object.entries(op.plan.layout)) await db.doc(`layout/${id}`).set(p);
          await db.doc("plan/meta").set({ ...defaultMeta(), ...op.plan.meta });
          break;
        }
      }
      const entry = { at, text, ...(this.uid ? { uid: this.uid } : {}) };
      await db.doc("activity/log").set({ entries: [entry, ...this.log].slice(0, 60) });
    });
  }
}

// ------------------------------------------------------------------ choose

async function waitForClaude(ms) {
  const framed = window.self !== window.top;
  const until = Date.now() + (framed ? ms : 0);
  while (!window.claude?.use && Date.now() < until) await new Promise((r) => setTimeout(r, 50));
  return window.claude?.use ? window.claude : null;
}

export async function createStore() {
  const claude = await waitForClaude(1500);
  if (claude) {
    const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
    if (db) return new ClaudeStore(db, user);
    return new LocalStore("Sign in to Claude to open the shared plan. Until then, changes stay on this device.");
  }
  if (await ServerStore.probe()) return new ServerStore();
  return new LocalStore("No planner server answered here, so changes stay on this device only.");
}
