// Territory shapes: each city gets the part of the map that is closer to it than to
// any other city (a Voronoi cell), clipped to the map rectangle.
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
