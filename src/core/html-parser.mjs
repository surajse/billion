function decodeEntities(str = '') {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html = '') {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

function getAttr(tag, attrName) {
  const regex = new RegExp(`${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = tag.match(regex);
  return decodeEntities(match?.[1] || match?.[2] || match?.[3] || '');
}

/**
 * Lightweight zero-dependency HTML analyzer for AI citation readiness.
 * @param {string} html
 * @param {string} baseUrl
 */
export function parseHtmlMetadata(html = '', baseUrl = '') {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1]) : '';

  let description = '';
  let ogTitle = '';
  let ogDescription = '';
  let canonical = '';

  const metaTags = html.match(/<meta\s+[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const name = getAttr(tag, 'name').toLowerCase();
    const property = getAttr(tag, 'property').toLowerCase();
    const content = getAttr(tag, 'content');
    if (!content) continue;

    if (name === 'description' && !description) description = content;
    if (property === 'og:title' && !ogTitle) ogTitle = content;
    if (property === 'og:description' && !ogDescription) ogDescription = content;
  }

  const linkTags = html.match(/<link\s+[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const rel = getAttr(tag, 'rel').toLowerCase();
    if (rel === 'canonical' && !canonical) {
      canonical = getAttr(tag, 'href');
    }
  }

  const jsonLdBlocks = [];
  const jsonLdRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch;
  while ((ldMatch = jsonLdRegex.exec(html)) !== null) {
    const raw = ldMatch[1].trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      jsonLdBlocks.push(parsed);
    } catch {
      jsonLdBlocks.push({ _invalidJson: true });
    }
  }

  const schemaTypes = new Set();
  const collectTypes = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(collectTypes);
      return;
    }
    if (node['@type']) {
      if (Array.isArray(node['@type'])) {
        node['@type'].forEach((t) => schemaTypes.add(String(t)));
      } else {
        schemaTypes.add(String(node['@type']));
      }
    }
    if (node['@graph']) collectTypes(node['@graph']);
  };
  jsonLdBlocks.forEach(collectTypes);

  const headings = [];
  const headingRegex = /<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/gi;
  let hMatch;
  while ((hMatch = headingRegex.exec(html)) !== null && headings.length < 40) {
    const text = stripTags(hMatch[2]);
    if (text) headings.push({ level: hMatch[1].toLowerCase(), text });
  }

  const internalLinks = new Map();
  let baseOrigin = '';
  try {
    baseOrigin = new URL(baseUrl).origin;
  } catch {
    baseOrigin = '';
  }

  const anchorRegex = /<a\s+([^>]+)>([\s\S]*?)<\/a>/gi;
  let aMatch;
  while ((aMatch = anchorRegex.exec(html)) !== null && internalLinks.size < 20) {
    const href = getAttr(`<a ${aMatch[1]}>`, 'href');
    const text = stripTags(aMatch[2]);
    if (!href || !text || text.length < 2 || text.length > 80) continue;
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) continue;

    try {
      const resolved = new URL(href, baseUrl);
      if (baseOrigin && resolved.origin === baseOrigin && !internalLinks.has(resolved.href)) {
        internalLinks.set(resolved.href, text);
      }
    } catch {
      // Ignore malformed hrefs
    }
  }

  const visibleText = stripTags(html);
  const wordCount = visibleText ? visibleText.split(/\s+/).filter(Boolean).length : 0;

  return {
    title: title || ogTitle,
    description: description || ogDescription,
    hasTitle: Boolean(title || ogTitle),
    hasDescription: Boolean(description || ogDescription),
    canonical,
    jsonLdCount: jsonLdBlocks.filter((b) => !b._invalidJson).length,
    invalidJsonLdCount: jsonLdBlocks.filter((b) => b._invalidJson).length,
    schemaTypes: Array.from(schemaTypes),
    headings,
    h1Count: headings.filter((h) => h.level === 'h1').length,
    wordCount,
    hasSemanticMain: /<(main|article)[\s>]/i.test(html),
    internalLinks: Array.from(internalLinks.entries()).map(([url, text]) => ({ url, text })),
    excerpt: visibleText.slice(0, 400)
  };
}
