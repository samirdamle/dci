import { describe, expect, it } from 'vitest';
import { createNodeRefTable } from '../src/index';

describe('createNodeRefTable', () => {
  it('reuses existing selection markers and assigns n1, n2 for new nodes', () => {
    const a = document.createElement('div');
    a.setAttribute('data-dci', JSON.stringify({ id: 'deal_a', type: 'deal', label: 'Acme' }));
    const b = document.createElement('div');
    b.setAttribute('data-dci', JSON.stringify({ id: 'deal_b', type: 'deal', label: 'Beta' }));
    const secret = document.createElement('div');
    secret.setAttribute('data-dci', JSON.stringify({ id: 's', private: true }));
    a.getBoundingClientRect = () =>
      ({
        left: 10,
        top: 20,
        width: 100,
        height: 40,
        right: 110,
        bottom: 60,
        x: 10,
        y: 20,
      }) as DOMRect;
    b.getBoundingClientRect = () =>
      ({
        left: 20,
        top: 80,
        width: 100,
        height: 40,
        right: 120,
        bottom: 120,
        x: 20,
        y: 80,
      }) as DOMRect;

    const table = createNodeRefTable({
      existingSelection: [{ element: a, marker: 'A' }],
    });

    expect(table.register(a)).toBe('A');
    expect(table.register(a)).toBe('A');
    expect(table.register(b)).toBe('n1');
    expect(table.register(secret)).toBeNull();

    const snap = table.snapshot();
    expect(snap.context).toHaveLength(2);
    expect(snap.context[0]).toMatchObject({ id: 'deal_a', marker: 'A', source: 'annotated' });
    expect(snap.context[1]).toMatchObject({ id: 'deal_b', source: 'annotated' });
    expect(snap.nodes).toEqual([
      { ref: 'A', contextIndex: 0, rect: [10, 20, 100, 40] },
      { ref: 'n1', contextIndex: 1, rect: [20, 80, 100, 40] },
    ]);
  });

  it('skips non-annotated elements when fallback is false', () => {
    const plain = document.createElement('p');
    plain.textContent = 'hello';
    const table = createNodeRefTable({ contextOptions: { fallback: false } });
    expect(table.register(plain)).toBeNull();
  });

  it('skips password inputs even when fallback is true', () => {
    const pwd = document.createElement('input');
    pwd.type = 'password';
    const table = createNodeRefTable({ contextOptions: { fallback: true } });
    expect(table.register(pwd)).toBeNull();
  });
});
