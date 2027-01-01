/** A 2D coordinate tuple `[x, y]`. */
export type Point = [number, number];

export interface SimplifyOptions {
  /** Ramer-Douglas-Peucker tolerance in normalized `[0, 1]` space. Default `0.004`. */
  epsilon?: number;
  /** Maximum number of points kept in the output stroke. Default `128`. */
  maxPoints?: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Normalize viewport CSS pixels into `[0, 1]` rounded to 3 decimals. */
export function normalizePoint(x: number, y: number, width: number, height: number): Point {
  if (width <= 0 || height <= 0) return [0, 0];
  return [round3(clamp01(x / width)), round3(clamp01(y / height))];
}

function perpendicularDistance(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = clamp01(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq);
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Ramer-Douglas-Peucker polyline simplification. */
export function rdpSimplify(points: Point[], epsilon = 0.004): Point[] {
  if (points.length <= 2) return points.slice();
  const first = points[0]!;
  const last = points[points.length - 1]!;
  let maxDist = -1;
  let split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i]!, first, last);
    if (d > maxDist) {
      maxDist = d;
      split = i;
    }
  }
  if (maxDist <= epsilon) return [first, last];
  const left = rdpSimplify(points.slice(0, split + 1), epsilon);
  const right = rdpSimplify(points.slice(split), epsilon);
  return [...left.slice(0, -1), ...right];
}

function capPoints(points: Point[], maxPoints: number): Point[] {
  if (points.length <= maxPoints) return points;
  if (maxPoints <= 2) return [points[0]!, points[points.length - 1]!];
  const out: Point[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i++) {
    out.push(points[Math.round(i * step)]!);
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** Simplify a normalized stroke with RDP, cap its length, and round coordinates to 3 decimals. */
export function simplifyStroke(points: Point[], options: SimplifyOptions = {}): Point[] {
  const { epsilon = 0.004, maxPoints = 128 } = options;
  const simplified = capPoints(rdpSimplify(points, epsilon), maxPoints);
  return simplified.map(([x, y]) => [round3(x), round3(y)]);
}

/** Axis-aligned bounding box `[x, y, width, height]` rounded to 3 decimals. */
export function computeBbox(points: Point[]): [number, number, number, number] {
  if (points.length === 0) return [0, 0, 0, 0];
  let minX = points[0]![0];
  let maxX = minX;
  let minY = points[0]![1];
  let maxY = minY;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return [round3(minX), round3(minY), round3(maxX - minX), round3(maxY - minY)];
}
