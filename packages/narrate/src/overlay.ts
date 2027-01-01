import { DCI_UI_ATTRIBUTE, isEditable } from '@samirdamle/dci-core';
import type { NarrationController, NarrationState } from './controller';
import { normalizePoint, type Point } from './simplify';

export interface NarrationOverlayOptions {
  /** Hotkey to toggle narration. Default `Alt+Shift+V`. */
  toggleKey?: string;
  /** Key to toggle Point/Draw mode while recording. Default `'d'`. */
  drawKey?: string;
  /** Modifier key for transient drawing in Point mode. Default `false` (disabled). */
  drawModifier?: 'shift' | 'ctrl' | 'meta' | false;
}

export interface NarrationOverlay {
  readonly host: HTMLElement;
  destroy(): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

const OVERLAY_CSS = `
:host { all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483640; font-family: system-ui, sans-serif; }
svg.ink { position: fixed; inset: 0; width: 100vw; height: 100vh; touch-action: none; }
svg.ink.draw { pointer-events: auto; cursor: crosshair; }
svg.ink.point { pointer-events: none; }
.bar { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; max-width: 92vw; padding: 8px 10px; background: #0f172a; color: #f8fafc; border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,.28); pointer-events: auto; font-size: 13px; }
.bar button { background: #1e293b; color: #f8fafc; border: 1px solid #334155; border-radius: 6px; padding: 4px 10px; cursor: pointer; font: inherit; }
.bar button.active { background: #ef4444; border-color: #ef4444; }
.bar textarea { min-width: 240px; min-height: 44px; border-radius: 6px; border: 1px solid #334155; background: #020617; color: #f8fafc; padding: 6px; font: inherit; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
.chips { display: flex; gap: 4px; flex-wrap: wrap; }
.chip { background: #334155; border-radius: 4px; padding: 2px 6px; display: inline-flex; gap: 4px; align-items: center; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #ef4444; animation: pulse 1.2s infinite; }
@keyframes pulse { 50% { opacity: .35; } }
@media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  cls?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Mount the Shadow DOM ink canvas and floating narration bar (no `innerHTML`).
 * Wires keyboard shortcuts (`Alt+Shift+V`, `D`, `Ctrl/Cmd+Z`, `Esc`) and `aria-live`.
 */
export function mountNarrationOverlay(
  controller: NarrationController,
  options: NarrationOverlayOptions = {},
): NarrationOverlay {
  const drawKey = (options.drawKey ?? 'd').toLowerCase();
  const host = document.createElement('dci-narration');
  host.setAttribute(DCI_UI_ATTRIBUTE, '');
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = OVERLAY_CSS;
  shadow.appendChild(style);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ink point');
  shadow.appendChild(svg);

  const bar = el('div', undefined, 'bar');
  const live = el('span', '', 'sr-only');
  live.setAttribute('aria-live', 'polite');
  shadow.appendChild(live);
  shadow.appendChild(bar);
  document.body.appendChild(host);

  let activePoints: Point[] = [];
  let strokeStartMs = 0;
  let preview: SVGPolylineElement | null = null;
  let sessionStart = 0;

  function toSvgPoints(points: Point[]): string {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    return points.map(([x, y]) => `${Math.round(x * w)},${Math.round(y * h)}`).join(' ');
  }

  function renderMarks(state: NarrationState) {
    svg.setAttribute(
      'class',
      state.status === 'recording' && state.inputMode === 'draw' ? 'ink draw' : 'ink point',
    );
    svg.replaceChildren();
    for (const m of state.marks) {
      const poly = document.createElementNS(SVG_NS, 'polyline');
      poly.setAttribute('points', toSvgPoints(m.points));
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', '#ef4444');
      poly.setAttribute('stroke-width', '3');
      poly.setAttribute('stroke-linecap', 'round');
      poly.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(poly);
    }
    if (preview) svg.appendChild(preview);
  }

  function renderBar(state: NarrationState) {
    live.textContent = state.announcement;
    bar.replaceChildren();

    if (state.status === 'idle') {
      const btn = el('button', 'Narrate');
      btn.addEventListener('click', () => void controller.start());
      bar.appendChild(btn);
      return;
    }

    if (
      state.status === 'loading-model' ||
      state.status === 'transcribing' ||
      state.status === 'sending'
    ) {
      bar.appendChild(el('span', state.announcement || state.status));
      const cancel = el('button', 'Cancel');
      cancel.addEventListener('click', () => controller.cancel());
      bar.appendChild(cancel);
      return;
    }

    if (state.status === 'error') {
      bar.appendChild(el('span', state.error ?? 'Narration error'));
      const close = el('button', 'Dismiss');
      close.addEventListener('click', () => controller.cancel());
      bar.appendChild(close);
      return;
    }

    if (state.status === 'recording') {
      bar.appendChild(el('span', undefined, 'dot'));
      const stopBtn = el('button', 'Stop');
      stopBtn.addEventListener('click', () => void controller.stop());
      const modeBtn = el(
        'button',
        state.inputMode === 'draw' ? 'Draw (D)' : 'Point (D)',
        state.inputMode === 'draw' ? 'active' : undefined,
      );
      modeBtn.addEventListener('click', () => controller.toggleInputMode());
      const undoBtn = el('button', 'Undo');
      undoBtn.addEventListener('click', () => controller.undoMark());
      const clearBtn = el('button', 'Clear');
      clearBtn.addEventListener('click', () => controller.clearMarks());
      const cancelBtn = el('button', 'Cancel');
      cancelBtn.addEventListener('click', () => controller.cancel());
      bar.append(stopBtn, modeBtn, undoBtn, clearBtn, cancelBtn);
      return;
    }

    // Review state
    const textarea = el('textarea');
    textarea.value = state.draft;
    textarea.setAttribute('aria-label', 'Narration transcript');
    textarea.addEventListener('input', () => controller.setDraft(textarea.value));
    bar.appendChild(textarea);

    if (state.nodes.length) {
      const chips = el('div', undefined, 'chips');
      for (const n of state.nodes) {
        const chip = el('span', n.ref, 'chip');
        const rm = el('button', '×');
        rm.setAttribute('aria-label', `Remove ${n.ref}`);
        rm.addEventListener('click', () => controller.removeRef(n.ref));
        chip.appendChild(rm);
        chips.appendChild(chip);
      }
      bar.appendChild(chips);
    }

    const sendBtn = el('button', 'Send');
    sendBtn.addEventListener('click', () => void controller.send());
    const contBtn = el('button', 'Continue');
    contBtn.addEventListener('click', () => void controller.continueRecording());
    const cancelBtn = el('button', 'Cancel');
    cancelBtn.addEventListener('click', () => controller.cancel());
    bar.append(sendBtn, contBtn, cancelBtn);
  }

  const onPointerMoveWindow = (e: PointerEvent) => {
    controller.movePointer(e.clientX, e.clientY);
  };

  const shouldDraw = (e: PointerEvent): boolean => {
    const state = controller.getState();
    if (state.status !== 'recording') return false;
    if (state.inputMode === 'draw' || e.pointerType === 'pen') return true;
    const mod = options.drawModifier;
    if (mod === 'shift') return e.shiftKey;
    if (mod === 'ctrl') return e.ctrlKey;
    if (mod === 'meta') return e.metaKey;
    return false;
  };

  const onDown = (e: PointerEvent) => {
    if (!shouldDraw(e)) return;
    e.preventDefault();
    strokeStartMs = Math.max(0, Math.round(performance.now() - sessionStart));
    activePoints = [normalizePoint(e.clientX, e.clientY, window.innerWidth, window.innerHeight)];
    preview = document.createElementNS(SVG_NS, 'polyline');
    preview.setAttribute('fill', 'none');
    preview.setAttribute('stroke', '#ef4444');
    preview.setAttribute('stroke-width', '3');
    preview.setAttribute('stroke-linecap', 'round');
    preview.setAttribute('points', toSvgPoints(activePoints));
    svg.appendChild(preview);
  };

  const onMove = (e: PointerEvent) => {
    if (!preview) return;
    activePoints.push(normalizePoint(e.clientX, e.clientY, window.innerWidth, window.innerHeight));
    preview.setAttribute('points', toSvgPoints(activePoints));
  };

  const onUp = () => {
    if (!preview) return;
    const endMs = Math.max(strokeStartMs, Math.round(performance.now() - sessionStart));
    const pts = activePoints;
    preview.remove();
    preview = null;
    activePoints = [];
    controller.addStroke(pts, strokeStartMs, endMs);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const state = controller.getState();
    if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      void controller.toggle();
      return;
    }
    if (e.key === 'Escape' && state.status !== 'idle') {
      controller.cancel();
      return;
    }
    if (state.status !== 'recording') return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && state.marks.length) {
      e.preventDefault();
      controller.undoMark();
      return;
    }
    if (
      e.key.toLowerCase() === drawKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !(e.target instanceof Element && isEditable(e.target))
    ) {
      e.preventDefault();
      controller.toggleInputMode();
    }
  };

  const unsubscribe = controller.subscribe((state) => {
    if (state.status === 'recording' && sessionStart === 0) sessionStart = performance.now();
    if (state.status === 'idle') sessionStart = 0;
    renderMarks(state);
    renderBar(state);
  });

  renderMarks(controller.getState());
  renderBar(controller.getState());

  window.addEventListener('pointermove', onPointerMoveWindow, { passive: true });
  svg.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKeyDown);

  return {
    host,
    destroy() {
      unsubscribe();
      window.removeEventListener('pointermove', onPointerMoveWindow);
      svg.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKeyDown);
      host.remove();
    },
  };
}
