import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { downloadToFile, fetchAllowedJson, fetchWithAllowlist } from '../src/engines/safeDownload';

const tmpDirs: string[] = [];

function makeTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-dl-test-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('safeDownload', () => {
  it('bloque immédiatement une URL hors liste blanche avant tout appel fetch', async () => {
    let called = false;
    const fakeFetch = (async () => {
      called = true;
      return new Response('ok');
    }) as typeof fetch;

    await expect(fetchWithAllowlist('https://evil.example.com/file.tar.gz', { fetchImpl: fakeFetch }))
      .rejects.toThrow(/non autorisée/i);
    expect(called).toBe(false);
  });

  it('re-valide chaque redirection et bloque une redirection vers un hôte interdit', async () => {
    const fakeFetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://github.com/')) {
        return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1:8080/secret' } });
      }
      return new Response('should-never-happen');
    }) as typeof fetch;

    await expect(fetchWithAllowlist('https://github.com/official-stockfish/Stockfish/releases/latest', { fetchImpl: fakeFetch }))
      .rejects.toThrow(/non autorisé/i);
  });

  it('suit une redirection légitime vers un hôte autorisé et télécharge un fichier borné', async () => {
    const dir = makeTmpDir();
    const dest = path.join(dir, 'engine.bin');
    const payload = Buffer.from('hello-chess-engine-binary');
    const fakeFetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://github.com/')) {
        return new Response(null, { status: 302, headers: { location: 'https://objects.githubusercontent.com/engine.bin' } });
      }
      return new Response(payload, {
        status: 200,
        headers: { 'content-length': String(payload.length) },
      });
    }) as typeof fetch;

    const progressEvents: number[] = [];
    const res = await downloadToFile('https://github.com/nescitus/Rodent-V/releases/download/v1/engine.bin', dest, {
      fetchImpl: fakeFetch,
      onProgress: (p) => progressEvents.push(p.bytesDownloaded),
    });

    expect(res.bytesDownloaded).toBe(payload.length);
    expect(fs.readFileSync(dest, 'utf8')).toBe('hello-chess-engine-binary');
    expect(progressEvents.at(-1)).toBe(payload.length);
  });

  it('refuse un téléchargement dépassant la taille maximale et supprime le .part', async () => {
    const dir = makeTmpDir();
    const dest = path.join(dir, 'too-big.bin');
    const fakeFetch = (async () => new Response(Buffer.alloc(2048, 65), { status: 200 })) as typeof fetch;

    await expect(downloadToFile('https://storage.lczero.org/files/networks-contrib/net.pb.gz', dest, {
      fetchImpl: fakeFetch,
      maxBytes: 512,
    })).rejects.toThrow(/taille maximale/i);

    expect(fs.existsSync(dest)).toBe(false);
    expect(fs.existsSync(`${dest}.part`)).toBe(false);
  });

  it('parse un JSON borné depuis GitHub API', async () => {
    const fakeFetch = (async () => new Response(JSON.stringify({ tag_name: 'sf_17', assets: [] }), { status: 200 })) as typeof fetch;
    const data = await fetchAllowedJson<{ tag_name: string }>('https://api.github.com/repos/official-stockfish/Stockfish/releases/latest', {
      fetchImpl: fakeFetch,
    });
    expect(data.tag_name).toBe('sf_17');
  });

  it('ne fuit pas d’écouteurs error sur WriteStream lors de nombreux blocs avec backpressure', async () => {
    const dir = makeTmpDir();
    const dest = path.join(dir, 'large.bin');
    // 20 blocs de 64 Ko (> highWaterMark 16 Ko de WriteStream) pour déclencher > 15 drain
    const chunkCount = 20;
    const chunkSize = 64 * 1024;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < chunkCount; i++) {
          controller.enqueue(new Uint8Array(chunkSize).fill(i & 0xff));
        }
        controller.close();
      },
    });

    const warnings: Error[] = [];
    const onWarning = (w: Error) => {
      if (w.name === 'MaxListenersExceededWarning') warnings.push(w);
    };
    process.on('warning', onWarning);
    try {
      const fakeFetch = (async () => new Response(stream, {
        status: 200,
        headers: { 'content-length': String(chunkCount * chunkSize) },
      })) as typeof fetch;

      const res = await downloadToFile('https://tablebase.lichess.ovh/tables/standard/3-4-5/KQvK.rtbw', dest, {
        fetchImpl: fakeFetch,
      });
      expect(res.bytesDownloaded).toBe(chunkCount * chunkSize);
      expect(warnings).toEqual([]);
    } finally {
      process.off('warning', onWarning);
    }
  });
});
