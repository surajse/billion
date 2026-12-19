import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanUrl } from '../core/scanner.mjs';
import { createCheckoutSession, isDodoConfigured, verifyDodoWebhookSignature, validateLicenseKey } from './dodo.mjs';
import { createStore } from './store.mjs';

const store = createStore();

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', '..', 'public');
const PORT = Number(process.env.PORT || 3000);
const RATE_LIMIT = Number(process.env.SCAN_RATE_LIMIT_PER_MIN || 15);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon'
};

// Simple in-memory rate limiter suitable for single-process Hostinger Business hosting
const rateBuckets = new Map();
function checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 60_000;
  const entry = rateBuckets.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  rateBuckets.set(ip, entry);
  return entry.count <= RATE_LIMIT;
}

// Keep map bounded
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateBuckets.entries()) {
    if (now > entry.resetAt) rateBuckets.delete(ip);
  }
}, 5 * 60_000).unref();

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function readRawBody(req, limitBytes = 256_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET';
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  try {
    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'aitrafficgravity',
        dodoConfigured: isDodoConfigured(),
        timestamp: new Date().toISOString()
      });
    }

    // Live AI Traffic Gravity URL scan
    if (method === 'POST' && pathname === '/api/scan') {
      const ip = getClientIp(req);
      if (!checkRateLimit(ip)) {
        return sendJson(res, 429, { error: 'Rate limit exceeded. Please wait a minute and try again.' });
      }
      const raw = await readRawBody(req);
      const body = raw ? JSON.parse(raw) : {};
      if (!body.url || typeof body.url !== 'string') {
        return sendJson(res, 400, { error: 'Please provide a valid URL in JSON field "url".' });
      }
      const report = await scanUrl(body.url, { allowPrivate: false });
      await store.recordScan(report);
      return sendJson(res, 200, report);
    }

    // Dodo Payments checkout creation
    if (method === 'POST' && pathname === '/api/checkout') {
      const raw = await readRawBody(req);
      const body = raw ? JSON.parse(raw) : {};
      const result = await createCheckoutSession({
        plan: String(body.plan || ''),
        customerEmail: typeof body.email === 'string' ? body.email.trim() : undefined,
        returnUrl: `${process.env.APP_URL || reqUrl.origin}/?checkout=success`
      });
      return sendJson(res, result.configured ? 200 : 202, result);
    }

    // Dodo Payments webhook receiver (signature verified)
    if (method === 'POST' && pathname === '/api/webhooks/dodo') {
      const rawBody = await readRawBody(req, 512_000);
      const secret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET || '';
      const valid = verifyDodoWebhookSignature({ rawBody, headers: req.headers, secret });
      if (!valid) {
        return sendJson(res, 401, { error: 'Invalid webhook signature.' });
      }
      const event = JSON.parse(rawBody);
      const webhookId = String(req.headers['webhook-id'] || '');
      if (webhookId && await store.hasProcessedWebhook(webhookId)) {
        return sendJson(res, 200, { received: true, duplicate: true });
      }
      if (webhookId) {
        await store.markWebhookProcessed(webhookId, event.type || 'unknown');
      }
      await store.upsertUserPlanFromWebhook(event);
      console.log(`[Dodo Webhook] verified event: ${event.type || 'unknown'}`);
      return sendJson(res, 200, { received: true });
    }

    // Dodo Payments license key validation proxy
    if (method === 'POST' && pathname === '/api/license/validate') {
      const ip = getClientIp(req);
      if (!checkRateLimit(ip)) {
        return sendJson(res, 429, { error: 'Rate limit exceeded. Please wait a minute and try again.' });
      }
      const raw = await readRawBody(req, 16_000);
      const body = raw ? JSON.parse(raw) : {};
      const result = await validateLicenseKey({
        licenseKey: body.licenseKey,
        instanceName: body.instanceName
      });
      return sendJson(res, result.configured ? 200 : 202, result);
    }

    // Viral SVG Gravity Score badge for GitHub READMEs (reads cached scan only)
    if (method === 'GET' && pathname === '/api/badge.svg') {
      const host = String(reqUrl.searchParams.get('host') || '').trim().toLowerCase().replace(/[^a-z0-9.-]/g, '');
      const latest = host ? await store.getLatestScoreByHost(host) : null;
      const label = 'AI Traffic Gravity';
      const value = latest ? `${latest.score}/100 (${latest.grade})` : 'unscanned';
      const color = !latest ? '#64748b' : latest.score >= 80 ? '#10b981' : latest.score >= 60 ? '#f59e0b' : '#ef4444';
      const safeValue = value.replace(/[&<>"]/g, '');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="218" height="20" role="img" aria-label="${label}: ${safeValue}">
  <linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
  <clipPath id="r"><rect width="218" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="122" height="20" fill="#1e293b"/>
    <rect x="122" width="96" height="20" fill="${color}"/>
    <rect width="218" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="61" y="14">${label}</text>
    <text x="170" y="14">${safeValue}</text>
  </g>
</svg>`;
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(svg);
      return;
    }

    // Register a site and issue a 24-char site_key for isolated attribution
    if (method === 'POST' && pathname === '/api/sites') {
      const ip = getClientIp(req);
      if (!checkRateLimit(ip)) {
        return sendJson(res, 429, { error: 'Rate limit exceeded. Please wait a minute and try again.' });
      }
      const raw = await readRawBody(req, 16_000);
      const body = raw ? JSON.parse(raw) : {};
      const site = await store.registerSite(body.hostname);
      return sendJson(res, 201, site);
    }

    // Live dashboard summary (scoped by siteKey, defaulting to "default")
    if (method === 'GET' && pathname === '/api/dashboard') {
      const siteKey = reqUrl.searchParams.get('siteKey') || 'default';
      const summary = await store.getDashboardSummary({ siteKey });
      return sendJson(res, 200, summary);
    }

    // Lightweight open-source attribution collector
    if (method === 'POST' && pathname === '/api/collect') {
      const raw = await readRawBody(req, 16_000);
      if (raw) {
        const evt = JSON.parse(raw);
        await store.recordEvent(evt);
      }
      res.writeHead(204);
      res.end();
      return;
    }

    // Serve static files from /public
    if (method === 'GET' || method === 'HEAD') {
      const safePath = normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.(\/|\\|$))+/, '');
      const fullPath = join(PUBLIC_DIR, safePath);
      if (!fullPath.startsWith(PUBLIC_DIR)) {
        return sendJson(res, 403, { error: 'Forbidden' });
      }
      try {
        const fileData = await readFile(fullPath);
        const ext = extname(fullPath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff'
        });
        res.end(method === 'HEAD' ? undefined : fileData);
        return;
      } catch {
        // Fallback to index.html for SPA-like paths without extensions
        if (!extname(safePath)) {
          const indexData = await readFile(join(PUBLIC_DIR, 'index.html'));
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(indexData);
          return;
        }
        return sendJson(res, 404, { error: 'Not found' });
      }
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error(`[Server Error] ${pathname}:`, err.message);
    return sendJson(res, 400, { error: err.message || 'Unexpected server error' });
  }
});

server.listen(PORT, () => {
  console.log(`AI Traffic Gravity running at http://localhost:${PORT}`);
  console.log(`Dodo Payments configured: ${isDodoConfigured() ? 'YES' : 'NO (preview mode)'}`);
});
