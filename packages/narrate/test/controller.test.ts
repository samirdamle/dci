import { describe, expect, it, vi } from 'vitest';
import {
  createFakeSttAdapter,
  createNarrationController,
  type NarrationSendPayload,
} from '../src/index';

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

describe('createNarrationController', () => {
  it('runs idle -> loading-model -> recording -> transcribing -> review -> send -> idle', async () => {
    document.body.innerHTML = '';
    const dealA = document.createElement('div');
    dealA.setAttribute('data-dci', JSON.stringify({ id: 'deal_a', type: 'deal', label: 'Acme' }));
    setRect(dealA, 100, 100, 200, 100);
    document.body.appendChild(dealA);

    const stt = createFakeSttAdapter({
      chunks: [
        {
          text: 'Explain this deal',
          isFinal: true,
          words: [
            { text: 'Explain', startMs: 100, endMs: 300 },
            { text: 'this', startMs: 320, endMs: 550 },
            { text: 'deal', startMs: 560, endMs: 850 },
          ],
        },
      ],
    });
    const onSend = vi.fn<(payload: NarrationSendPayload) => Promise<void>>(async () => {});
    const stopMic = vi.fn();
    let clock = 0;

    const controller = createNarrationController({
      stt,
      root: document.body,
      viewport: () => ({ width: 1000, height: 1000 }),
      now: () => clock,
      startMic: async () => ({ sampleRate: 16_000, stop: stopMic }),
      onSend,
    });

    const states: string[] = [];
    controller.subscribe((s) => states.push(s.status));

    expect(controller.getState().status).toBe('idle');
    await controller.start();
    expect(controller.getState().status).toBe('recording');
    expect(controller.getState().inputMode).toBe('point');

    // Toggle Draw mode and add a circle around dealA
    controller.toggleInputMode();
    expect(controller.getState().inputMode).toBe('draw');

    const circle: Array<[number, number]> = Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return [0.2 + Math.cos(a) * 0.15, 0.15 + Math.sin(a) * 0.12];
    });
    controller.addStroke(circle, 200, 600);
    expect(controller.getState().marks).toHaveLength(1);
    expect(controller.getState().marks[0]!.kind).toBe('circle');

    // Undo and re-add
    controller.undoMark();
    expect(controller.getState().marks).toHaveLength(0);
    controller.addStroke(circle, 200, 600);

    clock = 1000;
    await controller.stop();
    expect(stopMic).toHaveBeenCalledOnce();
    expect(controller.getState().status).toBe('review');
    expect(controller.getState().draft).toBe('Explain this deal');
    expect(controller.getState().snapshot?.source).toBe('wireframe');

    controller.setDraft('Explain Acme deal');
    const sent = await controller.send();
    expect(sent).toBe(true);
    expect(onSend).toHaveBeenCalledOnce();
    const payload = onSend.mock.calls[0]![0];
    expect(payload.prompt).toBe('Explain Acme deal');
    expect(payload.narration.sttProvider).toBe('fake');
    expect(payload.narration.marks).toHaveLength(1);
    expect(payload.context.some((n: { id?: string }) => n.id === 'deal_a')).toBe(true);

    // Ink clears after send and state returns to idle.
    expect(controller.getState().status).toBe('idle');
    expect(controller.getState().marks).toHaveLength(0);
    expect(states).toContain('loading-model');
    expect(states).toContain('recording');
    expect(states).toContain('transcribing');
    expect(states).toContain('review');
    controller.destroy();
  });

  it('auto-sends when autoSend is true and transcript is non-empty', async () => {
    const stt = createFakeSttAdapter({
      chunks: [
        { text: 'Hello', isFinal: true, words: [{ text: 'Hello', startMs: 0, endMs: 200 }] },
      ],
    });
    const onSend = vi.fn<(payload: NarrationSendPayload) => Promise<void>>(async () => {});
    const controller = createNarrationController({
      stt,
      autoSend: true,
      startMic: async () => ({ sampleRate: 16_000, stop: () => {} }),
      onSend,
    });
    await controller.start();
    await controller.stop();
    expect(onSend).toHaveBeenCalledOnce();
    expect(controller.getState().status).toBe('idle');
    controller.destroy();
  });

  it('surfaces load errors cleanly and allows cancel back to idle', async () => {
    const stt = createFakeSttAdapter({ failLoadWith: new Error('network down') });
    const controller = createNarrationController({
      stt,
      startMic: async () => ({ sampleRate: 16_000, stop: () => {} }),
    });
    await controller.start();
    expect(controller.getState().status).toBe('error');
    expect(controller.getState().error).toContain('network down');
    controller.cancel();
    expect(controller.getState().status).toBe('idle');
    controller.destroy();
  });
});
