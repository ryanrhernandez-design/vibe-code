// Draws the current plan to a canvas so it can be saved as a PNG and dropped into
// alliance mail or chat. Same geometry as the live map, laid out as a briefing sheet.

import { MAP_W, MAP_H, CITIES, CORNERS, cityOf, hubsOf, positionOf, allianceOf, planStats, advanceRoutes, tradeRoutes } from "./core.js";

const DISPLAY = '"Big Shoulders Display", "Arial Narrow", Impact, sans-serif';
const BODY = '"Barlow Semi Condensed", "Segoe UI", Arial, sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';

const INK = "#e9e6df";
const DIM = "#9da6ae";
const SIGNAL = "#ffc21a";
const ALERT = "#ff4d5e";
const SEAM = "#3a424a";

const STATUS_OPACITY = { Unassigned: 0.45, Proposed: 0.42, Reserved: 0.6, "Planned Transfer": 0.6, Contested: 0.6, Confirmed: 0.9, Protected: 0.9, "Do Not Attack": 0.9 };
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : "#888888");

export async function renderPlanImage(plan, { cellRings, colorBy = "planned", showHubs = true, showRoutes = true } = {}) {
  try {
    await Promise.all([
      document.fonts.load(`900 40px ${DISPLAY}`),
      document.fonts.load(`600 20px ${BODY}`),
      document.fonts.load(`500 16px ${MONO}`),
    ]);
  } catch {
    /* fall back to system fonts */
  }

  const K = 1.6; // map scale
  const pad = 48;
  const head = 150;
  const strip = 40;
  const mapW = MAP_W * K;
  const mapH = MAP_H * K;
  const legendW = 470;
  const W = pad + mapW + 36 + legendW + pad;
  const H = head + strip + mapH + strip + 70;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  const stats = planStats(plan);

  g.fillStyle = "#15181b";
  g.fillRect(0, 0, W, H);

  // Header
  g.fillStyle = SIGNAL;
  g.beginPath();
  g.moveTo(pad, 40);
  g.lineTo(pad + 96, 40);
  g.lineTo(pad + 114, 58);
  g.lineTo(pad + 114, 118);
  g.lineTo(pad + 18, 118);
  g.lineTo(pad, 100);
  g.closePath();
  g.fill();
  g.fillStyle = "#191300";
  g.font = `900 54px ${DISPLAY}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("277", pad + 57, 81);
  g.textAlign = "left";
  g.fillStyle = DIM;
  g.font = `500 17px ${MONO}`;
  g.fillText("LAST Z  ·  STATE 277  ·  TERRITORY BOARD", pad + 138, 56);
  g.fillStyle = INK;
  g.font = `900 62px ${DISPLAY}`;
  g.fillText(String(plan.meta.title || "State 277 City Plan").toUpperCase(), pad + 138, 98);
  g.textAlign = "right";
  g.fillStyle = DIM;
  g.font = `400 17px ${MONO}`;
  g.fillText(`EXPORTED ${new Date().toLocaleString([], { dateStyle: "medium", timeStyle: "short" }).toUpperCase()}`, W - pad, 62);
  g.fillText(`${stats.assigned} ASSIGNED  ·  ${stats.unassigned} OPEN  ·  ${stats.contested} CONTESTED`, W - pad, 92);
  g.textAlign = "left";

  const ox = pad;
  const oy = head + strip;
  const X = (x) => ox + x * K;
  const Y = (y) => oy + y * K;

  // Starting corners
  g.font = `600 18px ${MONO}`;
  for (const corner of Object.keys(CORNERS)) {
    const a = plan.alliances.find((x) => x.corner === corner);
    if (!a) continue;
    const right = corner.endsWith("r");
    const top = corner.startsWith("t");
    const y = top ? oy - strip / 2 : oy + mapH + strip / 2;
    const label = `${a.tag}  STARTS HERE`;
    g.textAlign = right ? "right" : "left";
    g.fillStyle = safeColor(a.color);
    g.fillRect(right ? ox + mapW - 16 : ox, y - 8, 16, 16);
    g.fillStyle = INK;
    g.fillText(label, right ? ox + mapW - 26 : ox + 26, y + 1);
  }
  g.textAlign = "left";

  // Map plate
  g.fillStyle = "#101316";
  g.fillRect(ox, oy, mapW, mapH);
  g.save();
  g.beginPath();
  g.rect(ox, oy, mapW, mapH);
  g.clip();

  for (const city of CITIES) {
    const rings = (cellRings?.[city.id] || []).filter((ring) => ring.length > 2);
    if (!rings.length) continue;
    const c = cityOf(plan, city.id);
    const a = allianceOf(plan, colorBy === "owner" ? c.owner : c.planned);
    g.beginPath();
    for (const ring of rings) {
      ring.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
      g.closePath();
    }
    g.globalAlpha = a ? (colorBy === "owner" ? 0.85 : STATUS_OPACITY[c.status] ?? 0.6) : 1;
    g.fillStyle = a ? safeColor(a.color) : "#2b3239";
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = city.level === 7 ? SIGNAL : "#101316"; // the Capital's hexagon, drawn last
    g.lineWidth = 3;
    g.stroke();
  }

  if (showRoutes) {
    g.lineCap = "round";
    for (const route of advanceRoutes(plan)) {
      g.strokeStyle = safeColor(route.alliance.color);
      g.globalAlpha = 0.9;
      g.lineWidth = 3;
      g.setLineDash([2, 12]);
      g.beginPath();
      for (const [a, b] of route.legs) {
        g.moveTo(X(a.x), Y(a.y));
        g.lineTo(X(b.x), Y(b.y));
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  if (showHubs) {
    if (showRoutes) {
      g.globalAlpha = 0.7;
      g.lineWidth = 2;
      g.setLineDash([10, 8]);
      for (const [a, b, holder] of tradeRoutes(plan)) {
        g.strokeStyle = safeColor(allianceOf(plan, holder)?.color || SIGNAL);
        g.beginPath();
        g.moveTo(X(a.x), Y(a.y));
        g.lineTo(X(b.x), Y(b.y));
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    g.setLineDash([]);
    for (const record of hubsOf(plan)) {
      const a = allianceOf(plan, record.holder);
      const cx = X((record.x / 100) * MAP_W);
      const cy = Y((record.y / 100) * MAP_H);
      const r = (6 + Math.max(record.level, 1) * 2.4) * 1.7;
      g.beginPath();
      g.moveTo(cx, cy - r);
      g.lineTo(cx + r, cy);
      g.lineTo(cx, cy + r);
      g.lineTo(cx - r, cy);
      g.closePath();
      g.fillStyle = a ? safeColor(a.color) : "#101316";
      g.fill();
      g.strokeStyle = SIGNAL;
      g.lineWidth = 2.5;
      g.setLineDash(record.placed ? [] : [5, 4]);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = a ? "#ffffff" : SIGNAL;
      g.font = `600 15px ${MONO}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(record.level ? String(record.level) : "?", cx, cy + 1);
    }
  }
  g.setLineDash([]);

  // City markers
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const city of CITIES) {
    const c = cityOf(plan, city.id);
    const pos = positionOf(plan, city.id);
    const cx = X((pos.x / 100) * MAP_W);
    const cy = Y((pos.y / 100) * MAP_H);
    const capital = city.level === 7;
    const label = capital ? "CAP" : city.id;
    g.font = `600 ${capital ? 17 : 15}px ${MONO}`;
    const w = capital ? 58 : 16 + label.length * 9.6;
    const hgt = capital ? 30 : 25;
    g.fillStyle = "rgba(13,16,19,0.88)";
    g.strokeStyle = c.status === "Contested" ? ALERT : c.priority !== "normal" || capital ? SIGNAL : "rgba(233,230,223,0.55)";
    g.lineWidth = c.priority === "critical" ? 4.5 : c.priority === "high" || c.status === "Contested" || capital ? 3 : 1.5;
    g.setLineDash(c.status === "Contested" ? [5, 3] : []);
    g.beginPath();
    g.rect(cx - w / 2, cy - hgt / 2, w, hgt);
    g.fill();
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = capital ? SIGNAL : INK;
    g.fillText(label, cx, cy + 1);
    if (c.locked) {
      g.fillStyle = SIGNAL;
      g.beginPath();
      g.arc(cx + w / 2, cy - hgt / 2, 5.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
  g.strokeStyle = SEAM;
  g.lineWidth = 2;
  g.strokeRect(ox, oy, mapW, mapH);

  // Legend
  const lx = ox + mapW + 36;
  let ly = oy;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.fillStyle = DIM;
  g.font = `500 16px ${MONO}`;
  g.fillText("ALLIANCES  ·  PLANNED CITIES", lx, ly + 16);
  ly += 34;
  const levels = [1, 2, 3, 4, 5, 6, 7];
  const rowH = Math.min(92, Math.max(58, (mapH - 250) / Math.max(1, plan.alliances.length + 1)));
  const drawRow = (color, tag, name, total, perLevel) => {
    g.fillStyle = color;
    g.fillRect(lx, ly, 14, rowH - 16);
    g.fillStyle = INK;
    g.font = `600 24px ${MONO}`;
    g.fillText(tag, lx + 28, ly + 22);
    g.fillStyle = DIM;
    g.font = `400 18px ${BODY}`;
    g.fillText(name.length > 26 ? `${name.slice(0, 25)}…` : name, lx + 28 + g.measureText("").width + 110, ly + 21);
    g.textAlign = "right";
    g.fillStyle = INK;
    g.font = `900 36px ${DISPLAY}`;
    g.fillText(String(total), lx + legendW, ly + 28);
    g.textAlign = "left";
    if (rowH >= 58) {
      g.font = `400 14px ${MONO}`;
      g.fillStyle = DIM;
      g.fillText(levels.map((lv) => `${lv === 7 ? "CAP" : `L${lv}`} ${perLevel[lv] || 0}`).join("   "), lx + 28, ly + 46);
    }
    ly += rowH;
  };
  for (const a of plan.alliances) {
    const row = stats.perAlliance[a.id] || { total: 0, levels: {} };
    drawRow(safeColor(a.color), a.tag, a.name, row.total, row.levels);
  }
  const open = {};
  for (const city of CITIES) if (!cityOf(plan, city.id).planned) open[city.level] = (open[city.level] || 0) + 1;
  drawRow("#2b3239", "OPEN", "No alliance yet", stats.unassigned, open);

  ly = Math.max(ly + 10, oy + mapH - 190);
  g.fillStyle = DIM;
  g.font = `500 16px ${MONO}`;
  g.fillText("KEY", lx, ly);
  ly += 14;
  const key = [
    ["Faint fill = proposed, solid = confirmed", (x, y) => { g.globalAlpha = 0.42; g.fillStyle = INK; g.fillRect(x, y, 13, 16); g.globalAlpha = 0.9; g.fillRect(x + 13, y, 13, 16); g.globalAlpha = 1; }],
    ["Yellow outline = high priority", (x, y) => { g.strokeStyle = SIGNAL; g.lineWidth = 3; g.strokeRect(x + 1, y + 1, 24, 14); }],
    ["Red dashes = contested", (x, y) => { g.strokeStyle = ALERT; g.lineWidth = 3; g.setLineDash([5, 3]); g.strokeRect(x + 1, y + 1, 24, 14); g.setLineDash([]); }],
    ["Yellow dot = finalized", (x, y) => { g.fillStyle = SIGNAL; g.beginPath(); g.arc(x + 13, y + 8, 6, 0, Math.PI * 2); g.fill(); }],
    ["Diamond = trade hub (dashed: position approximate)", (x, y) => { g.strokeStyle = SIGNAL; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 13, y - 1); g.lineTo(x + 22, y + 8); g.lineTo(x + 13, y + 17); g.lineTo(x + 4, y + 8); g.closePath(); g.stroke(); }],
    ["Dotted line = advance route from a starting corner", (x, y) => { g.strokeStyle = INK; g.lineWidth = 3; g.setLineDash([2, 8]); g.lineCap = "round"; g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x + 26, y + 8); g.stroke(); g.setLineDash([]); }],
  ];
  g.font = `400 17px ${BODY}`;
  for (const [text, draw] of key) {
    draw(lx, ly);
    g.fillStyle = INK;
    g.fillText(text, lx + 40, ly + 14);
    ly += 27;
  }

  g.fillStyle = DIM;
  g.font = `400 15px ${MONO}`;
  g.fillText("STATE 277 CITY PLANNER  ·  UNOFFICIAL PLANNING AID", pad, H - 28);
  return canvas;
}
