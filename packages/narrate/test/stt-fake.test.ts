import { describe, expect, it, vi } from 'vitest';
import { createFakeSttAdapter, createTinyAsrEventAccumulator } from '../src/index';

describe('createFakeSttAdapter', () => {
  it('loads, streams PCM, returns deterministic words, and clears PCM buffers', async () => {
    const progress: string[] = [];
    const adapter = createFakeSttAdapter({
      chunks: [
        {
          text: 'Move this deal',
          isFinal: true,
          words: [
            { text: 'Move', startMs: 0, endMs: 250 },
            { text: 'this', startMs: 260, endMs: 480 },
            { text: 'deal', startMs: 490, endMs: 780 },
          ],
        },
      ],
    });

    await adapter.load({ onProgress: (p) => progress.push(p.phase) });
    expect(progress).toEqual(['initializing', 'ready']);

    await adapter.startStream({ language: 'en', sampleRate: 16_000 });
    const pcm = new Float32Array([0.5, -0.5, 0.25, -0.25]);
    adapter.pushPcm(pcm, 0);
    // Input PCM is zeroed after copy/disposal or on finishStream.
    const result = await adapter.finishStream();

    expect(result.isFinal).toBe(true);
    expect(result.text).toBe('Move this deal');
    expect(result.words).toHaveLength(3);
    expect(adapter.getStats().pushedSamples).toBe(4);
    expect(adapter.getStats().pcmCleared).toBe(true);

    adapter.dispose();
    expect(adapter.getStats().disposed).toBe(true);
  });

  it('supports simulated load errors, abort, and listener cleanup', async () => {
    const adapter = createFakeSttAdapter({ failLoadWith: new Error('offline') });
    await expect(adapter.load()).rejects.toThrow('offline');

    const ok = createFakeSttAdapter({ chunks: [] });
    await ok.load();
    await ok.startStream({ language: 'en', sampleRate: 16_000 });
    ok.pushPcm(new Float32Array([0.1, 0.2]), 0);
    ok.abort();
    expect(ok.getStats().aborted).toBe(true);
    expect(ok.getStats().pcmCleared).toBe(true);
  });

  it('emits onPartial when configured', async () => {
    const onPartial = vi.fn();
    const adapter = createFakeSttAdapter({
      chunks: [
        { text: 'hello', isFinal: true, words: [{ text: 'hello', startMs: 0, endMs: 300 }] },
      ],
    });
    await adapter.load();
    await adapter.startStream({ language: 'en', sampleRate: 16_000, onPartial });
    adapter.pushPcm(new Float32Array(160), 0);
    expect(onPartial).toHaveBeenCalled();
  });
});

describe('createTinyAsrEventAccumulator', () => {
  it('accumulates commit, partial, replace, and eou events converting seconds to ms', () => {
    const acc = createTinyAsrEventAccumulator();
    acc.push([
      {
        type: 'commit',
        words: [
          { text: 'Hello', start: 0.12, end: 0.45 },
          { text: 'world.', start: 0.46, end: 0.9 },
        ],
      },
      { type: 'partial', open: [{ text: 'Check', start: 1.0, end: 1.25 }], tail: [] },
      { type: 'eou', at: 0.95, p: 0.93 },
    ]);

    expect(acc.snapshot(false)).toEqual({
      text: 'Hello world. Check',
      isFinal: false,
      words: [
        { text: 'Hello', startMs: 120, endMs: 450 },
        { text: 'world.', startMs: 460, endMs: 900 },
        { text: 'Check', startMs: 1000, endMs: 1250 },
      ],
    });

    acc.push([
      {
        type: 'replace',
        words: [
          { text: 'Hello,', start: 0.12, end: 0.45 },
          { text: 'world!', start: 0.46, end: 0.9 },
        ],
      },
    ]);

    expect(acc.snapshot(true)).toEqual({
      text: 'Hello, world!',
      isFinal: true,
      words: [
        { text: 'Hello,', startMs: 120, endMs: 450 },
        { text: 'world!', startMs: 460, endMs: 900 },
      ],
    });

    acc.reset();
    expect(acc.snapshot(true)).toEqual({ text: '', isFinal: true, words: [] });
  });
});
