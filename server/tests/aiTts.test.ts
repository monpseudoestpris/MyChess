import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_AI_VOICE } from '@rcg/shared';
import { AiConfigStore } from '../src/ai/aiConfigStore';
import { GoogleTtsClient, prepareTextForSpeech } from '../src/ai/googleTtsClient';

const tempDirs: string[] = [];

function makeTempFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-tts-'));
  tempDirs.push(dir);
  return path.join(dir, 'ai.json');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('GoogleTtsClient', () => {
  it('cleans markdown/symbols and truncates long texts cleanly', () => {
    expect(prepareTextForSpeech('✦ **Bon coup** : `Cf3` contrôle le centre.')).toBe(
      'Bon coup : Cf3 contrôle le centre.',
    );
    const longText = 'Phrase pédagogique claire. '.repeat(80);
    const trimmed = prepareTextForSpeech(longText);
    expect(trimmed.length).toBeLessThanOrEqual(1201);
    expect(trimmed.endsWith('.')).toBe(true);
  });

  it('uses ADC Bearer token and x-goog-user-project without pitch for Chirp3-HD voice', async () => {
    const store = new AiConfigStore(makeTempFile(), { GOOGLE_CLOUD_PROJECT: 'chess-voice-proj' });
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    const tts = new GoogleTtsClient(
      async (_url, init) => {
        capturedHeaders = (init.headers ?? {}) as Record<string, string>;
        capturedBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return {
          ok: true,
          status: 200,
          async json() {
            return { audioContent: 'SUQzBAAAAAA=' };
          },
          async text() {
            return '';
          },
        };
      },
      async () => 'fake-adc-bearer',
    );

    const res = await tts.synthesize(store.resolve(), 'Votre roi est maintenant à l’abri.');
    expect(res.audioBase64).toBe('SUQzBAAAAAA=');
    expect(res.mimeType).toBe('audio/mpeg');
    expect(res.voice).toBe(DEFAULT_AI_VOICE);
    expect(capturedHeaders.authorization).toBe('Bearer fake-adc-bearer');
    expect(capturedHeaders['x-goog-user-project']).toBe('chess-voice-proj');
    expect((capturedBody.audioConfig as Record<string, unknown>).pitch).toBeUndefined();
  });

  it('adds serious low pitch & speakingRate for Studio/Neural2 voices and rejects when disabled', async () => {
    const store = new AiConfigStore(makeTempFile(), {});
    store.update({ apiKey: 'test-key', voiceName: 'fr-FR-Studio-D' });

    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    const tts = new GoogleTtsClient(async (_url, init) => {
      capturedHeaders = (init.headers ?? {}) as Record<string, string>;
      capturedBody = JSON.parse(String(init.body)) as Record<string, unknown>;
      return {
        ok: true,
        status: 200,
        async json() {
          return { audioContent: 'MP3DATA' };
        },
        async text() {
          return '';
        },
      };
    });

    const res = await tts.synthesize(store.resolve(), 'Attention à la diagonale a2-g8.');
    expect(res.voice).toBe('fr-FR-Studio-D');
    expect(capturedHeaders['x-goog-api-key']).toBe('test-key');
    expect((capturedBody.audioConfig as Record<string, unknown>).pitch).toBe(-1.5);
    expect((capturedBody.audioConfig as Record<string, unknown>).speakingRate).toBe(0.96);

    store.update({ voiceEnabled: false });
    await expect(tts.synthesize(store.resolve(), 'Test')).rejects.toMatchObject({
      code: 'disabled',
      httpStatus: 503,
    });
  });

  it('gives an actionable message when Cloud Text-to-Speech API is not enabled on the project', async () => {
    const store = new AiConfigStore(makeTempFile(), { GOOGLE_CLOUD_PROJECT: 'chess-proj' });
    const tts = new GoogleTtsClient(
      async () => ({
        ok: false,
        status: 403,
        async json() {
          return {};
        },
        async text() {
          return 'Cloud Text-to-Speech API has not been used in project before or it is disabled: texttospeech.googleapis.com';
        },
      }),
      async () => 'token',
    );

    await expect(tts.synthesize(store.resolve(), 'Bonjour')).rejects.toMatchObject({
      code: 'auth',
      message: expect.stringContaining('texttospeech.googleapis.com'),
    });
  });
});
