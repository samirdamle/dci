import {
  createFakeSttAdapter,
  createNarrationController,
  createTinyAsrAdapter,
  mountNarrationOverlay,
  type NarrationSendPayload,
} from '@samirdamle/dci-narrate';
import { PROTOCOL_VERSION, type DciRequest } from '@samirdamle/dci-protocol';
import { useDci } from '@samirdamle/dci-react';
import { useEffect, useState, type RefObject } from 'react';
import { autoTransport } from '@/lib/backend';

function queryMode(): 'off' | 'live' | 'fake' {
  if (typeof window === 'undefined') return 'off';
  const params = new URLSearchParams(window.location.search);
  const hashQuery = window.location.hash.includes('?')
    ? new URLSearchParams(window.location.hash.split('?')[1])
    : null;
  const val = params.get('narrate') ?? hashQuery?.get('narrate');
  if (val === 'fake') return 'fake';
  if (val === '1' || val === 'live') return 'live';
  return 'off';
}

/**
 * Wires `@samirdamle/dci-narrate` into the demo CRM.
 * Always listens for `Alt+Shift+V`; shows the floating bar immediately when `?narrate=1` or `?narrate=fake` is set
 * so existing visual snapshots stay unchanged.
 */
export function NarrationControl({ rootRef }: { rootRef: RefObject<HTMLDivElement | null> }) {
  const dci = useDci();
  const [reply, setReply] = useState<string>('');
  const [visible, setVisible] = useState(() => queryMode() !== 'off');

  useEffect(() => {
    const mode = queryMode();
    const stt =
      mode === 'fake'
        ? createFakeSttAdapter({
            chunks: [
              {
                text: 'Summarize this deal and arrow',
                isFinal: true,
                words: [
                  { text: 'Summarize', startMs: 100, endMs: 350 },
                  { text: 'this', startMs: 360, endMs: 580 },
                  { text: 'deal', startMs: 590, endMs: 850 },
                  { text: 'and', startMs: 860, endMs: 980 },
                  { text: 'arrow', startMs: 990, endMs: 1250 },
                ],
              },
            ],
          })
        : createTinyAsrAdapter();

    if (!dci) return;
    const sendPayload = async (payload: NarrationSendPayload) => {
      const req: DciRequest = {
        v: PROTOCOL_VERSION,
        sessionId: dci.session.id,
        prompt: payload.prompt,
        context: payload.context,
        page: { url: window.location.href, title: document.title },
        narration: payload.narration,
      };
      setReply('');
      const ac = new AbortController();
      let buf = '';
      for await (const ev of autoTransport.send(req, { signal: ac.signal })) {
        if (ev.type === 'text-delta') {
          buf += ev.text;
          setReply(buf);
        }
      }
    };

    const controller = createNarrationController({
      stt,
      ...(rootRef.current ? { root: rootRef.current } : {}),
      existingSelection: () => dci.selection.elements().map((el) => ({ element: el })),
      ...(mode === 'fake'
        ? {
            startMic: async (onChunk) => {
              onChunk(new Float32Array(160), 0);
              return { sampleRate: 16_000, stop: () => {} };
            },
          }
        : {}),
      onSend: sendPayload,
    });

    const overlay = visible ? mountNarrationOverlay(controller) : null;
    const onGlobalToggle = (e: KeyboardEvent) => {
      if (!visible && e.altKey && e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        setVisible(true);
      }
    };
    window.addEventListener('keydown', onGlobalToggle);

    return () => {
      window.removeEventListener('keydown', onGlobalToggle);
      overlay?.destroy();
      controller.destroy();
    };
  }, [dci, rootRef, visible]);

  if (!reply) return null;
  return (
    <div
      data-testid="narration-reply"
      data-dci-ui=""
      className="fixed right-4 bottom-20 z-50 max-w-md rounded-lg border bg-background p-3 text-sm shadow-lg"
    >
      <div className="mb-1 flex items-center justify-between font-medium">
        <span>Narration reply</span>
        <button type="button" className="text-xs underline" onClick={() => setReply('')}>
          Close
        </button>
      </div>
      <div className="whitespace-pre-wrap">{reply}</div>
    </div>
  );
}
