/**
 * AI Traffic Gravity — Opt-in Cloudflare Worker Smart AI Bot Router (MIT Example)
 * Classifies incoming AI user-agents into:
 *   - Citation Bots (OAI-SearchBot, ClaudeBot, PerplexityBot): Allow (optional clean Markdown routing)
 *   - Training Scrapers (GPTBot, CCBot, Bytespider): Return HTTP 402 Payment Required stub
 *   - Humans / Normal Browsers: Pass through untouched
 */
const CITATION_BOTS = ['OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Meta-ExternalAgent'];
const TRAINING_SCRAPERS = ['GPTBot', 'CCBot', 'Bytespider', 'Google-Extended'];

export default {
  async fetch(request) {
    const ua = request.headers.get('user-agent') || '';
    const isCitationBot = CITATION_BOTS.some((b) => ua.includes(b));
    const isTrainingScraper = TRAINING_SCRAPERS.some((b) => ua.includes(b));

    if (isTrainingScraper && !isCitationBot) {
      return new Response(
        JSON.stringify({
          error: 'Payment Required',
          message: 'Automated training access requires a license. See /llms.txt or contact the site owner.',
          protocol: 'http-402-stub',
          poweredBy: 'https://aitrafficgravity.com'
        }),
        {
          status: 402,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-AI-Bot-Policy': 'charge-402'
          }
        }
      );
    }

    const response = await fetch(request);
    if (isCitationBot) {
      const headers = new Headers(response.headers);
      headers.set('X-AI-Bot-Policy', 'allow-citation');
      return new Response(response.body, { status: response.status, headers });
    }

    return response;
  }
};
