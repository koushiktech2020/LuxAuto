export interface Point {
  x: number;
  y: number;
}

const r = (value: number): number => Math.round(value * 100) / 100;

/** Smooth SVG path through the points (Catmull-Rom converted to cubic Béziers). */
export function smoothLine(points: readonly Point[]): string {
  if (points.length === 0) {
    return '';
  }
  let d = `M${r(points[0].x)},${r(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${r(c1.x)},${r(c1.y)} ${r(c2.x)},${r(c2.y)} ${r(p2.x)},${r(p2.y)}`;
  }
  return d;
}

/** Closed area under the smooth line, down to `baseline`. */
export function smoothArea(points: readonly Point[], baseline: number): string {
  if (points.length === 0) {
    return '';
  }
  const first = points[0];
  const last = points[points.length - 1];
  return `${smoothLine(points)} L${r(last.x)},${r(baseline)} L${r(first.x)},${r(baseline)} Z`;
}
