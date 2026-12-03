// Territory shapes: each city gets the part of the map that is closer to it than to
// any other city (a Voronoi cell), clipped to the map rectangle. The Capital is the
// exception: as in the game it is a hexagon, cut out of the territories around it.
// 87 cities, so the simple O(n²) half-plane clipping below is instant.

function clipHalfPlane(poly, mx, my, nx, ny) {
  // Keep the side where (p - m) · n <= 0.
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = (a[0] - mx) * nx + (a[1] - my) * ny;
    const fb = (b[0] - mx) * nx + (b[1] - my) * ny;
    if (fa <= 0) out.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** points: [{x, y}] in map units. Returns one polygon ([[x, y], ...]) per point. */
export function voronoiCells(points, width, height) {
  return points.map((p, i) => {
    let poly = [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ];
    for (let j = 0; j < points.length && poly.length > 2; j++) {
      if (j === i) continue;
      const q = points[j];
      const nx = q.x - p.x;
      const ny = q.y - p.y;
      if (nx === 0 && ny === 0) continue;
      poly = clipHalfPlane(poly, (p.x + q.x) / 2, (p.y + q.y) / 2, nx, ny);
    }
    return poly;
  });
}

export function polygonPath(poly) {
  if (!poly.length) return "";
  return `M${poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}Z`;
}

/** A territory is a list of rings: usually one polygon, none if it is covered entirely. */
export function ringsPath(rings) {
  return (rings || []).map(polygonPath).join("");
}

/** Distance from the Capital to a corner of its hexagon, in map units. */
export const CAPITAL_RADIUS = 40;

/** A regular hexagon with corners to the left and right, as the game draws the Capital. */
export function hexagon(cx, cy, r) {
  const out = [];
  for (let i = 0; i < 6; i++) out.push([cx + Math.cos((Math.PI / 3) * i) * r, cy + Math.sin((Math.PI / 3) * i) * r]);
  return out;
}

function area(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum / 2;
}

/** The part of convex polygon `poly` inside convex polygon `clip`. Keeps `poly`'s direction. */
function intersectConvex(poly, clip) {
  const cx = clip.reduce((s, p) => s + p[0], 0) / clip.length;
  const cy = clip.reduce((s, p) => s + p[1], 0) / clip.length;
  let out = poly;
  for (let i = 0; i < clip.length && out.length > 2; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    let nx = b[1] - a[1];
    let ny = a[0] - b[0];
    if ((cx - a[0]) * nx + (cy - a[1]) * ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    out = clipHalfPlane(out, a[0], a[1], nx, ny);
  }
  return out;
}

const EPS = 1e-6;

/**
 * Where point p sits on the outline of poly: a whole number j at corner j, i plus a fraction
 * part-way along the edge from corner i, or -1 if it is not on the outline.
 */
function along(poly, p) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    if (len2 < EPS) continue;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
    if (t < -EPS || t > 1 + EPS) continue;
    const off = (p[0] - a[0]) * dy - (p[1] - a[1]) * dx;
    if ((off * off) / len2 > 1e-4) continue;
    if (t < EPS) return i;
    return t > 1 - EPS ? (i + 1) % poly.length : i + t;
  }
  return -1;
}

/**
 * Convex polygon `poly` with convex polygon `hole` taken out of it, as a list of rings.
 * Usually one ring (a bite out of a corner or a side), more if the hole cuts the polygon
 * into pieces, the polygon plus a reversed inner ring if the hole lies inside it, none if
 * the polygon is covered.
 */
export function subtractConvex(poly, hole) {
  if (poly.length < 3) return [];
  const cut = intersectConvex(poly, hole);
  if (cut.length < 3 || Math.abs(area(cut)) < 1e-3) return [poly];
  if (Math.abs(area(poly)) - Math.abs(area(cut)) < 1e-3) return [];
  const size = poly.length;
  const n = cut.length;
  const where = cut.map((p) => along(poly, p));
  // An edge of the cut runs along the polygon's outline when both ends sit on one edge of it.
  const edgesAt = (w) => (Number.isInteger(w) ? [w, (w - 1 + size) % size] : [Math.floor(w)]);
  const onOutline = cut.map((_, k) => {
    const u = where[k];
    const v = where[(k + 1) % n];
    return u >= 0 && v >= 0 && edgesAt(u).some((e) => edgesAt(v).includes(e));
  });
  const inside = [poly, [...cut].reverse()]; // the hole touches the outline at most at single points
  if (!onOutline.some(Boolean)) return inside;
  const rings = [];
  for (let k = 0; k < n; k++) {
    // A run of inner edges starts where the outline comes out of the hole (cut[k]) and ends
    // where it goes back in. The piece is that stretch of outline, closed by the run reversed.
    if (onOutline[k] || !onOutline[(k - 1 + n) % n]) continue;
    const inner = [];
    let end = k + 1;
    while (!onOutline[end % n]) inner.push(cut[end++ % n]);
    const from = where[k];
    const to = where[end % n];
    if (from < 0 || to < 0) return inside;
    const reach = (((to - from) % size) + size) % size || size;
    const ring = [cut[k]];
    for (let s = 0, j = Math.floor(from) + 1; s < size; s++, j++) {
      const step = (((j - from) % size) + size) % size;
      if (step < EPS) continue;
      if (step > reach - EPS) break;
      ring.push(poly[j % size]);
    }
    ring.push(cut[end % n], ...inner.reverse());
    if (ring.length > 2 && Math.abs(area(ring)) > 1e-3) rings.push(ring);
  }
  return rings;
}

/**
 * One territory (a list of rings) per point. The point at `capital` gets a hexagon and the
 * others share the rest of the map, each taking what is nearest to it.
 */
export function territories(points, capital, width, height, radius = CAPITAL_RADIUS) {
  if (capital < 0 || !points[capital]) return voronoiCells(points, width, height).map((poly) => [poly]);
  const frame = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  const hex = intersectConvex(hexagon(points[capital].x, points[capital].y, radius), frame);
  const others = points.filter((_, i) => i !== capital);
  const cells = voronoiCells(others, width, height);
  let next = 0;
  return points.map((_, i) => (i === capital ? [hex] : subtractConvex(cells[next++], hex)));
}
