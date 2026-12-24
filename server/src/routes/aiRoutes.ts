import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import type { AiConfigPatch } from '@rcg/shared';
import { AiCoachService } from '../ai/aiCoachService';
import { AiRequestAbortedError, AiServiceError } from '../ai/vertexClient';

function clientKeyOf(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'local';
}

function attachClientAbort(res: Response): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on('close', onClose);
  return {
    signal: controller.signal,
    cleanup: () => res.off('close', onClose),
  };
}

function handleAiError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof AiRequestAbortedError) {
    if (!res.headersSent && !res.writableEnded) {
      res.status(499).json({ error: 'Requête annulée.', code: 'aborted' });
    }
    return;
  }
  if (err instanceof AiServiceError) {
    res.status(err.httpStatus).json({ error: err.message, code: err.code });
    return;
  }
  next(err);
}

export function createAiRouter(aiService: AiCoachService): Router {
  const r = express.Router();

  r.get('/status', (_req, res) => {
    res.json(aiService.getStatus());
  });

  r.patch('/config', (req, res) => {
    const patch = (req.body ?? {}) as AiConfigPatch;
    res.json(aiService.updateConfig(patch));
  });

  r.post('/test', async (req, res, next) => {
    const abort = attachClientAbort(res);
    try {
      const result = await aiService.testConnection(clientKeyOf(req), abort.signal);
      res.json(result);
    } catch (err) {
      handleAiError(err, res, next);
    } finally {
      abort.cleanup();
    }
  });

  r.post('/coach', async (req, res, next) => {
    const abort = attachClientAbort(res);
    try {
      const result = await aiService.askCoach(req.body, clientKeyOf(req), abort.signal);
      res.json(result);
    } catch (err) {
      handleAiError(err, res, next);
    } finally {
      abort.cleanup();
    }
  });

  r.post('/chat', async (req, res, next) => {
    const abort = attachClientAbort(res);
    try {
      const result = await aiService.chat(req.body, clientKeyOf(req), abort.signal);
      res.json(result);
    } catch (err) {
      handleAiError(err, res, next);
    } finally {
      abort.cleanup();
    }
  });

  r.post('/speak', async (req, res, next) => {
    try {
      const result = await aiService.speak(req.body, clientKeyOf(req));
      res.json(result);
    } catch (err) {
      handleAiError(err, res, next);
    }
  });

  r.post('/opening-study', async (req, res, next) => {
    const abort = attachClientAbort(res);
    try {
      const result = await aiService.generateOpeningStudy(req.body, clientKeyOf(req), abort.signal);
      res.json(result);
    } catch (err) {
      handleAiError(err, res, next);
    } finally {
      abort.cleanup();
    }
  });

  r.post('/opening-branch', async (req, res, next) => {
    const abort = attachClientAbort(res);
    try {
      const result = await aiService.generateOpeningBranch(req.body, clientKeyOf(req), abort.signal);
      res.json(result);
    } catch (err) {
      handleAiError(err, res, next);
    } finally {
      abort.cleanup();
    }
  });

  return r;
}
