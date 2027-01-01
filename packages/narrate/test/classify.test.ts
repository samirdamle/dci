import { describe, expect, it } from 'vitest';
import { arrowEndpoints, classifyStroke, type Point } from '../src/index';

function makeCircle(cx: number, cy: number, rx: number, ry: number, steps = 24): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

describe('classifyStroke', () => {
  it('classifies a closed round loop as circle', () => {
    expect(classifyStroke(makeCircle(0.5, 0.5, 0.15, 0.15))).toBe('circle');
  });

  it('classifies a closed irregular elongated loop as lasso', () => {
    const lasso: Point[] = [
      [0.1, 0.2],
      [0.5, 0.18],
      [0.85, 0.22],
      [0.88, 0.35],
      [0.6, 0.42],
      [0.3, 0.32],
      [0.12, 0.25],
      [0.11, 0.21],
    ];
    expect(classifyStroke(lasso)).toBe('lasso');
  });

  it('classifies a shaft with a sharp reverse hook as arrow and returns true tip', () => {
    const arrow: Point[] = [
      [0.1, 0.5],
      [0.3, 0.5],
      [0.5, 0.5],
      [0.7, 0.5],
      [0.62, 0.44],
    ];
    expect(classifyStroke(arrow)).toBe('arrow');
    expect(arrowEndpoints(arrow)).toEqual([
      [0.1, 0.5],
      [0.7, 0.5],
    ]);
  });

  it('classifies a horizontal straight stroke as underline', () => {
    const underline: Point[] = [
      [0.2, 0.4],
      [0.4, 0.405],
      [0.6, 0.4],
      [0.8, 0.402],
    ];
    expect(classifyStroke(underline)).toBe('underline');
  });

  it('classifies a diagonal or vertical straight stroke as line', () => {
    const diag: Point[] = [
      [0.1, 0.1],
      [0.3, 0.3],
      [0.5, 0.5],
    ];
    expect(classifyStroke(diag)).toBe('line');
    const vertical: Point[] = [
      [0.5, 0.1],
      [0.5, 0.5],
      [0.5, 0.8],
    ];
    expect(classifyStroke(vertical)).toBe('line');
  });

  it('classifies a wavy open stroke or tiny input as freehand', () => {
    const wave: Point[] = [
      [0.1, 0.2],
      [0.2, 0.6],
      [0.3, 0.2],
      [0.4, 0.6],
      [0.5, 0.2],
      [0.6, 0.6],
    ];
    expect(classifyStroke(wave)).toBe('freehand');
    expect(classifyStroke([[0.1, 0.1]])).toBe('freehand');
    expect(
      classifyStroke([
        [0.5, 0.5],
        [0.5, 0.5],
      ]),
    ).toBe('freehand');
  });

  it('falls back to first and last points in arrowEndpoints for plain strokes', () => {
    const pts: Point[] = [
      [0.1, 0.2],
      [0.9, 0.8],
    ];
    expect(arrowEndpoints(pts)).toEqual([
      [0.1, 0.2],
      [0.9, 0.8],
    ]);
  });
});
