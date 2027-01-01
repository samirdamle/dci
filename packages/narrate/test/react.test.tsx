import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createFakeSttAdapter, createNarrationController } from '../src/index';
import { DciNarrationBar, useNarration } from '../src/react/index';

function Harness({ controller }: { controller: ReturnType<typeof createNarrationController> }) {
  const [state] = useNarration(controller);
  return (
    <div>
      <span data-testid="status">{state.status}</span>
      <DciNarrationBar controller={controller} />
    </div>
  );
}

describe('@samirdamle/dci-narrate/react', () => {
  it('subscribes to narration controller state and triggers start/mode/cancel actions', async () => {
    const stt = createFakeSttAdapter({
      chunks: [
        { text: 'Look here', isFinal: true, words: [{ text: 'Look', startMs: 0, endMs: 200 }] },
      ],
    });
    const controller = createNarrationController({
      stt,
      startMic: async () => ({ sampleRate: 16_000, stop: vi.fn() }),
    });

    render(<Harness controller={controller} />);
    expect(screen.getByTestId('status').textContent).toBe('idle');

    fireEvent.click(screen.getByRole('button', { name: /narrate/i }));
    await screen.findByRole('button', { name: /stop/i });
    expect(screen.getByTestId('status').textContent).toBe('recording');

    fireEvent.click(screen.getByRole('button', { name: /draw/i }));
    expect(controller.getState().inputMode).toBe('draw');

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.getByTestId('status').textContent).toBe('idle');

    // Full review -> edit -> send flow
    const onSend = vi.fn(async () => {});
    const reviewCtrl = createNarrationController({
      stt: createFakeSttAdapter({
        chunks: [
          { text: 'Look here', isFinal: true, words: [{ text: 'Look', startMs: 0, endMs: 200 }] },
        ],
      }),
      startMic: async () => ({ sampleRate: 16_000, stop: vi.fn() }),
      onSend,
    });
    const { unmount } = render(<Harness controller={reviewCtrl} />);
    await reviewCtrl.start();
    await reviewCtrl.stop();
    const textarea = await screen.findByLabelText('Narration transcript');
    fireEvent.change(textarea, { target: { value: 'Edited narration' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));
    expect(onSend).toHaveBeenCalledOnce();
    unmount();

    controller.destroy();
    reviewCtrl.destroy();
  });
});
