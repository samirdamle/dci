import {
  DEFAULT_ATTRIBUTE,
  readDci,
  toContextNode,
  type ContextOptions,
} from '@samirdamle/dci-core';
import type { DciContextNode, DciNarrationNodeRef } from '@samirdamle/dci-protocol';
import { isPrivateOrInside } from './hit-test';

export interface ExistingSelectionEntry {
  element: Element;
  marker?: string;
}

export interface NodeRefTableOptions {
  contextOptions?: ContextOptions;
  existingSelection?: ExistingSelectionEntry[];
}

export interface NodeRefSnapshot {
  context: DciContextNode[];
  nodes: DciNarrationNodeRef[];
}

export interface NodeRefTable {
  /** Register an element and return its deduplicated `ref`, or `null` if private/ineligible. */
  register(el: Element): string | null;
  /** Return the existing `ref` for `el` without registering it. */
  refFor(el: Element): string | null;
  /** Return the current deduplicated `context` and `nodes` arrays. */
  snapshot(): NodeRefSnapshot;
  reset(): void;
}

function captureRect(el: Element): [number, number, number, number] | undefined {
  if (typeof el.getBoundingClientRect !== 'function') return undefined;
  const r = el.getBoundingClientRect();
  return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
}

/**
 * Deduplicate elements into `DciContextNode[]` and `DciNarrationNodeRef[]`.
 * Reuses existing selection markers (`A`, `B`, …) and assigns `n1`, `n2`, … for new nodes.
 */
export function createNodeRefTable(options: NodeRefTableOptions = {}): NodeRefTable {
  const contextOptions = options.contextOptions ?? {};
  const attribute = contextOptions.attribute ?? DEFAULT_ATTRIBUTE;
  const existingMarkers = new Map<Element, string>();
  for (const entry of options.existingSelection ?? []) {
    if (entry.marker) existingMarkers.set(entry.element, entry.marker);
  }

  let refsByEl = new Map<Element, string>();
  let context: DciContextNode[] = [];
  let nodes: DciNarrationNodeRef[] = [];
  let nextAuto = 1;

  function register(el: Element): string | null {
    const existing = refsByEl.get(el);
    if (existing) return existing;
    if (isPrivateOrInside(el, attribute)) return null;
    if (contextOptions.fallback === false && !readDci(el, { attribute })) return null;
    const node = toContextNode(el, contextOptions);
    if (!node) return null;

    const marker = existingMarkers.get(el);
    const ref = marker ?? `n${nextAuto++}`;
    const fullNode: DciContextNode = marker ? { ...node, marker } : node;
    const contextIndex = context.length;
    context.push(fullNode);
    const rect = captureRect(el);
    nodes.push({ ref, contextIndex, ...(rect ? { rect } : {}) });
    refsByEl.set(el, ref);
    return ref;
  }

  return {
    register,
    refFor: (el) => refsByEl.get(el) ?? null,
    snapshot: () => ({ context: context.slice(), nodes: nodes.slice() }),
    reset() {
      refsByEl = new Map();
      context = [];
      nodes = [];
      nextAuto = 1;
    },
  };
}
