// State 277 city planner: Cloudflare Worker + one Durable Object.
//
// The Worker serves the page from ./public and forwards /api/* to a single
// Durable Object, which holds the shared plan, checks passcodes, applies every
// change in order and pushes it to everyone connected over WebSocket.

import { DurableObject } from "cloudflare:workers";
import { defaultPlan, checkOp, applyOp, describeOp, allianceOf, upgradeHubs, HUB_SEED, CITY_BY_ID, HUB_BY_ID } from "../public/core.js";

const ROOM_NAME = "state-277";
const SESSION_DAYS = 30;
const LOG_LIMIT = 200;
const MAX_BODY = 600 * 1024;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILS = 8;
const RANK = { guest: 0, viewer: 1, editor: 2, admin: 3 };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const stub = env.PLANNER.get(env.PLANNER.idFromName(ROOM_NAME));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

// ------------------------------------------------------------------ helpers

const enc = new TextEncoder();
const dec = new TextDecoder();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

const fail = (status, error, extra = {}) => json({ error, ...extra }, status);

function b64url(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64url(text) {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function randomHex(bytes) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Short passcode from letters and digits that are hard to misread on a phone.
function randomCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const a = crypto.getRandomValues(new Uint8Array(8));
  const chars = [...a].map((b) => alphabet[b % alphabet.length]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

// Compares two strings without leaking where they differ.
async function sameText(a, b) {
  const [x, y] = await Promise.all([sha256(`a:${a}`), sha256(`a:${b}`)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function hashPasscode(code, saltHex) {
  const key = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(saltHex), iterations: 100000 },
    key,
    256,
  );
  return b64url(bits);
}

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
}

const oneLine = (v, max) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const normalizeCode = (v) => String(v ?? "").trim().slice(0, 64);

// --------------------------------------------------------------- the room

export class PlannerRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.failures = new Map(); // ip -> { count, until }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(() => this.load());
  }

  async load() {
    const stored = await this.ctx.storage.get(["plan", "version", "log", "config"]);
    const saved = stored.get("plan");
    this.plan = { ...defaultPlan(), ...(saved || {}) };
    this.version = stored.get("version") || 0;
    this.log = stored.get("log") || [];
    this.config = stored.get("config");
    if (!this.config) {
      this.config = {
        secret: randomHex(32),
        epoch: 1,
        editCode: randomCode(),
        viewCode: "",
        adminHash: "",
        adminSalt: "",
        hubSeed: HUB_SEED,
      };
      await this.ctx.storage.put("config", this.config);
    }
    if ((this.config.hubSeed || 1) < HUB_SEED) {
      // The hub list grew. A plan saved with the first list is brought up to date, once. Either
      // way the version moves on, so a screen that is open reloads the plan when it reconnects.
      if (saved) upgradeHubs(this.plan);
      this.version += 1;
      this.config.hubSeed = HUB_SEED;
      await this.ctx.storage.put({ plan: this.plan, version: this.version, config: this.config });
    }
  }

  get envAdminCode() {
    return normalizeCode(this.env.ADMIN_CODE);
  }

  get setupNeeded() {
    return !this.envAdminCode && !this.config.adminHash;
  }

  get viewLocked() {
    return !!this.config.viewCode;
  }

  // ---- sessions

  async issueToken(who) {
    const payload = b64url(
      enc.encode(
        JSON.stringify({
          n: who.name,
          a: who.alliance,
          r: who.role,
          k: this.config.epoch,
          e: Date.now() + SESSION_DAYS * 86400000,
        }),
      ),
    );
    return `${payload}.${await hmac(this.config.secret, payload)}`;
  }

  async readToken(token) {
    if (typeof token !== "string" || token.length > 2000) return null;
    const [payload, sig] = token.split(".");
    if (!payload || !sig) return null;
    if (!(await sameText(sig, await hmac(this.config.secret, payload)))) return null;
    let data;
    try {
      data = JSON.parse(dec.decode(unb64url(payload)));
    } catch {
      return null;
    }
    if (!data || data.k !== this.config.epoch || !(data.e > Date.now()) || !Object.hasOwn(RANK, data.r)) return null;
    return { name: String(data.n || ""), alliance: String(data.a || ""), role: data.r };
  }

  async whoIs(request) {
    const header = request.headers.get("authorization") || "";
    const who = header.startsWith("Bearer ") ? await this.readToken(header.slice(7)) : null;
    return who || { name: "", alliance: "", role: "guest" };
  }

  canView(who) {
    return !this.viewLocked || RANK[who.role] >= RANK.viewer;
  }

  async roleForCode(code) {
    if (!code) return null;
    if (this.envAdminCode && (await sameText(code, this.envAdminCode))) return "admin";
    if (this.config.adminHash && (await sameText(await hashPasscode(code, this.config.adminSalt), this.config.adminHash))) {
      return "admin";
    }
    if (this.config.editCode && (await sameText(code, this.config.editCode))) return "editor";
    if (this.config.viewCode && (await sameText(code, this.config.viewCode))) return "viewer";
    return null;
  }

  // ---- wrong-passcode throttle

  blockedFor(ip) {
    const f = this.failures.get(ip);
    if (!f) return 0;
    if (f.until < Date.now()) {
      this.failures.delete(ip);
      return 0;
    }
    return f.count >= LOGIN_MAX_FAILS ? Math.ceil((f.until - Date.now()) / 60000) : 0;
  }

  noteFailure(ip) {
    const f = this.failures.get(ip);
    if (!f || f.until < Date.now()) this.failures.set(ip, { count: 1, until: Date.now() + LOGIN_WINDOW_MS });
    else f.count += 1;
    if (this.failures.size > 5000) this.failures.clear();
  }

  // ---- routing

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path === "/api/ws") return this.openSocket(request);
      if (path === "/api/state" && request.method === "GET") return await this.getState(request);
      if (path === "/api/login" && request.method === "POST") return await this.login(request);
      if (path === "/api/setup" && request.method === "POST") return await this.setup(request);
      if (path === "/api/op" && request.method === "POST") return await this.postOp(request);
      if (path === "/api/admin" && request.method === "GET") return await this.getAdmin(request);
      if (path === "/api/admin" && request.method === "POST") return await this.postAdmin(request);
      return fail(404, "Not found.");
    } catch (err) {
      if (err instanceof BadRequest) return fail(err.status, err.message);
      console.error("planner error", err?.stack || err);
      return fail(500, "The server hit a problem. Try again.");
    }
  }

  async body(request) {
    const text = await request.text();
    if (text.length > MAX_BODY) throw new BadRequest(413, "That is too large to save.");
    try {
      const data = JSON.parse(text || "{}");
      if (data && typeof data === "object" && !Array.isArray(data)) return data;
    } catch {
      /* fall through */
    }
    throw new BadRequest(400, "The request was not understood.");
  }

  access() {
    return { viewLocked: this.viewLocked, setupNeeded: this.setupNeeded };
  }

  async getState(request) {
    const who = await this.whoIs(request);
    if (!this.canView(who)) return fail(401, "Enter the passcode to open the plan.", { access: this.access() });
    return json({
      version: this.version,
      plan: this.plan,
      log: this.log.slice(0, 60),
      access: this.access(),
      you: who,
      presence: this.presence(),
    });
  }

  async login(request) {
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const wait = this.blockedFor(ip);
    if (wait) return fail(429, `Too many wrong passcodes. Try again in ${wait} minute${wait === 1 ? "" : "s"}.`);
    const data = await this.body(request);
    const name = oneLine(data.name, 24);
    const alliance = allianceOf(this.plan, data.alliance) ? data.alliance : "";
    const code = normalizeCode(data.code);
    if (!name) return fail(400, "Enter the name people know you by in game.");
    if (this.setupNeeded) return fail(409, "This planner has not been set up yet.", { access: this.access() });
    const role = await this.roleForCode(code);
    if (!role) {
      this.noteFailure(ip);
      return fail(403, "That passcode is not right. Check with your state leadership.");
    }
    const you = { name, alliance, role };
    return json({ token: await this.issueToken(you), you });
  }

  // First run only: whoever opens a fresh deployment chooses the admin passcode.
  async setup(request) {
    if (!this.setupNeeded) return fail(409, "This planner already has an admin passcode.");
    const data = await this.body(request);
    const name = oneLine(data.name, 24);
    const code = normalizeCode(data.code);
    if (!name) return fail(400, "Enter your name.");
    if (code.length < 8) return fail(400, "Choose an admin passcode of at least 8 characters.");
    this.config.adminSalt = randomHex(16);
    this.config.adminHash = await hashPasscode(code, this.config.adminSalt);
    await this.ctx.storage.put("config", this.config);
    const you = { name, alliance: "", role: "admin" };
    return json({ token: await this.issueToken(you), you });
  }

  async postOp(request) {
    const who = await this.whoIs(request);
    const data = await this.body(request);
    const checked = checkOp(data.op, this.plan, who.role);
    if (checked.error) return fail(RANK[who.role] >= RANK.editor ? 400 : 403, checked.error);
    const op = checked.op;
    const at = Date.now();
    const entry = {
      at,
      by: who.name,
      alliance: allianceOf(this.plan, who.alliance)?.tag || "",
      text: describeOp(this.plan, op),
    };
    applyOp(this.plan, op, { by: who.name, at });
    this.version += 1;
    this.log.unshift(entry);
    if (this.log.length > LOG_LIMIT) this.log.length = LOG_LIMIT;
    await this.ctx.storage.put({ plan: this.plan, version: this.version, log: this.log });
    this.broadcast({ type: "op", version: this.version, op, entry });
    return json({ version: this.version, op, entry });
  }

  async getAdmin(request) {
    const who = await this.whoIs(request);
    if (who.role !== "admin") return fail(403, "Only an admin can see the passcodes.");
    return json(this.adminView());
  }

  adminView() {
    return {
      editCode: this.config.editCode,
      viewCode: this.config.viewCode,
      hasDeployAdminCode: !!this.envAdminCode,
      hasOwnAdminCode: !!this.config.adminHash,
    };
  }

  async postAdmin(request) {
    const who = await this.whoIs(request);
    if (who.role !== "admin") return fail(403, "Only an admin can change the passcodes.");
    const data = await this.body(request);
    const next = { ...this.config };
    let changed = false;
    if ("editCode" in data) {
      const code = normalizeCode(data.editCode);
      if (code.length < 6) return fail(400, "The leader passcode needs at least 6 characters.");
      next.editCode = code;
      changed = true;
    }
    if ("viewCode" in data) {
      const code = normalizeCode(data.viewCode);
      if (code && code.length < 4) return fail(400, "The viewing passcode needs at least 4 characters, or leave it empty.");
      next.viewCode = code;
      changed = true;
    }
    if (data.newEditCode) {
      next.editCode = randomCode();
      changed = true;
    }
    if ("adminCode" in data) {
      const code = normalizeCode(data.adminCode);
      if (code.length < 8) return fail(400, "The admin passcode needs at least 8 characters.");
      next.adminSalt = randomHex(16);
      next.adminHash = await hashPasscode(code, next.adminSalt);
      changed = true;
    }
    if (next.viewCode && (next.viewCode === next.editCode || (this.envAdminCode && next.viewCode === this.envAdminCode))) {
      return fail(400, "The viewing passcode must differ from the other passcodes.");
    }
    if (!changed && !data.signOutEveryone) return fail(400, "Nothing to change.");
    // Any passcode change ends existing sessions, so an old passcode stops working at once.
    next.epoch = this.config.epoch + 1;
    this.config = next;
    await this.ctx.storage.put("config", this.config);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(JSON.stringify({ type: "signout" }));
        ws.close(4001, "signed out");
      } catch {
        /* already gone */
      }
    }
    return json({ ...this.adminView(), token: await this.issueToken(who), you: who });
  }

  // ---- live connections

  openSocket(request) {
    if (request.headers.get("upgrade") !== "websocket") return fail(426, "Expected a WebSocket.");
    const origin = request.headers.get("origin");
    if (origin) {
      let host = "";
      try {
        host = new URL(origin).host;
      } catch {
        /* "null" and other non-URL origins */
      }
      if (host !== new URL(request.url).host) return fail(403, "Wrong origin.");
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    // The page introduces itself with an "auth" message next and is answered there.
    pair[1].serializeAttachment({ role: "guest", name: "", alliance: "" });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > 4000) return;
    let data;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    if (data?.type === "focus") {
      // Which city or hub this person has open, so others can see it on the map.
      const who = ws.deserializeAttachment() || {};
      const focus = typeof data.id === "string" && (data.id in CITY_BY_ID || data.id in HUB_BY_ID) ? data.id : "";
      if (!who.name || who.focus === focus) return;
      ws.serializeAttachment({ ...who, focus });
      this.broadcast({ type: "presence", presence: this.presence() });
      return;
    }
    if (data?.type === "auth") {
      const who = (await this.readToken(data.token)) || { role: "guest", name: "", alliance: "" };
      ws.serializeAttachment(who);
      if (this.canView(who)) {
        ws.send(JSON.stringify({ type: "hello", version: this.version, presence: this.presence() }));
        this.broadcast({ type: "presence", presence: this.presence() });
      } else {
        // Connected, but the plan needs a passcode this person does not hold.
        ws.send(JSON.stringify({ type: "locked" }));
      }
    }
  }

  async webSocketClose(ws) {
    try {
      ws.close();
    } catch {
      /* already closed */
    }
    this.broadcast({ type: "presence", presence: this.presence() }, ws);
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  presence(except) {
    const people = new Map();
    let count = 0;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const who = ws.deserializeAttachment() || {};
      if (!this.canView(who)) continue;
      count += 1;
      if (who.name) {
        const key = `${who.name}|${who.alliance}`;
        people.set(key, {
          name: who.name,
          alliance: allianceOf(this.plan, who.alliance)?.tag || "",
          color: allianceOf(this.plan, who.alliance)?.color || "",
          role: who.role,
          focus: who.focus || people.get(key)?.focus || "",
        });
      }
    }
    return { count, people: [...people.values()].slice(0, 40) };
  }

  broadcast(message, except) {
    if (message.type === "presence" && except) message = { ...message, presence: this.presence(except) };
    const text = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const who = ws.deserializeAttachment() || {};
      if (!this.canView(who)) continue;
      try {
        ws.send(text);
      } catch {
        /* socket is closing */
      }
    }
  }
}

class BadRequest extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
