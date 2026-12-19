/**
 * AI Traffic Gravity — Lightweight Dark AI Referral Attribution Snippet (MIT)
 * Usage:
 *   <script defer src="https://aitrafficgravity.com/gravity-track.js" data-endpoint="/api/collect"></script>
 */
(function () {
  if (typeof window === 'undefined' || !document) return;

  var AI_REFERRERS = [
    { host: 'chatgpt.com', engine: 'chatgpt' },
    { host: 'chat.openai.com', engine: 'chatgpt' },
    { host: 'perplexity.ai', engine: 'perplexity' },
    { host: 'claude.ai', engine: 'claude' },
    { host: 'gemini.google.com', engine: 'gemini' },
    { host: 'copilot.microsoft.com', engine: 'copilot' },
    { host: 'you.com', engine: 'you' },
    { host: 'phind.com', engine: 'phind' },
    { host: 'grok.com', engine: 'grok' }
  ];

  var ref = document.referrer || '';
  var params = new URLSearchParams(window.location.search || '');
  var utmSource = (params.get('utm_source') || '').toLowerCase();
  var engine = null;
  var sourceType = 'other';

  for (var i = 0; i < AI_REFERRERS.length; i++) {
    if (ref.indexOf(AI_REFERRERS[i].host) !== -1 || utmSource.indexOf(AI_REFERRERS[i].engine) !== -1) {
      engine = AI_REFERRERS[i].engine;
      sourceType = 'ai_referral';
      break;
    }
  }

  // Flag likely dark AI visits (stripped referrer on deep non-root landing pages)
  if (!engine && !ref && window.location.pathname.length > 1) {
    sourceType = 'possible_dark_ai';
  }

  if (sourceType === 'other') return;

  var script = document.currentScript;
  var endpoint = (script && script.getAttribute('data-endpoint')) || 'https://aitrafficgravity.com/api/collect';

  var payload = JSON.stringify({
    e: engine || 'unknown',
    t: sourceType,
    p: window.location.pathname,
    r: ref ? ref.slice(0, 200) : '',
    ts: Date.now()
  });

  if (navigator.sendBeacon) {
    navigator.sendBeacon(endpoint, new Blob([payload], { type: 'application/json' }));
  } else if (window.fetch) {
    fetch(endpoint, { method: 'POST', body: payload, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(function () {});
  }
})();
