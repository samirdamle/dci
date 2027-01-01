import { describe, expect, it, vi } from 'vitest';
import { createMemoryCache, fetchAndCacheModel, type ModelCache } from '../src/index';

describe('model cache and download', () => {
  it('stores and retrieves bytes in memory cache', async () => {
    const cache = createMemoryCache();
    expect(await cache.get('k1')).toBeNull();
    const bytes = new Uint8Array([1, 2, 3, 4]);
    await cache.set('k1', bytes);
    expect(await cache.get('k1')).toEqual(bytes);
    await cache.delete('k1');
    expect(await cache.get('k1')).toBeNull();
  });

  it('downloads once with progress events and serves subsequent calls from cache', async () => {
    const cache = createMemoryCache();
    const payload = new Uint8Array([10, 20, 30, 40]);
    const fetchMock = vi.fn(async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(payload.slice(0, 2));
          controller.enqueue(payload.slice(2));
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'content-length': String(payload.byteLength) },
      });
    });

    const phases: string[] = [];
    const first = await fetchAndCacheModel({
      url: 'https://example.test/model.bin',
      cacheKey: 'en-v1',
      cache,
      fetchImpl: fetchMock,
      onProgress: (p) => phases.push(p.phase),
    });
    expect(first).toEqual(payload);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(phases).toContain('downloading');
    expect(phases).toContain('caching');

    const second = await fetchAndCacheModel({
      url: 'https://example.test/model.bin',
      cacheKey: 'en-v1',
      cache,
      fetchImpl: fetchMock,
    });
    expect(second).toEqual(payload);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('throws on non-ok HTTP responses and falls back cleanly if cache write fails', async () => {
    const failingFetch = vi.fn(async () => new Response('missing', { status: 404 }));
    await expect(
      fetchAndCacheModel({
        url: 'https://example.test/missing.bin',
        cacheKey: 'missing',
        cache: createMemoryCache(),
        fetchImpl: failingFetch,
      }),
    ).rejects.toThrow('404');

    const flakyCache: ModelCache = {
      get: async () => null,
      set: async () => {
        throw new Error('quota');
      },
      delete: async () => {},
    };
    const okFetch = vi.fn(async () => new Response(new Uint8Array([7, 8]), { status: 200 }));
    const res = await fetchAndCacheModel({
      url: 'https://example.test/ok.bin',
      cacheKey: 'ok',
      cache: flakyCache,
      fetchImpl: okFetch,
    });
    expect(res).toEqual(new Uint8Array([7, 8]));
  });
});
