import { beforeEach, describe, expect, it } from 'vitest';
import { hitTestMark, hitTestPoint, isPrivateOrInside } from '../src/index';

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

describe('hitTestMark and privacy rules', () => {
  let root: HTMLDivElement;
  let dealA: HTMLDivElement;
  let dealB: HTMLDivElement;
  let privateCard: HTMLDivElement;
  let privateChild: HTMLSpanElement;
  let pwd: HTMLInputElement;

  beforeEach(() => {
    document.body.innerHTML = '';
    root = document.createElement('div');
    dealA = document.createElement('div');
    dealA.setAttribute('data-dci', JSON.stringify({ id: 'deal_a', type: 'deal', label: 'Acme' }));
    setRect(dealA, 100, 100, 200, 100);

    dealB = document.createElement('div');
    dealB.setAttribute('data-dci', JSON.stringify({ id: 'deal_b', type: 'deal', label: 'Beta' }));
    setRect(dealB, 500, 100, 200, 100);

    privateCard = document.createElement('div');
    privateCard.setAttribute('data-dci', JSON.stringify({ id: 'secret', private: true }));
    setRect(privateCard, 100, 300, 200, 100);

    privateChild = document.createElement('span');
    privateChild.textContent = 'SSN';
    setRect(privateChild, 120, 320, 60, 20);
    privateCard.appendChild(privateChild);

    pwd = document.createElement('input');
    pwd.type = 'password';
    setRect(pwd, 500, 300, 200, 40);

    root.append(dealA, dealB, privateCard, pwd);
    document.body.appendChild(root);
  });

  it('excludes private nodes, their descendants, and password inputs', () => {
    expect(isPrivateOrInside(privateCard)).toBe(true);
    expect(isPrivateOrInside(privateChild)).toBe(true);
    expect(isPrivateOrInside(pwd)).toBe(true);
    expect(isPrivateOrInside(dealA)).toBe(false);
  });

  it('hits enclosed non-private nodes for circle/lasso marks', () => {
    const res = hitTestMark(
      {
        kind: 'circle',
        points: [
          [0.08, 0.08],
          [0.32, 0.08],
          [0.32, 0.5],
          [0.08, 0.5],
        ],
      },
      { root, viewport: { width: 1000, height: 1000 } },
    );
    expect(res.elements).toEqual([dealA]);
  });

  it('falls back to touch intersection when circle does not fully contain a node', () => {
    const res = hitTestMark(
      {
        kind: 'lasso',
        points: [
          [0.15, 0.12],
          [0.25, 0.12],
          [0.25, 0.18],
        ],
      },
      { root, viewport: { width: 1000, height: 1000 } },
    );
    expect(res.elements).toEqual([dealA]);
  });

  it('resolves arrow from/to endpoints to non-private nodes', () => {
    const res = hitTestMark(
      {
        kind: 'arrow',
        points: [
          [0.15, 0.15],
          [0.6, 0.15],
          [0.57, 0.12],
        ],
      },
      { root, viewport: { width: 1000, height: 1000 } },
    );
    expect(res.fromElement).toBe(dealA);
    expect(res.toElement).toBe(dealB);
  });

  it('hits crossed nodes for underline/line marks', () => {
    const res = hitTestMark(
      {
        kind: 'underline',
        points: [
          [0.05, 0.15],
          [0.75, 0.15],
        ],
      },
      { root, viewport: { width: 1000, height: 1000 } },
    );
    expect(res.elements).toEqual([dealA, dealB]);
  });

  it('returns null from hitTestPoint for private elements or empty space', () => {
    document.elementFromPoint = (x, y) => {
      if (x === 150 && y === 350) return privateChild;
      if (x === 150 && y === 150) return dealA;
      if (x === 550 && y === 320) return pwd;
      return null;
    };
    expect(hitTestPoint(150, 350, { root })).toBeNull();
    expect(hitTestPoint(550, 320, { root })).toBeNull();
    expect(hitTestPoint(10, 10, { root })).toBeNull();
    expect(hitTestPoint(150, 150, { root })).toBe(dealA);
  });
});
