/** Default maximum recording duration (2 minutes). */
export const DEFAULT_MAX_DURATION_MS = 120_000;
/** Default lead time before `maxDurationMs` to emit a countdown warning (15 seconds). */
export const DURATION_WARNING_LEAD_MS = 15_000;
/** Sample rate required by TinyASR and Silero VAD. */
export const TARGET_SAMPLE_RATE = 16_000;

/** Zero out a PCM buffer in place so raw audio does not linger in memory. */
export function clearPcmBuffer(buffer: Float32Array): void {
  buffer.fill(0);
}

/** Downsample mono float PCM to 16 kHz via linear interpolation. */
export function downsampleTo16k(samples: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === TARGET_SAMPLE_RATE || samples.length === 0) return samples;
  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const outLen = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = samples[idx] ?? 0;
    const b = samples[Math.min(idx + 1, samples.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

export interface DurationGuardOptions {
  maxDurationMs?: number;
  warningLeadMs?: number;
  onWarning?: (remainingMs: number) => void;
  onLimit: () => void;
}

export interface DurationGuard {
  start(): void;
  stop(): void;
}

/** Timer guard that warns before `maxDurationMs` and stops recording at the limit. */
export function createDurationGuard(options: DurationGuardOptions): DurationGuard {
  const maxMs = options.maxDurationMs ?? DEFAULT_MAX_DURATION_MS;
  const leadMs = options.warningLeadMs ?? DURATION_WARNING_LEAD_MS;
  let warnTimer: ReturnType<typeof setTimeout> | null = null;
  let limitTimer: ReturnType<typeof setTimeout> | null = null;

  function stop() {
    if (warnTimer !== null) {
      clearTimeout(warnTimer);
      warnTimer = null;
    }
    if (limitTimer !== null) {
      clearTimeout(limitTimer);
      limitTimer = null;
    }
  }

  function start() {
    stop();
    if (options.onWarning && leadMs > 0 && leadMs < maxMs) {
      warnTimer = setTimeout(() => {
        warnTimer = null;
        options.onWarning?.(leadMs);
      }, maxMs - leadMs);
    }
    limitTimer = setTimeout(() => {
      limitTimer = null;
      options.onLimit();
    }, maxMs);
  }

  return { start, stop };
}

export interface MicCapture {
  readonly sampleRate: number;
  stop(): void;
}

const WORKLET_CODE = `
class DciPcmProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) {
      const copy = new Float32Array(ch);
      this.port.postMessage(copy, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor('dci-pcm-processor', DciPcmProcessor);
`;

/** Capture microphone audio via `AudioWorklet`, resampled to 16 kHz mono PCM. */
export async function startMicCapture(
  onChunk: (pcm16k: Float32Array, offsetMs: number) => void,
): Promise<MicCapture> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone capture is unavailable in this environment');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
  const ctx = new AudioContext();
  const blobUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'text/javascript' }));
  let node: AudioWorkletNode | null = null;
  const startedAt = performance.now();

  try {
    await ctx.audioWorklet.addModule(blobUrl);
    const source = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, 'dci-pcm-processor');
    node.port.onmessage = (event: MessageEvent<Float32Array>) => {
      const raw = event.data;
      const resampled = downsampleTo16k(raw, ctx.sampleRate);
      onChunk(resampled, Math.max(0, Math.round(performance.now() - startedAt)));
      clearPcmBuffer(raw);
      if (resampled !== raw) clearPcmBuffer(resampled);
    };
    source.connect(node);
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
    URL.revokeObjectURL(blobUrl);
    throw err;
  }

  return {
    sampleRate: TARGET_SAMPLE_RATE,
    stop() {
      node?.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      URL.revokeObjectURL(blobUrl);
    },
  };
}
