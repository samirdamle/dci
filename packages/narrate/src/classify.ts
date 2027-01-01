import type { DciInkKind } from '@samirdamle/dci-protocol';
import { computeBbox, type Point } from './simplify';

function dist(a: Point, b: Point): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function pathLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += dist(points[i - 1]!, points[i]!);
  return len;
}

/**
 * Find the arrow tip index if the tail of the stroke bends sharply back
 * (forming a directional hook/chevron). Returns `-1` when no hook is found.
 */
function findArrowTipIndex(points: Point[]): number {
  if (points.length < 3) return -1;
  const start = points[0]!;
  const end = points[points.length - 1]!;
  const scanFrom = Math.max(1, Math.floor(points.length * 0.45));
  let best = -1;
  let bestDist = 0;
  for (let i = scanFrom; i < points.length - 1; i++) {
    const tip = points[i]!;
    const shaftDx = tip[0] - start[0];
    const shaftDy = tip[1] - start[1];
    const hookDx = end[0] - tip[0];
    const hookDy = end[1] - tip[1];
    const shaftLen = Math.hypot(shaftDx, shaftDy);
    const hookLen = Math.hypot(hookDx, hookDy);
    if (shaftLen < 0.04 || hookLen < shaftLen * 0.06 || hookLen > shaftLen * 0.65) continue;
    const cos = (shaftDx * hookDx + shaftDy * hookDy) / (shaftLen * hookLen);
    // Turning back by more than ~105 degrees (cos < -0.26).
    if (cos < -0.26 && shaftLen > bestDist) {
      bestDist = shaftLen;
      best = i;
    }
  }
  return best;
}

function isCircleShape(points: Point[], w: number, h: number): boolean {
  if (h <= 0 || w <= 0) return false;
  const aspect = w / h;
  if (aspect < 0.45 || aspect > 2.2) return false;
  let cx = 0;
  let cy = 0;
  for (const [x, y] of points) {
    cx += x;
    cy += y;
  }
  cx /= points.length;
  cy /= points.length;
  // Normalize by half-width/half-height so ellipses also register as circles.
  const rx = w / 2;
  const ry = h / 2;
  const radii = points.map(([x, y]) => Math.hypot((x - cx) / rx, (y - cy) / ry));
  const mean = radii.reduce((a, b) => a + b, 0) / radii.length;
  if (mean === 0) return false;
  const variance = radii.reduce((a, r) => a + (r - mean) ** 2, 0) / radii.length;
  return Math.sqrt(variance) / mean < 0.28;
}

/** Deterministically classify a normalized freehand stroke into an ink mark kind. */
export function classifyStroke(points: Point[]): DciInkKind {
  if (points.length < 2) return 'freehand';
  const totalLen = pathLength(points);
  if (totalLen < 0.02) return 'freehand';

  const start = points[0]!;
  const end = points[points.length - 1]!;
  const endDist = dist(start, end);
  const [, , w, h] = computeBbox(points);
  const diag = Math.hypot(w, h);

  if (
    points.length >= 6 &&
    w * h > 0.0005 &&
    (endDist <= totalLen * 0.2 || endDist <= diag * 0.45)
  ) {
    return isCircleShape(points, w, h) ? 'circle' : 'lasso';
  }

  if (findArrowTipIndex(points) >= 0) return 'arrow';

  const straightness = endDist / totalLen;
  if (straightness >= 0.85) {
    const dy = Math.abs(end[1] - start[1]);
    const dx = Math.abs(end[0] - start[0]);
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (dx > 0 && w >= h * 3 && angleDeg <= 15) return 'underline';
    if (straightness >= 0.88) return 'line';
  }

  return 'freehand';
}

/** Return the `[start, tip]` endpoints for an arrow stroke (or `[first, last]` otherwise). */
export function arrowEndpoints(points: Point[]): [Point, Point] {
  if (points.length === 0)
    return [
      [0, 0],
      [0, 0],
    ];
  const first = points[0]!;
  const tipIndex = findArrowTipIndex(points);
  if (tipIndex >= 0) return [first, points[tipIndex]!];
  return [first, points[points.length - 1]!];
}
