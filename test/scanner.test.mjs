import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { evaluateAiBots } from '../src/core/robots.mjs';
import { parseHtmlMetadata } from '../src/core/html-parser.mjs';
import { generateLlmsTxt, generateJsonLdSnippet, generateMarkdownMirror } from '../src/core/llms-gen.mjs';
import { scoreGravity, isPrivateHostname, isPrivateIp } from '../src/core/scanner.mjs';
import { verifyDodoWebhookSignature, validateLicenseKey, reportDodoUsageEvent } from '../src/server/dodo.mjs';
import { createStore } from '../src/server/store.mjs';
import { createSessionToken, verifySessionToken, buildSessionCookie } from '../src/server/auth.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('evaluateAiBots detects blocked citation bot vs allowed bot', () => {
  const robotsTxt = `
User-agent: GPTBot
Disallow: /

User-agent: OAI-SearchBot
Allow: /

Sitemap: https://example.com/sitemap.xml
`;
  const res = evaluateAiBots(robotsTxt, true);
  assert.equal(res.found, true);
  assert.deepEqual(res.sitemaps, ['https://example.com/sitemap.xml']);
  assert.equal(res.bots.find((b) => b.name === 'GPTBot')?.allowed, false);
  assert.equal(res.bots.find((b) => b.name === 'OAI-SearchBot')?.allowed, true);
  assert.equal(res.bots.find((b) => b.name === 'ClaudeBot')?.allowed, true);
});

test('parseHtmlMetadata extracts title, description, JSON-LD, headings, and internal links', () => {
  const html = `
<!doctype html>
<html>
<head>
  <title>Gravity Demo</title>
  <meta name="description" content="Pull high-intent AI traffic." />
  <link rel="canonical" href="https://example.com/" />
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"Gravity"}</script>
</head>
<body>
  <main>
    <h1>AI Traffic Gravity</h1>
    <h2>How It Works</h2>
    <p>${'word '.repeat(200)}</p>
    <a href="/pricing">Pricing</a>
    <a href="https://other.com/out">External</a>
  </main>
</body>
</html>`;
  const meta = parseHtmlMetadata(html, 'https://example.com/');
  assert.equal(meta.title, 'Gravity Demo');
  assert.equal(meta.description, 'Pull high-intent AI traffic.');
  assert.equal(meta.canonical, 'https://example.com/');
  assert.equal(meta.jsonLdCount, 1);
  assert.deepEqual(meta.schemaTypes, ['SoftwareApplication']);
  assert.equal(meta.h1Count, 1);
  assert.equal(meta.hasSemanticMain, true);
  assert.ok(meta.wordCount >= 180);
  assert.equal(meta.internalLinks.length, 1);
  assert.equal(meta.internalLinks[0].url, 'https://example.com/pricing');
});

test('generateLlmsTxt produces valid Markdown header and links', () => {
  const out = generateLlmsTxt(
    {
      title: 'Acme AI',
      description: 'Fast AI developer tools.',
      internalLinks: [{ text: 'Docs', url: 'https://acme.test/docs' }],
      headings: [{ level: 'h2', text: 'Quickstart' }]
    },
    'https://acme.test'
  );
  assert.match(out, /^# Acme AI/m);
  assert.match(out, /^> Fast AI developer tools\./m);
  assert.match(out, /\[Docs\]\(https:\/\/acme\.test\/docs\)/);
  assert.match(out, /## Core Topics/);
});

test('scoreGravity awards high grade for well-optimized site', () => {
  const robots = evaluateAiBots('Sitemap: https://example.com/sitemap.xml\nUser-agent: *\nAllow: /', true);
  const meta = {
    wordCount: 350,
    jsonLdCount: 1,
    invalidJsonLdCount: 0,
    schemaTypes: ['Organization'],
    hasTitle: true,
    hasDescription: true,
    canonical: 'https://example.com/',
    h1Count: 1,
    hasSemanticMain: true
  };
  const llmsText = '# Example\n\n> Summary\n\n- [Docs](https://example.com/docs)\n';
  const result = scoreGravity({ meta, robots, llmsFound: true, llmsText, pageStatus: 200 });
  assert.equal(result.score, 100);
  assert.equal(result.grade, 'A');
  assert.equal(result.fixes.length, 0);
});

test('isPrivateHostname blocks SSRF targets', () => {
  assert.equal(isPrivateHostname('localhost'), true);
  assert.equal(isPrivateHostname('127.0.0.1'), true);
  assert.equal(isPrivateHostname('10.0.0.5'), true);
  assert.equal(isPrivateHostname('192.168.1.10'), true);
  assert.equal(isPrivateHostname('169.254.169.254'), true);
  assert.equal(isPrivateHostname('aitrafficgravity.com'), false);
});

test('verifyDodoWebhookSignature validates HMAC-SHA256 signature and rejects tampering', () => {
  const secretRaw = crypto.randomBytes(24).toString('base64');
  const secret = `whsec_${secretRaw}`;
  const rawBody = JSON.stringify({ type: 'subscription.active', data: { id: 'sub_123' } });
  const webhookId = 'msg_123';
  const webhookTimestamp = '1760000000';
  const sig = crypto
    .createHmac('sha256', Buffer.from(secretRaw, 'base64'))
    .update(`${webhookId}.${webhookTimestamp}.${rawBody}`)
    .digest('base64');

  assert.equal(
    verifyDodoWebhookSignature({
      rawBody,
      secret,
      headers: {
        'webhook-id': webhookId,
        'webhook-timestamp': webhookTimestamp,
        'webhook-signature': `v1,${sig}`
      }
    }),
    true
  );

  assert.equal(
    verifyDodoWebhookSignature({
      rawBody: rawBody + 'tampered',
      secret,
      headers: {
        'webhook-id': webhookId,
        'webhook-timestamp': webhookTimestamp,
        'webhook-signature': `v1,${sig}`
      }
    }),
    false
  );
});

test('createStore persists events, scans, and webhook idempotency', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atg-store-'));
  try {
    const storePath = join(dir, 'store.json');
    const store = createStore(storePath);

    await store.recordEvent({ e: 'chatgpt', t: 'ai_referral', p: '/docs', r: 'https://chatgpt.com/' });
    await store.recordEvent({ e: 'unknown', t: 'possible_dark_ai', p: '/pricing' });
    await store.recordScan({ url: 'https://example.com', hostname: 'example.com', score: 88, grade: 'B' });

    assert.equal(await store.hasProcessedWebhook('msg_1'), false);
    await store.markWebhookProcessed('msg_1', 'subscription.active');
    assert.equal(await store.hasProcessedWebhook('msg_1'), true);

    const summary = await store.getDashboardSummary();
    assert.equal(summary.totals.totalEvents, 2);
    assert.equal(summary.totals.aiReferrals, 1);
    assert.equal(summary.totals.possibleDarkAi, 1);
    assert.equal(summary.totals.totalScans, 1);
    assert.equal(summary.engines.chatgpt, 1);
    assert.equal(summary.recentScans[0].hostname, 'example.com');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('isPrivateIp blocks IPv4 private, CGNAT, and IPv6 loopback/link-local ranges', () => {
  assert.equal(isPrivateIp('127.0.0.1'), true);
  assert.equal(isPrivateIp('10.20.30.40'), true);
  assert.equal(isPrivateIp('172.16.0.1'), true);
  assert.equal(isPrivateIp('192.168.0.1'), true);
  assert.equal(isPrivateIp('169.254.169.254'), true);
  assert.equal(isPrivateIp('100.64.0.1'), true);
  assert.equal(isPrivateIp('::1'), true);
  assert.equal(isPrivateIp('fe80::1'), true);
  assert.equal(isPrivateIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateIp('93.184.216.34'), false);
});

test('generateJsonLdSnippet returns valid embedded JSON-LD script block', () => {
  const snippet = generateJsonLdSnippet(
    { title: 'AI Traffic Gravity', description: 'Open-source GEO scanner.' },
    'https://aitrafficgravity.com'
  );
  assert.match(snippet, /<script type="application\/ld\+json">/);
  const jsonText = snippet
    .replace('<script type="application/ld+json">', '')
    .replace('</script>', '')
    .trim();
  const parsed = JSON.parse(jsonText);
  assert.equal(parsed['@type'], 'SoftwareApplication');
  assert.equal(parsed.name, 'AI Traffic Gravity');
  assert.equal(parsed.url, 'https://aitrafficgravity.com');
});

test('validateLicenseKey returns preview mode when unconfigured', async () => {
  const prev = process.env.DODO_PAYMENTS_API_KEY;
  delete process.env.DODO_PAYMENTS_API_KEY;
  try {
    const res = await validateLicenseKey({ licenseKey: 'test-key-123' });
    assert.equal(res.configured, false);
    assert.equal(res.valid, false);
  } finally {
    if (prev !== undefined) process.env.DODO_PAYMENTS_API_KEY = prev;
  }
});

test('getLatestScoreByHost returns most recent matching scan', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atg-badge-'));
  try {
    const store = createStore(join(dir, 'store.json'));
    await store.recordScan({ url: 'https://aitrafficgravity.com', hostname: 'aitrafficgravity.com', score: 92, grade: 'A' });
    const latest = await store.getLatestScoreByHost('aitrafficgravity.com');
    assert.equal(latest?.score, 92);
    assert.equal(await store.getLatestScoreByHost('missing.example'), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('STORAGE_DRIVER switches to mysql/supabase stubs with actionable setup errors', async () => {
  const prev = process.env.STORAGE_DRIVER;
  try {
    process.env.STORAGE_DRIVER = 'mysql';
    const mysqlStore = createStore();
    assert.equal(mysqlStore.driver, 'mysql');
    await assert.rejects(() => mysqlStore.getDashboardSummary(), /MYSQL_URL|sql\/schema\.sql/);

    process.env.STORAGE_DRIVER = 'supabase';
    const supaStore = createStore();
    assert.equal(supaStore.driver, 'supabase');
    await assert.rejects(() => supaStore.getDashboardSummary(), /SUPABASE_URL/);
  } finally {
    if (prev === undefined) delete process.env.STORAGE_DRIVER;
    else process.env.STORAGE_DRIVER = prev;
  }
});

test('registerSite issues 24-char site_key and isolates dashboard events per tenant', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atg-tenant-'));
  try {
    const store = createStore(join(dir, 'store.json'));
    const siteA = await store.registerSite('alpha.example');
    const siteB = await store.registerSite('beta.example');
    assert.equal(siteA.siteKey.length, 24);
    assert.notEqual(siteA.siteKey, siteB.siteKey);

    await store.recordEvent({ k: siteA.siteKey, e: 'chatgpt', t: 'ai_referral', p: '/a' });
    await store.recordEvent({ k: siteB.siteKey, e: 'claude', t: 'ai_referral', p: '/b' });

    const dashA = await store.getDashboardSummary({ siteKey: siteA.siteKey });
    const dashB = await store.getDashboardSummary({ siteKey: siteB.siteKey });
    assert.equal(dashA.totals.totalEvents, 1);
    assert.equal(dashA.engines.chatgpt, 1);
    assert.equal(dashA.engines.claude, undefined);
    assert.equal(dashB.totals.totalEvents, 1);
    assert.equal(dashB.engines.claude, 1);
    assert.equal(dashB.engines.chatgpt, undefined);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('auth session tokens verify valid claims, reject tampered/expired tokens, and fail closed without secret', () => {
  const secret = 'super-secret-test-key-123456';
  const token = createSessionToken({ userId: 'u_1', plan: 'pro' }, secret, 60);
  const claims = verifySessionToken(token, secret);
  assert.equal(claims?.userId, 'u_1');
  assert.equal(claims?.plan, 'pro');

  // Tampered token
  assert.equal(verifySessionToken(`${token}x`, secret), null);
  // Missing secret fails closed
  assert.equal(verifySessionToken(token, ''), null);
  // Expired token
  const expired = createSessionToken({ userId: 'u_2' }, secret, -5);
  assert.equal(verifySessionToken(expired, secret), null);

  const cookie = buildSessionCookie(token, { secure: true, maxAge: 3600 });
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
});

test('upsertUserPlanFromWebhook handles subscription lifecycle upgrades and cancellations', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atg-dodo-'));
  try {
    const store = createStore(join(dir, 'store.json'));
    const activated = await store.upsertUserPlanFromWebhook({
      type: 'subscription.active',
      data: { customer: { email: 'founder@example.com' }, metadata: { plan: 'agency' } }
    });
    assert.equal(activated.plan, 'agency');
    assert.equal(activated.subscriptionStatus, 'active');
    assert.equal(activated.creditsBalance, 2000);

    const cancelled = await store.upsertUserPlanFromWebhook({
      type: 'subscription.cancelled',
      data: { customer: { email: 'founder@example.com' } }
    });
    assert.equal(cancelled.plan, 'free');
    assert.equal(cancelled.subscriptionStatus, 'cancelled');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('consumeCredits deducts allowance, blocks on exhaustion, and reportDodoUsageEvent previews cleanly', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atg-credits-'));
  const prev = process.env.DODO_PAYMENTS_API_KEY;
  delete process.env.DODO_PAYMENTS_API_KEY;
  try {
    const store = createStore(join(dir, 'store.json'));
    const first = await store.consumeCredits('indie@example.com', 90);
    assert.equal(first.allowed, true);
    assert.equal(first.remaining, 10);
    assert.equal(first.overage, false);

    const exhausted = await store.consumeCredits('indie@example.com', 20);
    assert.equal(exhausted.allowed, false);
    assert.equal(exhausted.overage, true);
    assert.equal(exhausted.remaining, 10);

    const usage = await reportDodoUsageEvent({ customerId: 'cus_123', eventName: 'gravity_scan' });
    assert.equal(usage.configured, false);
    assert.equal(usage.reported, false);
  } finally {
    if (prev !== undefined) process.env.DODO_PAYMENTS_API_KEY = prev;
    await rm(dir, { recursive: true, force: true });
  }
});

test('generateMarkdownMirror converts scanned metadata into clean Markdown', () => {
  const md = generateMarkdownMirror(
    {
      title: 'Docs Home',
      description: 'Fast AI docs.',
      excerpt: 'Welcome to the docs.',
      headings: [{ level: 'h1', text: 'Intro' }, { level: 'h2', text: 'Install' }],
      internalLinks: [{ text: 'API', url: 'https://example.com/api' }]
    },
    'https://example.com/docs'
  );
  assert.match(md, /^# Docs Home/m);
  assert.match(md, /^> Fast AI docs\./m);
  assert.match(md, /## Install/);
  assert.match(md, /\[API\]\(https:\/\/example\.com\/api\)/);
});
