import type { SttLoadProgress } from './types';

export interface ModelCache {
  get(key: string): Promise<Uint8Array | null>;
  set(key: string, bytes: Uint8Array): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Simple in-memory model cache (used in tests and as last-resort fallback). */
export function createMemoryCache(): ModelCache {
  const store = new Map<string, Uint8Array>();
  return {
    async get(key) {
      return store.get(key) ?? null;
    },
    async set(key, bytes) {
      store.set(key, bytes.slice());
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function createOpfsCache(): ModelCache | null {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
  const dir = () =>
    navigator.storage
      .getDirectory()
      .then((root) => root.getDirectoryHandle('dci-narrate', { create: true }));
  const safeKey = (key: string) => key.replace(/[^a-zA-Z0-9._-]/g, '_');
  return {
    async get(key) {
      try {
        const handle = await (await dir()).getFileHandle(safeKey(key));
        const file = await handle.getFile();
        return new Uint8Array(await file.arrayBuffer());
      } catch {
        return null;
      }
    },
    async set(key, bytes) {
      const handle = await (await dir()).getFileHandle(safeKey(key), { create: true });
      const writable = await handle.createWritable();
      await writable.write(new Uint8Array(bytes));
      await writable.close();
    },
    async delete(key) {
      try {
        await (await dir()).removeEntry(safeKey(key));
      } catch {
        // Ignore missing entries.
      }
    },
  };
}

function createIndexedDbCache(): ModelCache | null {
  if (typeof indexedDB === 'undefined') return null;
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('dci-narrate-models', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('files');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  return {
    async get(key) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const req = db.transaction('files', 'readonly').objectStore('files').get(key);
        req.onsuccess = () => resolve(req.result instanceof Uint8Array ? req.result : null);
        req.onerror = () => reject(req.error);
      });
    },
    async set(key, bytes) {
      const db = await open();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put(bytes, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
    async delete(key) {
      const db = await open();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
  };
}

/** Return the best available persistent model cache (OPFS -> IndexedDB -> memory). */
export function createDefaultModelCache(): ModelCache {
  return createOpfsCache() ?? createIndexedDbCache() ?? createMemoryCache();
}

export interface FetchAndCacheOptions {
  url: string;
  cacheKey: string;
  cache: ModelCache;
  fetchImpl?: typeof fetch;
  onProgress?: (progress: SttLoadProgress) => void;
  signal?: AbortSignal;
  /** Decompress gzip payloads via `DecompressionStream` before returning. Default `false`. */
  gunzip?: boolean;
}

async function maybeGunzip(bytes: Uint8Array, gunzip: boolean): Promise<Uint8Array> {
  if (!gunzip || typeof DecompressionStream === 'undefined') return bytes;
  // Skip when the HTTP layer already decompressed the payload (no gzip magic header).
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Load bytes from cache or fetch once with streaming progress and best-effort caching. */
export async function fetchAndCacheModel(options: FetchAndCacheOptions): Promise<Uint8Array> {
  const cached = await options.cache.get(options.cacheKey);
  if (cached) return maybeGunzip(cached, Boolean(options.gunzip));

  const doFetch = options.fetchImpl ?? fetch;
  const res = await doFetch(options.url, options.signal ? { signal: options.signal } : undefined);
  if (!res.ok) throw new Error(`Failed to download ${options.url}: HTTP ${res.status}`);

  const totalHeader = res.headers.get('content-length');
  const totalBytes = totalHeader ? Number(totalHeader) : undefined;
  const totalPart = totalBytes !== undefined ? { totalBytes } : {};
  let bytes: Uint8Array;

  if (res.body) {
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let loadedBytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        parts.push(value);
        loadedBytes += value.byteLength;
        options.onProgress?.({ phase: 'downloading', loadedBytes, ...totalPart });
      }
    }
    bytes = new Uint8Array(loadedBytes);
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.byteLength;
    }
  } else {
    bytes = new Uint8Array(await res.arrayBuffer());
    options.onProgress?.({ phase: 'downloading', loadedBytes: bytes.byteLength, ...totalPart });
  }

  options.onProgress?.({ phase: 'caching', loadedBytes: bytes.byteLength, ...totalPart });
  try {
    await options.cache.set(options.cacheKey, bytes);
  } catch {
    // Best-effort caching: quota/storage errors should not break transcription.
  }

  return maybeGunzip(bytes, Boolean(options.gunzip));
}
