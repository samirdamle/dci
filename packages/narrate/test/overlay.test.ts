import { describe, expect, it, vi } from 'vitest';
import {
  createFakeSttAdapter,
  createNarrationController,
  mountNarrationOverlay,
} from '../src/index';

describe('mountNarrationOverlay', () => {
  it('mounts Shadow DOM ink layer + accessible bar and handles keyboard shortcuts', async () => {
    document.body.innerHTML = '';
    const stt = createFakeSttAdapter({
      chunks: [
        { text: 'Check this', isFinal: true, words: [{ text: 'Check', startMs: 0, endMs: 200 }] },
      ],
    });
    const onSend = vi.fn(async () => {});
    const controller = createNarrationController({
      stt,
      startMic: async () => ({ sampleRate: 16_000, stop: () => {} }),
      onSend,
    });
    const overlay = mountNarrationOverlay(controller);

    expect(overlay.host.shadowRoot).not.toBeNull();
    const live = overlay.host.shadowRoot!.querySelector('[aria-live="polite"]');
    expect(live).not.toBeNull();

    // Start recording and toggle Draw mode with hotkey 'D'
    await controller.start();
    expect(controller.getState().inputMode).toBe('point');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
    expect(controller.getState().inputMode).toBe('draw');

    // Escape cancels narration back to idle
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(controller.getState().status).toBe('idle');

    // Review flow renders editable textarea and Send button safely without innerHTML
    await controller.start();
    await controller.stop();
    const textarea = overlay.host.shadowRoot!.querySelector('textarea')!;
    expect(textarea.value).toBe('Check this');
    textarea.value = 'Edited prompt';
    textarea.dispatchEvent(new Event('input'));
    const sendBtn = Array.from(overlay.host.shadowRoot!.querySelectorAll('button')).find(
      (b) => b.textContent === 'Send',
    )!;
    sendBtn.click();
    await Promise.resolve();
    expect(onSend).toHaveBeenCalledOnce();

    overlay.destroy();
    controller.destroy();
  });
});
