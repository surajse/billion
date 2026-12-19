import { lookup } from 'node:dns/promises';
import { evaluateAiBots } from './robots.mjs';
import { parseHtmlMetadata } from './html-parser.mjs';
import { generateLlmsTxt, generateJsonLdSnippet } from './llms-gen.mjs';

export function normalizeUrl(input) {
  let raw = String(input || '').trim();
  if (!raw) throw new Error('Please provide a valid URL (e.g., https://example.com).');
  if (!/^https?:\/\//i.test(raw)) {
    raw = `https://${raw}`;
  }
  const parsed = new URL(raw);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  return parsed;
}

export function isPrivateHostname(hostname = '') {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  // Block private IPv4 ranges
  if (isPrivateIp(lower)) return true;

  return false;
}

export function isPrivateIp(ip = '') {
  const lower = String(ip).trim().toLowerCase();
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
    return true;
  }
  if (lower.startsWith('::ffff:')) {
    return isPrivateIp(lower.slice(7));
  }

  return false;
}

async function assertPublicDns(hostname) {
  const records = await lookup(hostname, { all: true });
  for (const rec of records) {
    if (isPrivateIp(rec.address)) {
      throw new Error(`Resolved address for ${hostname} is private and blocked for security.`);
    }
  }
}

async function safeFetchText(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'AITrafficGravityBot/0.1 (+https://aitrafficgravity.com)'
      }
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      contentType: res.headers.get('content-type') || '',
      text: text.slice(0, 500_000)
    };
  } catch (err) {
    return { ok: false, status: 0, contentType: '', text: '', error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

export function scoreGravity({ meta, robots, llmsFound, llmsText, pageStatus }) {
  const checks = [];
  const fixes = [];

  // 1. Reachability & SSR Content (20 pts)
  let reachScore = 0;
  if (pageStatus >= 200 && pageStatus < 400) reachScore += 10;
  if (meta.wordCount >= 180) {
    reachScore += 10;
  } else if (meta.wordCount >= 60) {
    reachScore += 5;
    fixes.push({
      priority: 'medium',
      title: 'Thin server-rendered text detected',
      detail: `Only ~${meta.wordCount} visible words found in initial HTML. Many AI crawlers do not execute heavy JavaScript—ensure core copy is SSR/static.`
    });
  } else {
    fixes.push({
      priority: 'high',
      title: 'Possible client-side SPA shell blocking AI bots',
      detail: `Only ~${meta.wordCount} visible words in raw HTML. Use SSR, SSG, or clean Markdown mirrors so LLMs can read your page.`
    });
  }
  checks.push({ id: 'ssr-content', label: 'SSR Content Density', score: reachScore, max: 20, detail: `${meta.wordCount} words in raw HTML` });

  // 2. AI Crawler Access (25 pts)
  const citationBots = robots.bots.filter((b) => b.role === 'citation');
  const allowedCitations = citationBots.filter((b) => b.allowed).length;
  const botScore = Math.round((allowedCitations / Math.max(citationBots.length, 1)) * 20) + (robots.sitemaps.length > 0 ? 5 : 0);
  if (allowedCitations < citationBots.length) {
    const blocked = citationBots.filter((b) => !b.allowed).map((b) => b.name).join(', ');
    fixes.push({
      priority: 'high',
      title: 'AI citation bots are blocked in robots.txt',
      detail: `Blocked bots: ${blocked}. Allowing citation bots (OAI-SearchBot, ClaudeBot, PerplexityBot) lets AI engines link back to your site.`
    });
  }
  if (robots.sitemaps.length === 0) {
    fixes.push({
      priority: 'low',
      title: 'Add a Sitemap line to robots.txt',
      detail: 'Declare Sitemap: https://yourdomain.com/sitemap.xml so crawlers discover your high-intent pages faster.'
    });
  }
  checks.push({
    id: 'ai-bots',
    label: 'AI Citation Bot Access',
    score: botScore,
    max: 25,
    detail: `${allowedCitations}/${citationBots.length} citation bots allowed`
  });

  // 3. llms.txt Readiness (20 pts)
  let llmsScore = 0;
  if (llmsFound && llmsText.trim().length > 40) {
    llmsScore = 15;
    if (/^#\s+.+/m.test(llmsText) && /\[.+\]\(https?:\/\/.+\)/.test(llmsText)) {
      llmsScore = 20;
    } else {
      fixes.push({
        priority: 'medium',
        title: 'Enhance your existing /llms.txt formatting',
        detail: 'Add a clear # H1 title, a concise > blockquote summary, and Markdown links to your top pages.'
      });
    }
  } else {
    fixes.push({
      priority: 'high',
      title: 'Missing /llms.txt file',
      detail: 'Publish the generated /llms.txt at your domain root so AI agents get a clean, structured summary of your product and key pages.'
    });
  }
  checks.push({
    id: 'llms-txt',
    label: 'llms.txt Standard',
    score: llmsScore,
    max: 20,
    detail: llmsFound ? 'Found at /llms.txt' : 'Not found'
  });

  // 4. Structured Data / JSON-LD (15 pts)
  let schemaScore = 0;
  if (meta.jsonLdCount >= 1) {
    schemaScore = 15;
  } else {
    fixes.push({
      priority: 'medium',
      title: 'Add JSON-LD entity schema',
      detail: 'Include SoftwareApplication, Organization, Product, or FAQPage schema so answer engines understand your entity unambiguously.'
    });
  }
  if (meta.invalidJsonLdCount > 0) {
    schemaScore = Math.max(0, schemaScore - 5);
    fixes.push({
      priority: 'medium',
      title: 'Fix invalid JSON-LD block',
      detail: `${meta.invalidJsonLdCount} JSON-LD script block(s) failed JSON parsing.`
    });
  }
  checks.push({
    id: 'json-ld',
    label: 'JSON-LD Entity Schema',
    score: schemaScore,
    max: 15,
    detail: meta.schemaTypes.length ? meta.schemaTypes.join(', ') : 'No valid schema found'
  });

  // 5. Semantic & Citation Metadata (20 pts)
  let metaScore = 0;
  if (meta.hasTitle) metaScore += 5;
  if (meta.hasDescription) metaScore += 5;
  if (meta.canonical) metaScore += 5;
  if (meta.h1Count === 1 && meta.hasSemanticMain) {
    metaScore += 5;
  } else if (meta.h1Count >= 1 || meta.hasSemanticMain) {
    metaScore += 3;
  }
  if (!meta.hasDescription) {
    fixes.push({
      priority: 'medium',
      title: 'Add a concise meta description',
      detail: 'LLMs often use meta descriptions as anchor summaries when comparing options.'
    });
  }
  if (!meta.canonical) {
    fixes.push({
      priority: 'low',
      title: 'Add a rel="canonical" link tag',
      detail: 'Prevents duplicate-URL citation splitting across query parameters and mirrors.'
    });
  }
  checks.push({
    id: 'metadata',
    label: 'Semantic & Citation Meta',
    score: metaScore,
    max: 20,
    detail: `Title:${meta.hasTitle ? 'Y' : 'N'} Desc:${meta.hasDescription ? 'Y' : 'N'} H1:${meta.h1Count}`
  });

  const totalScore = Math.min(100, checks.reduce((sum, c) => sum + c.score, 0));
  const grade =
    totalScore >= 90 ? 'A' :
    totalScore >= 80 ? 'B' :
    totalScore >= 65 ? 'C' :
    totalScore >= 50 ? 'D' : 'F';

  return { score: totalScore, grade, checks, fixes };
}

/**
 * Runs a full AI Traffic Gravity scan on a public URL.
 * @param {string} rawUrl
 * @param {{ allowPrivate?: boolean }} options
 */
export async function scanUrl(rawUrl, options = {}) {
  const parsed = normalizeUrl(rawUrl);
  if (!options.allowPrivate && isPrivateHostname(parsed.hostname)) {
    throw new Error('Scanning localhost or private network addresses is blocked for security.');
  }
  if (!options.allowPrivate) {
    await assertPublicDns(parsed.hostname);
  }

  const origin = parsed.origin;
  const [pageRes, robotsRes, llmsRes] = await Promise.all([
    safeFetchText(parsed.href),
    safeFetchText(`${origin}/robots.txt`),
    safeFetchText(`${origin}/llms.txt`)
  ]);

  if (!pageRes.ok && pageRes.status === 0) {
    throw new Error(`Could not fetch ${parsed.href}: ${pageRes.error || 'network error'}`);
  }

  const meta = parseHtmlMetadata(pageRes.text, parsed.href);
  const robots = evaluateAiBots(robotsRes.text, robotsRes.ok && robotsRes.status === 200);
  const llmsFound = llmsRes.ok && llmsRes.status === 200 && !llmsRes.contentType.includes('text/html');
  const scoring = scoreGravity({
    meta,
    robots,
    llmsFound,
    llmsText: llmsFound ? llmsRes.text : '',
    pageStatus: pageRes.status
  });

  const generatedLlmsTxt = generateLlmsTxt(meta, parsed.href);
  const generatedJsonLd = generateJsonLdSnippet(meta, parsed.href);

  return {
    url: parsed.href,
    hostname: parsed.hostname,
    scannedAt: new Date().toISOString(),
    httpStatus: pageRes.status,
    ...scoring,
    robots,
    llmsTxt: {
      found: llmsFound,
      existingPreview: llmsFound ? llmsRes.text.slice(0, 1500) : '',
      generated: generatedLlmsTxt
    },
    generatedJsonLd,
    meta: {
      title: meta.title,
      description: meta.description,
      canonical: meta.canonical,
      wordCount: meta.wordCount,
      h1Count: meta.h1Count,
      schemaTypes: meta.schemaTypes,
      linkCount: meta.internalLinks.length
    }
  };
}
