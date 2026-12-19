export const AI_BOTS = [
  { name: 'OAI-SearchBot', owner: 'OpenAI (ChatGPT Search)', role: 'citation' },
  { name: 'GPTBot', owner: 'OpenAI (Training/Crawl)', role: 'training' },
  { name: 'ClaudeBot', owner: 'Anthropic', role: 'citation' },
  { name: 'PerplexityBot', owner: 'Perplexity AI', role: 'citation' },
  { name: 'Google-Extended', owner: 'Google Gemini / AI Overviews', role: 'training' },
  { name: 'Applebot-Extended', owner: 'Apple Intelligence', role: 'training' },
  { name: 'Meta-ExternalAgent', owner: 'Meta AI', role: 'citation' },
  { name: 'CCBot', owner: 'Common Crawl', role: 'training' }
];

/**
 * Parses a robots.txt file into user-agent rule groups.
 * @param {string} raw
 */
export function parseRobotsTxt(raw = '') {
  const groups = [];
  let current = null;
  const sitemaps = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;

    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;

    const key = line.slice(0, colonIndex).trim().toLowerCase();
    const value = line.slice(colonIndex + 1).trim();

    if (key === 'sitemap' && value) {
      sitemaps.push(value);
      continue;
    }

    if (key === 'user-agent') {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === 'allow' || key === 'disallow') && current) {
      current.rules.push({ type: key, path: value });
    }
  }

  return { groups, sitemaps };
}

function isAllowedForPath(rules, targetPath = '/') {
  let bestMatch = { length: -1, allowed: true };

  for (const rule of rules) {
    if (!rule.path) {
      // Empty Disallow allows everything
      if (rule.type === 'disallow' && bestMatch.length < 0) {
        bestMatch = { length: 0, allowed: true };
      }
      continue;
    }

    const escaped = rule.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const pattern = new RegExp(`^${escaped}`);
    if (pattern.test(targetPath) && rule.path.length >= bestMatch.length) {
      bestMatch = {
        length: rule.path.length,
        allowed: rule.type === 'allow'
      };
    }
  }

  return bestMatch.allowed;
}

/**
 * Evaluates whether major AI citation and training bots can crawl `/`.
 * @param {string} robotsTxt
 * @param {boolean} found
 */
export function evaluateAiBots(robotsTxt, found) {
  if (!found || !robotsTxt.trim()) {
    return {
      found: false,
      sitemaps: [],
      bots: AI_BOTS.map((bot) => ({
        ...bot,
        allowed: true,
        matchedAgent: 'implicit-allow'
      }))
    };
  }

  const parsed = parseRobotsTxt(robotsTxt);
  const wildcardGroup = parsed.groups.find((g) => g.agents.includes('*'));

  const bots = AI_BOTS.map((bot) => {
    const lower = bot.name.toLowerCase();
    const specificGroup = parsed.groups.find((g) => g.agents.includes(lower));
    const activeGroup = specificGroup || wildcardGroup;

    if (!activeGroup) {
      return { ...bot, allowed: true, matchedAgent: 'none' };
    }

    return {
      ...bot,
      allowed: isAllowedForPath(activeGroup.rules, '/'),
      matchedAgent: specificGroup ? bot.name : '*'
    };
  });

  return {
    found: true,
    sitemaps: parsed.sitemaps,
    bots
  };
}
