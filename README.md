# AI Traffic Gravity (`aitrafficgravity.com`)

> **Open-source AI Traffic Magnet & Dark AI Attribution Engine** — built to help developers, startups, and publishers pull more high-intent citations from ChatGPT, Perplexity, Claude, and Gemini.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Unlike passive mention trackers, **AI Traffic Gravity** closes the loop:
1. **Scan** any site for AI crawlability (`OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`, etc.), SSR text density, JSON-LD entity schema, and `/llms.txt` quality.
2. **Generate** a clean, spec-compliant `/llms.txt` file you can drop at your domain root.
3. **Attribute** AI referrals & likely **dark AI visits** with a ~2KB cookie-free snippet (`public/gravity-track.js`).
4. **Monetize** as an Open-Core SaaS with **Dodo Payments** (subscriptions, usage-based credits, and native license keys).

Zero external npm dependencies required. Runs fast on **Node.js 18+** and fits comfortably within **Hostinger Business** limits.

---

## Quick Start

```bash
# Run a live CLI audit on any website
node src/cli.mjs scan https://example.com

# Fail CI if AI Traffic Gravity score drops below 70
node src/cli.mjs scan https://example.com --min-score 70

# Generate a ready-to-drop llms.txt file
node src/cli.mjs init https://example.com --out ./public/llms.txt

# Start the web scanner & API locally
npm start
# Open http://localhost:3000

# Run unit tests
npm test
```

---

## Deploy to Hostinger Business (`aitrafficgravity.com`)

1. Push this repo to GitHub.
2. In **Hostinger hPanel → Websites → Add Website → Node.js Web App**, connect your GitHub repository.
3. Configure:
   - **Node version:** 22.x (or 20.x)
   - **Start command:** `node src/server/index.mjs`
   - **Build command:** *(none needed — zero build step!)*
4. Add environment variables from `.env.example` in Hostinger (do **not** commit `.env`):
   - `APP_URL=https://aitrafficgravity.com`
   - `DODO_PAYMENTS_API_KEY=...`
   - `DODO_PAYMENTS_WEBHOOK_SECRET=...`
   - `DODO_PAYMENTS_MODE=live_mode` (use `test_mode` while testing)
   - `DODO_PRODUCT_PRO_MONTHLY=...`
   - `DODO_PRODUCT_AGENCY_MONTHLY=...`
   - `DODO_PRODUCT_SCAN_CREDITS=...`
5. In the Dodo Payments dashboard, point your webhook endpoint to:
   `https://aitrafficgravity.com/api/webhooks/dodo`

---

## Security Baseline Included

- **SSRF protection** on `POST /api/scan` (blocks `localhost`, RFC1918 private IPs, link-local, and non-HTTP schemes).
- **Per-IP rate limiting** on `POST /api/scan`.
- **Constant-time HMAC-SHA256 webhook verification** (`crypto.timingSafeEqual`) for Dodo Payments webhooks.
- **No secrets in repo** — all keys come from environment variables.

---

## Project Structure

```
src/
  core/
    robots.mjs        # robots.txt parser & AI bot matrix
    html-parser.mjs   # Zero-dep meta, JSON-LD, heading & link extractor
    llms-gen.mjs      # /llms.txt generator
    scanner.mjs       # 0–100 Gravity score & prioritized fixes
  server/
    dodo.mjs          # Dodo Payments Checkout + webhook verification
    index.mjs         # Zero-dep HTTP server (Hostinger-ready)
  cli.mjs             # CLI (`scan`, `init`)
public/
  index.html          # Dark-mode web scanner & Open-Core pricing UI
  styles.css
  app.js
  gravity-track.js    # ~2KB cookie-free dark AI attribution snippet
```

## License

MIT — see [LICENSE](LICENSE).
