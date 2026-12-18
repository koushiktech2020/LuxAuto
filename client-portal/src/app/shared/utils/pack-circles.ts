export interface PackedCircle {
  x: number;
  y: number;
  r: number;
}

/**
 * Greedy circle packing: the biggest circle sits at the origin, every other one is placed at
 * the closest free spot around it. A negative `gap` lets neighbours overlap slightly.
 * Results are returned in the same order as `radii`.
 */
export function packCircles(radii: readonly number[], gap = 0): PackedCircle[] {
  const result: PackedCircle[] = new Array(radii.length);
  const placed: PackedCircle[] = [];
  const order = radii.map((_, i) => i).sort((a, b) => radii[b] - radii[a]);

  for (const index of order) {
    const r = radii[index];
    const circle = placed.length === 0 ? { x: 0, y: 0, r } : findSpot(r, placed, gap);
    placed.push(circle);
    result[index] = circle;
  }
  return result;
}

function findSpot(r: number, placed: readonly PackedCircle[], gap: number): PackedCircle {
  for (let distance = 0; distance < 2000; distance += 2) {
    for (let degrees = 0; degrees < 360; degrees += 6) {
      const angle = (degrees * Math.PI) / 180;
      const x = distance * Math.cos(angle);
      const y = distance * Math.sin(angle);
      const free = placed.every((c) => Math.hypot(c.x - x, c.y - y) >= c.r + r + gap);
      if (free) {
        return { x, y, r };
      }
    }
  }
  return { x: 0, y: 0, r };
}
