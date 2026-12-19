import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'atg_session';

function base64UrlEncode(input) {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input) {
  const padded = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function sign(payloadB64, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Creates an HMAC-SHA256 signed stateless session token.
 * Fails closed if SESSION_SECRET is unset.
 */
export function createSessionToken(claims, secret = process.env.SESSION_SECRET, ttlSeconds = 7 * 86400) {
  if (!secret || secret.length < 16) {
    throw new Error('SESSION_SECRET must be set (minimum 16 characters) to create session tokens.');
  }
  const payload = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(payloadB64, secret);
  return `${payloadB64}.${signature}`;
}

/**
 * Verifies an HMAC-SHA256 session token using constant-time comparison.
 * Returns decoded claims or null if missing, invalid, expired, or secret unset.
 */
export function verifySessionToken(token, secret = process.env.SESSION_SECRET) {
  if (!secret || secret.length < 16 || !token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, sig] = parts;
  const expected = sign(payloadB64, secret);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function buildSessionCookie(token, { secure = process.env.NODE_ENV === 'production', maxAge = 7 * 86400 } = {}) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function getSessionFromRequest(req, secret = process.env.SESSION_SECRET) {
  const rawCookie = req.headers?.cookie || '';
  if (!rawCookie) return null;
  const match = rawCookie.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!match) return null;
  const token = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
  return verifySessionToken(token, secret);
}
