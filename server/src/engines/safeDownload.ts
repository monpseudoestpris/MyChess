import fs from 'node:fs';
import path from 'node:path';
import { assertAllowedDownloadUrl } from './engineCatalog';

export const MAX_DOWNLOAD_BYTES = 500 * 1024 * 1024;
export const MAX_JSON_BYTES = 5 * 1024 * 1024;
export const MAX_REDIRECTS = 5;
export const DEFAULT_HEADER_TIMEOUT_MS = 20_000;
export const DEFAULT_TRANSFER_TIMEOUT_MS = 300_000;

export interface DownloadProgress {
  bytesDownloaded: number;
  bytesTotal?: number;
}

export interface SafeFetchOptions {
  signal?: AbortSignal;
  headerTimeoutMs?: number;
  transferTimeoutMs?: number;
  maxBytes?: number;
  headers?: Record<string, string>;
  /** Surcharge réservée aux tests unitaires (par défaut : liste blanche stricte). */
  validateUrl?: (rawUrl: string) => URL;
  fetchImpl?: typeof fetch;
}

export interface DownloadFileOptions extends SafeFetchOptions {
  onProgress?: (progress: DownloadProgress) => void;
}

function createCombinedSignal(parent: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Délai dépassé (${Math.round(timeoutMs / 1000)} s)`));
  }, timeoutMs);

  const onParentAbort = () => {
    controller.abort(parent?.reason ?? new Error('Téléchargement annulé'));
  };
  if (parent) {
    if (parent.aborted) {
      clearTimeout(timer);
      controller.abort(parent.reason ?? new Error('Téléchargement annulé'));
    } else {
      parent.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    clear: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', onParentAbort);
    },
  };
}

/** Effectue un GET HTTP(S) avec suivi manuel des redirections et re-validation à chaque saut. */
export async function fetchWithAllowlist(rawUrl: string, opts: SafeFetchOptions = {}): Promise<Response> {
  const validateUrl = opts.validateUrl ?? assertAllowedDownloadUrl;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const headerTimeoutMs = opts.headerTimeoutMs ?? DEFAULT_HEADER_TIMEOUT_MS;

  let currentUrl = validateUrl(rawUrl).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const { signal, clear } = createCombinedSignal(opts.signal, headerTimeoutMs);
    let res: Response;
    try {
      res = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: {
          'user-agent': 'mychess-engine-installer/1.0',
          ...(opts.headers ?? {}),
        },
      });
    } finally {
      clear();
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error(`Redirection HTTP ${res.status} sans en-tête Location`);
      }
      if (hop >= MAX_REDIRECTS) {
        throw new Error(`Trop de redirections HTTP (> ${MAX_REDIRECTS})`);
      }
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = validateUrl(nextRaw).toString();
      // Libère le corps éventuel de la réponse de redirection
      try { await res.body?.cancel(); } catch { /* noop */ }
      continue;
    }

    if (!res.ok) {
      try { await res.body?.cancel(); } catch { /* noop */ }
      throw new Error(`Échec du téléchargement HTTP ${res.status} (${new URL(currentUrl).hostname})`);
    }
    return res;
  }

  throw new Error(`Trop de redirections HTTP (> ${MAX_REDIRECTS})`);
}

/** Télécharge un document JSON borné depuis une source autorisée. */
export async function fetchAllowedJson<T>(rawUrl: string, opts: SafeFetchOptions = {}): Promise<T> {
  const maxBytes = opts.maxBytes ?? MAX_JSON_BYTES;
  const res = await fetchWithAllowlist(rawUrl, {
    ...opts,
    headers: {
      accept: 'application/vnd.github+json',
      ...(opts.headers ?? {}),
    },
  });
  const contentLength = Number(res.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    try { await res.body?.cancel(); } catch { /* noop */ }
    throw new Error(`Réponse JSON trop volumineuse (${contentLength} octets > ${maxBytes})`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Réponse HTTP vide');
  }

  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error(`Réponse JSON trop volumineuse (> ${maxBytes} octets)`);
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as T;
}

/** Télécharge un fichier en flux vers `destFile` (écriture atomique via `.part`) avec borne de taille et progression. */
export async function downloadToFile(rawUrl: string, destFile: string, opts: DownloadFileOptions = {}): Promise<{ bytesDownloaded: number }> {
  const maxBytes = opts.maxBytes ?? MAX_DOWNLOAD_BYTES;
  const transferTimeoutMs = opts.transferTimeoutMs ?? DEFAULT_TRANSFER_TIMEOUT_MS;
  const { signal: transferSignal, clear: clearTransfer } = createCombinedSignal(opts.signal, transferTimeoutMs);

  const partFile = `${destFile}.part`;
  fs.mkdirSync(path.dirname(destFile), { recursive: true });

  try {
    const res = await fetchWithAllowlist(rawUrl, {
      ...opts,
      signal: transferSignal,
    });

    const rawLen = res.headers.get('content-length');
    const parsedLen = rawLen ? Number.parseInt(rawLen, 10) : NaN;
    const bytesTotal = Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : undefined;
    if (bytesTotal !== undefined && bytesTotal > maxBytes) {
      try { await res.body?.cancel(); } catch { /* noop */ }
      throw new Error(`Fichier trop volumineux (${bytesTotal} octets > ${maxBytes})`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error('Corps de réponse HTTP vide');
    }

    const out = fs.createWriteStream(partFile);
    let streamErr: Error | null = null;
    out.on('error', (err) => { streamErr = err; });
    let bytesDownloaded = 0;
    let lastEmit = 0;

    try {
      while (true) {
        if (streamErr) throw streamErr;
        if (transferSignal.aborted) {
          throw transferSignal.reason instanceof Error ? transferSignal.reason : new Error('Téléchargement annulé');
        }
        const { done, value } = await reader.read();
        if (done) break;
        bytesDownloaded += value.byteLength;
        if (bytesDownloaded > maxBytes) {
          await reader.cancel();
          throw new Error(`Téléchargement interrompu : taille maximale dépassée (> ${maxBytes} octets)`);
        }
        if (!out.write(Buffer.from(value))) {
          await new Promise<void>((resolve, reject) => {
            const onDrain = () => {
              out.off('error', onError);
              resolve();
            };
            const onError = (err: Error) => {
              out.off('drain', onDrain);
              reject(err);
            };
            out.once('drain', onDrain);
            out.once('error', onError);
          });
        }
        const now = Date.now();
        if (opts.onProgress && (now - lastEmit >= 120 || (bytesTotal !== undefined && bytesDownloaded >= bytesTotal))) {
          lastEmit = now;
          opts.onProgress({ bytesDownloaded, ...(bytesTotal !== undefined ? { bytesTotal } : {}) });
        }
      }
      await new Promise<void>((resolve, reject) => {
        if (streamErr) { reject(streamErr); return; }
        const onFinish = () => {
          out.off('error', onError);
          resolve();
        };
        const onError = (err: Error) => {
          out.off('finish', onFinish);
          reject(err);
        };
        out.once('error', onError);
        out.end(onFinish);
      });
    } catch (err) {
      await new Promise<void>((resolve) => {
        if (out.closed) { resolve(); return; }
        out.once('close', () => resolve());
        out.destroy();
      });
      throw err;
    } finally {
      reader.releaseLock();
    }

    opts.onProgress?.({ bytesDownloaded, ...(bytesTotal !== undefined ? { bytesTotal } : {}) });
    fs.renameSync(partFile, destFile);
    return { bytesDownloaded };
  } catch (err) {
    try { fs.rmSync(partFile, { force: true }); } catch { /* noop */ }
    throw err;
  } finally {
    clearTransfer();
  }
}
