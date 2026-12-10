import crypto from 'node:crypto';
import os from 'node:os';
import type { NextFunction, Request, Response } from 'express';

export type NetworkMode = 'local' | 'lan';

export interface NetworkGuardOptions {
  mode?: NetworkMode;
  allowedHosts?: readonly string[];
  pin?: string;
}

export interface NetworkGuard {
  readonly mode: NetworkMode;
  readonly pinRequired: boolean;
  readonly allowedHosts: readonly string[];
  checkHost(host: string | undefined, origin: string | undefined): boolean;
  isAuthenticated(cookieHeader: string | undefined): boolean;
  verifyWsHeaders(headers: { host?: string; origin?: string; cookie?: string }): boolean;
  hostMiddleware(req: Request, res: Response, next: NextFunction): void;
  pinMiddleware(req: Request, res: Response, next: NextFunction): void;
  unlock(candidatePin: string, clientIp: string): { ok: true; cookie: string } | { ok: false; rateLimited: boolean };
}

const LOCAL_HOST_RE = /^(127\.0\.0\.1|localhost)(:\d+)?$/i;
const MDNS_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.local$/i;
const PIN_COOKIE_NAME = 'mychess_pin';
const MAX_ACTIVE_TOKENS = 64;
const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 60_000;

/** Extrait le nom d'hôte normalisé (sans port ni crochets IPv6) d'un en-tête Host. */
export function extractHostname(hostHeader: string | undefined): string | null {
  if (!hostHeader) return null;
  const trimmed = hostHeader.trim();
  if (!trimmed || /[\s/@\\]/.test(trimmed)) return null;

  if (trimmed.startsWith('[')) {
    const closeIdx = trimmed.indexOf(']');
    if (closeIdx <= 1) return null;
    const ipv6 = trimmed.slice(1, closeIdx).toLowerCase();
    const rest = trimmed.slice(closeIdx + 1);
    if (rest && !isValidPortSuffix(rest)) return null;
    return ipv6;
  }

  const colonIdx = trimmed.indexOf(':');
  if (colonIdx >= 0) {
    if (trimmed.indexOf(':', colonIdx + 1) >= 0) return null;
    const host = trimmed.slice(0, colonIdx).toLowerCase();
    const portSuffix = trimmed.slice(colonIdx);
    if (!host || !isValidPortSuffix(portSuffix)) return null;
    return host;
  }

  return trimmed.toLowerCase();
}

function isValidPortSuffix(suffix: string): boolean {
  if (!/^:\d{1,5}$/.test(suffix)) return false;
  const port = Number(suffix.slice(1));
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

/** Retourne vrai pour les adresses IPv4 loopback (127/8) et privées RFC 1918 (10/8, 172.16/12, 192.168/16). */
export function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return false;
    const n = Number(part);
    if (n < 0 || n > 255) return false;
    octets.push(n);
  }
  const a = octets[0] ?? -1;
  const b = octets[1] ?? -1;
  if (a === 127) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

/** Retourne vrai pour IPv6 loopback (::1), ULA (fc00::/7) ou IPv4 privée mappée (::ffff:a.b.c.d). */
export function isPrivateIpv6(host: string): boolean {
  const lower = host.toLowerCase();
  if (lower === '::1') return true;
  if (lower.startsWith('::ffff:')) {
    return isPrivateIpv4(lower.slice('::ffff:'.length));
  }
  return /^f[cd][0-9a-f]{2}:[0-9a-f:]+$/.test(lower);
}

/** Vérifie si un en-tête Host correspond à localhost, une IP privée LAN, *.local ou un hôte explicitement autorisé. */
export function isPrivateOrLocalHost(hostHeader: string | undefined, allowedHosts: readonly string[] = []): boolean {
  const hostname = extractHostname(hostHeader);
  if (!hostname) return false;
  if (hostname === 'localhost') return true;
  if (isPrivateIpv4(hostname)) return true;
  if (isPrivateIpv6(hostname)) return true;
  if (MDNS_HOST_RE.test(hostname)) return true;
  return allowedHosts.some((allowed) => allowed.toLowerCase() === hostname);
}

/** Anti DNS-rebinding / CSRF strictement local (127.0.0.1 / localhost). */
export function isLocalRequest(host: string | undefined, origin: string | undefined): boolean {
  if (!host || !LOCAL_HOST_RE.test(host)) return false;
  if (!origin) return true;
  try { return LOCAL_HOST_RE.test(new URL(origin).host); } catch { return false; }
}

/** Contrôle Host et Origin selon le mode réseau (local ou lan). */
export function isAllowedRequest(
  host: string | undefined,
  origin: string | undefined,
  opts: { mode: NetworkMode; allowedHosts?: readonly string[] },
): boolean {
  if (opts.mode === 'local') return isLocalRequest(host, origin);
  if (!host || !isPrivateOrLocalHost(host, opts.allowedHosts)) return false;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return parsed.host.toLowerCase() === host.trim().toLowerCase();
  } catch {
    return false;
  }
}

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return part.slice(idx + 1).trim();
  }
  return null;
}

/** Génère un code PIN aléatoire à 6 chiffres. */
export function generateRandomPin(): string {
  return String(crypto.randomInt(100_000, 1_000_000));
}

/** Liste les adresses IPv4 LAN non-loopback disponibles sur la machine hôte. */
export function listLanAddresses(): string[] {
  const out: string[] = [];
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal && entry.address) {
        out.push(entry.address);
      }
    }
  }
  return Array.from(new Set(out));
}

export function createNetworkGuard(options: NetworkGuardOptions = {}): NetworkGuard {
  const mode: NetworkMode = options.mode ?? 'local';
  const allowedHosts = (options.allowedHosts ?? [])
    .map((h) => extractHostname(h))
    .filter((h): h is string => Boolean(h));
  const expectedPin = options.pin?.trim() ? options.pin.trim() : null;
  const expectedPinHash = expectedPin ? sha256(expectedPin) : null;
  const activeTokens = new Set<string>();
  const failures = new Map<string, { count: number; blockedUntil: number }>();

  const checkHost = (host: string | undefined, origin: string | undefined): boolean =>
    isAllowedRequest(host, origin, { mode, allowedHosts });

  const isAuthenticated = (cookieHeader: string | undefined): boolean => {
    if (!expectedPinHash) return true;
    const token = parseCookie(cookieHeader, PIN_COOKIE_NAME);
    return Boolean(token && activeTokens.has(token));
  };

  const verifyWsHeaders = (headers: { host?: string; origin?: string; cookie?: string }): boolean =>
    checkHost(headers.host, headers.origin) && isAuthenticated(headers.cookie);

  const hostMiddleware = (req: Request, res: Response, next: NextFunction): void => {
    if (!checkHost(req.headers.host, req.headers.origin)) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    next();
  };

  const pinMiddleware = (req: Request, res: Response, next: NextFunction): void => {
    if (!expectedPinHash) {
      next();
      return;
    }
    if (req.path === '/auth/status' || req.path === '/auth/unlock') {
      next();
      return;
    }
    if (!isAuthenticated(req.headers.cookie)) {
      res.status(401).json({ error: 'pin_required' });
      return;
    }
    next();
  };

  const unlock = (candidatePin: string, clientIp: string): { ok: true; cookie: string } | { ok: false; rateLimited: boolean } => {
    if (!expectedPinHash) {
      return { ok: true, cookie: '' };
    }
    const now = Date.now();
    const key = clientIp || 'unknown';
    const state = failures.get(key);
    if (state && state.blockedUntil > now) {
      return { ok: false, rateLimited: true };
    }
    const candidateHash = sha256(candidatePin.trim());
    const match = crypto.timingSafeEqual(expectedPinHash, candidateHash);
    if (!match) {
      const nextCount = (state && state.blockedUntil <= now ? state.count : 0) + 1;
      const blockedUntil = nextCount >= MAX_PIN_ATTEMPTS ? now + PIN_LOCKOUT_MS : 0;
      failures.set(key, { count: nextCount >= MAX_PIN_ATTEMPTS ? 0 : nextCount, blockedUntil });
      return { ok: false, rateLimited: blockedUntil > now };
    }
    failures.delete(key);
    const token = crypto.randomBytes(32).toString('hex');
    if (activeTokens.size >= MAX_ACTIVE_TOKENS) {
      const oldest = activeTokens.values().next().value;
      if (oldest) activeTokens.delete(oldest);
    }
    activeTokens.add(token);
    return { ok: true, cookie: `${PIN_COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/` };
  };

  return {
    mode,
    pinRequired: Boolean(expectedPinHash),
    allowedHosts,
    checkHost,
    isAuthenticated,
    verifyWsHeaders,
    hostMiddleware,
    pinMiddleware,
    unlock,
  };
}
