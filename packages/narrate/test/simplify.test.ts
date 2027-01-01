import { describe, expect, it } from 'vitest';
import { computeBbox, normalizePoint, rdpSimplify, simplifyStroke, type Point } from '../src/index';

describe('normalizePoint', () => {
  it('normalizes viewport coordinates to [0, 1] rounded to 3 decimals', () => {
    expect(normalizePoint(320, 180, 1280, 720)).toEqual([0.25, 0.25]);
    expect(normalizePoint(100, 100, 300, 300)).toEqual([0.333, 0.333]);
  });

  it('clamps out-of-bounds coordinates and handles zero dimensions', () => {
    expect(normalizePoint(-50, 1000, 800, 600)).toEqual([0, 1]);
    expect(normalizePoint(10, 20, 0, 0)).toEqual([0, 0]);
  });
});

describe('rdpSimplify', () => {
  it('returns small arrays unchanged', () => {
    expect(rdpSimplify([])).toEqual([]);
    expect(rdpSimplify([[0.1, 0.2]])).toEqual([[0.1, 0.2]]);
    expect(
      rdpSimplify([
        [0, 0],
        [1, 1],
      ]),
    ).toEqual([
      [0, 0],
      [1, 1],
    ]);
  });

  it('collapses collinear intermediate points', () => {
    const line: Point[] = [
      [0, 0],
      [0.25, 0],
      [0.5, 0.001],
      [0.75, 0],
      [1, 0],
    ];
    expect(rdpSimplify(line, 0.005)).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it('preserves sharp corners', () => {
    const corner: Point[] = [
      [0, 0],
      [0.5, 0],
      [0.5, 0.5],
    ];
    expect(rdpSimplify(corner, 0.005)).toEqual(corner);
  });
});

describe('simplifyStroke', () => {
  it('caps output length at maxPoints while preserving start and end', () => {
    const zigzag: Point[] = Array.from({ length: 300 }, (_, i) => [
      i / 299,
      i % 2 === 0 ? 0.1 : 0.9,
    ]);
    const out = simplifyStroke(zigzag, { epsilon: 0.001, maxPoints: 128 });
    expect(out.length).toBeLessThanOrEqual(128);
    expect(out[0]).toEqual([0, 0.1]);
    expect(out[out.length - 1]).toEqual([1, 0.9]);
  });

  it('rounds output coordinates to 3 decimals', () => {
    const out = simplifyStroke([
      [0.12345, 0.67891],
      [0.5, 0.5],
    ]);
    expect(out).toEqual([
      [0.123, 0.679],
      [0.5, 0.5],
    ]);
  });
});

describe('computeBbox', () => {
  it('computes [x, y, w, h] rounded to 3 decimals', () => {
    expect(computeBbox([])).toEqual([0, 0, 0, 0]);
    expect(
      computeBbox([
        [0.1234, 0.5],
        [0.8, 0.25],
        [0.4, 0.75],
      ]),
    ).toEqual([0.123, 0.25, 0.677, 0.5]);
  });
});
