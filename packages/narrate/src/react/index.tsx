import { useSyncExternalStore } from 'react';
import type { NarrationController, NarrationState } from '../controller';

/** Subscribe a React component to a `NarrationController`. */
export function useNarration(
  controller: NarrationController,
): [NarrationState, NarrationController] {
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  return [state, controller];
}

export interface DciNarrationBarProps {
  controller: NarrationController;
  className?: string;
}

/** Accessible React narration bar wrapping a `NarrationController`. */
export function DciNarrationBar({ controller, className }: DciNarrationBarProps) {
  const [state] = useNarration(controller);

  return (
    <div className={className} role="region" aria-label="Narration controls" data-dci-ui="">
      <span
        aria-live="polite"
        style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}
      >
        {state.announcement}
      </span>

      {state.status === 'idle' && (
        <button type="button" onClick={() => void controller.start()}>
          Narrate
        </button>
      )}

      {(state.status === 'loading-model' ||
        state.status === 'transcribing' ||
        state.status === 'sending') && (
        <>
          <span>{state.announcement || state.status}</span>
          <button type="button" onClick={() => controller.cancel()}>
            Cancel
          </button>
        </>
      )}

      {state.status === 'error' && (
        <>
          <span>{state.error ?? 'Narration error'}</span>
          <button type="button" onClick={() => controller.cancel()}>
            Dismiss
          </button>
        </>
      )}

      {state.status === 'recording' && (
        <>
          <button type="button" onClick={() => void controller.stop()}>
            Stop
          </button>
          <button
            type="button"
            aria-pressed={state.inputMode === 'draw'}
            onClick={() => controller.toggleInputMode()}
          >
            {state.inputMode === 'draw' ? 'Point' : 'Draw'}
          </button>
          <button type="button" onClick={() => controller.undoMark()}>
            Undo
          </button>
          <button type="button" onClick={() => controller.clearMarks()}>
            Clear
          </button>
          <button type="button" onClick={() => controller.cancel()}>
            Cancel
          </button>
        </>
      )}

      {state.status === 'review' && (
        <>
          <textarea
            aria-label="Narration transcript"
            value={state.draft}
            onChange={(e) => controller.setDraft(e.target.value)}
          />
          {state.nodes.map((n) => (
            <span key={n.ref}>
              {n.ref}
              <button
                type="button"
                aria-label={`Remove ${n.ref}`}
                onClick={() => controller.removeRef(n.ref)}
              >
                ×
              </button>
            </span>
          ))}
          <button type="button" onClick={() => void controller.send()}>
            Send
          </button>
          <button type="button" onClick={() => void controller.continueRecording()}>
            Continue
          </button>
          <button type="button" onClick={() => controller.cancel()}>
            Cancel
          </button>
        </>
      )}
    </div>
  );
}
