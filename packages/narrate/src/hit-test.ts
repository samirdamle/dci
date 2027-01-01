import {
  collectCandidates,
  createDciTree,
  DEFAULT_ATTRIBUTE,
  hitTest,
  readDci,
  type Rect,
} from '@samirdamle/dci-core';
import type { DciInkKind } from '@samirdamle/dci-protocol';
import { arrowEndpoints } from './classify';
import { computeBbox, type Point } from './simplify';

export interface HitTestMarkOptions {
  root?: Element;
  attribute?: string;
  fallback?: boolean;
  windowSelectLevel?: 'leaf' | 'top';
  viewport?: { width: number; height: number };
  scroll?: { x: number; y: number };
}

export interface HitTestMarkResult {
  elements: Element[];
  fromElement?: Element | null;
  toElement?: Element | null;
}

/** True when `el` is a password input, a `private: true` DCI node, or inside one. */
export function isPrivateOrInside(el: Element, attribute = DEFAULT_ATTRIBUTE): boolean {
  if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'password') return true;
  let cur: Element | null = el;
  while (cur) {
    const parsed = readDci(cur, { attribute });
    if (parsed?.private) return true;
    cur = cur.parentElement;
  }
  return false;
}

/** Liang-Barsky check: true when segment `[a, b]` intersects or lies inside `rect`. */
function segmentIntersectsRect(a: Point, b: Point, r: Rect): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const checks: Array<[number, number]> = [
    [-dx, a[0] - r.left],
    [dx, r.right - a[0]],
    [-dy, a[1] - r.top],
    [dy, r.bottom - a[1]],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
  }
  return true;
}

function pointInRect(p: Point, r: Rect): boolean {
  return p[0] >= r.left && p[0] <= r.right && p[1] >= r.top && p[1] <= r.bottom;
}

function findNonPrivateAtPagePoint(
  p: Point,
  candidates: ReturnType<typeof collectCandidates>,
  attribute: string,
): Element | null {
  // Prefer the deepest (latest/smallest) matching candidate.
  let best: Element | null = null;
  let bestArea = Infinity;
  for (const c of candidates) {
    if (!pointInRect(p, c.rect)) continue;
    if (isPrivateOrInside(c.el, attribute)) continue;
    const area = (c.rect.right - c.rect.left) * (c.rect.bottom - c.rect.top);
    if (area < bestArea) {
      bestArea = area;
      best = c.el;
    }
  }
  return best;
}

/** Resolve a viewport client point to the nearest non-private DCI node (or fallback element). */
export function hitTestPoint(
  clientX: number,
  clientY: number,
  options: Pick<HitTestMarkOptions, 'root' | 'attribute' | 'fallback'> = {},
): Element | null {
  const attribute = options.attribute ?? DEFAULT_ATTRIBUTE;
  const root = options.root ?? document.body;
  const raw = document.elementFromPoint(clientX, clientY);
  if (!raw || !root.contains(raw) || isPrivateOrInside(raw, attribute)) return null;
  const tree = createDciTree({ attribute });
  const node = tree.nearestNode(raw);
  const resolved = node ?? ((options.fallback ?? true) && raw !== root ? raw : null);
  if (!resolved || isPrivateOrInside(resolved, attribute)) return null;
  return resolved;
}

/** Hit-test a completed ink mark against non-private DCI nodes in `root`. */
export function hitTestMark(
  mark: { kind: DciInkKind; points: Point[] },
  options: HitTestMarkOptions = {},
): HitTestMarkResult {
  const attribute = options.attribute ?? DEFAULT_ATTRIBUTE;
  const root = options.root ?? document.body;
  const vw = options.viewport?.width ?? (typeof window !== 'undefined' ? window.innerWidth : 1);
  const vh = options.viewport?.height ?? (typeof window !== 'undefined' ? window.innerHeight : 1);
  const sx = options.scroll?.x ?? (typeof window !== 'undefined' ? window.scrollX : 0);
  const sy = options.scroll?.y ?? (typeof window !== 'undefined' ? window.scrollY : 0);
  const level = options.windowSelectLevel ?? 'leaf';

  const toPage = (p: Point): Point => [p[0] * vw + sx, p[1] * vh + sy];
  const pagePoints = mark.points.map(toPage);
  const tree = createDciTree({ attribute });
  const candidates = collectCandidates(tree, root).filter(
    (c) => !isPrivateOrInside(c.el, attribute),
  );

  if (mark.kind === 'arrow') {
    const [startNorm, tipNorm] = arrowEndpoints(mark.points);
    const fromElement = findNonPrivateAtPagePoint(toPage(startNorm), candidates, attribute);
    const toElement = findNonPrivateAtPagePoint(toPage(tipNorm), candidates, attribute);
    return { elements: [], fromElement, toElement };
  }

  if (mark.kind === 'circle' || mark.kind === 'lasso') {
    const [bx, by, bw, bh] = computeBbox(mark.points);
    const box: Rect = {
      left: bx * vw + sx,
      top: by * vh + sy,
      right: (bx + bw) * vw + sx,
      bottom: (by + bh) * vh + sy,
    };
    const contained = hitTest(candidates, box, 'contain', level);
    const elements = contained.length ? contained : hitTest(candidates, box, 'touch', level);
    return { elements };
  }

  // line, underline, or freehand: match candidates intersected by any stroke segment.
  const matched: Element[] = [];
  for (const c of candidates) {
    let hit = false;
    for (let i = 1; i < pagePoints.length; i++) {
      if (segmentIntersectsRect(pagePoints[i - 1]!, pagePoints[i]!, c.rect)) {
        hit = true;
        break;
      }
    }
    if (hit) matched.push(c.el);
  }
  return { elements: matched };
}
