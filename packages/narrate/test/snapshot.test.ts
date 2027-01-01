import { describe, expect, it, vi } from 'vitest';
import { buildWireframeSvg, captureKeyframeSnapshot, collectRedactRects } from '../src/index';

function setRect(el: Element, left: number, top: number, width: number, height: number) {
  el.getBoundingClientRect = () => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  });
}

describe('snapshot capture and privacy redaction', () => {
  it('collects bounding rects for private nodes, password inputs, and custom selectors', () => {
    const root = document.createElement('div');
    const priv = document.createElement('div');
    priv.setAttribute('data-dci', JSON.stringify({ id: 'p', private: true }));
    setRect(priv, 10, 20, 100, 40);

    const pwd = document.createElement('input');
    pwd.type = 'password';
    setRect(pwd, 50, 80, 120, 30);

    const custom = document.createElement('div');
    custom.className = 'secret-ssn';
    setRect(custom, 200, 100, 80, 20);

    const normal = document.createElement('div');
    normal.setAttribute('data-dci', JSON.stringify({ id: 'ok', label: 'Safe' }));
    setRect(normal, 300, 100, 80, 40);

    root.append(priv, pwd, custom, normal);
    document.body.innerHTML = '';
    document.body.appendChild(root);

    const rects = collectRedactRects(root, { redactSelectors: ['.secret-ssn'] });
    expect(rects).toHaveLength(3);
    expect(rects[0]).toEqual({ left: 10, top: 20, right: 110, bottom: 60 });
    expect(rects[1]).toEqual({ left: 50, top: 80, right: 170, bottom: 110 });
    expect(rects[2]).toEqual({ left: 200, top: 100, right: 280, bottom: 120 });
  });

  it('builds an escaped schematic wireframe SVG masking redacted regions and drawing ink marks', () => {
    const snap = buildWireframeSvg({
      id: 'snap1',
      timeMs: 500,
      width: 1000,
      height: 500,
      nodes: [
        {
          ref: 'A',
          label: 'Acme <Q4>',
          rect: [100, 50, 200, 80],
        },
      ],
      marks: [
        {
          id: 'm1',
          kind: 'arrow',
          startMs: 100,
          endMs: 400,
          points: [
            [0.2, 0.2],
            [0.7, 0.2],
          ],
          bbox: [0.2, 0.2, 0.5, 0],
        },
      ],
      redactRects: [{ left: 10, top: 10, right: 60, bottom: 40 }],
    });

    expect(snap.source).toBe('wireframe');
    expect(snap.mimeType).toBe('image/svg+xml');
    expect(snap.redactedCount).toBe(1);
    const svg = atob(snap.data);
    expect(svg).toContain('Acme &lt;Q4&gt;');
    expect(svg).toContain('fill="#111"');
    expect(svg).toContain('<polyline');
    expect(svg).not.toContain('<Q4>');
  });

  it('skips capture when no marks exist in auto mode, and falls back to wireframe if captureDom throws', async () => {
    const root = document.createElement('div');
    const none = await captureKeyframeSnapshot({
      root,
      mode: 'auto',
      timeMs: 100,
      viewport: { width: 800, height: 600 },
      nodes: [],
      marks: [],
    });
    expect(none).toBeNull();

    const mark = {
      id: 'm1',
      kind: 'line' as const,
      startMs: 0,
      endMs: 100,
      points: [[0.1, 0.1] as [number, number], [0.5, 0.5] as [number, number]],
      bbox: [0.1, 0.1, 0.4, 0.4] as [number, number, number, number],
    };

    const failingDom = vi.fn(async () => {
      throw new Error('tainted canvas');
    });
    const fallback = await captureKeyframeSnapshot({
      root,
      mode: 'auto',
      timeMs: 100,
      viewport: { width: 800, height: 600 },
      nodes: [],
      marks: [mark],
      captureDom: failingDom,
    });
    expect(failingDom).toHaveBeenCalledOnce();
    expect(fallback?.source).toBe('wireframe');

    const okDom = await captureKeyframeSnapshot({
      root,
      mode: 'always',
      timeMs: 200,
      viewport: { width: 800, height: 600 },
      nodes: [],
      marks: [],
      captureDom: async () => ({ mimeType: 'image/png', data: 'iVBORw0KGgo=' }),
    });
    expect(okDom?.source).toBe('dom');
    expect(okDom?.data).toBe('iVBORw0KGgo=');
  });
});
