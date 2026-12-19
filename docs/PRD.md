# Product Requirements Document (PRD) — `aitrafficgravity.com`

**Product:** AI Traffic Gravity — Open-Source (MIT) AI Traffic Magnet & Dark AI Attribution Engine  
**Version:** 1.0  
**Extra Monthly Infra Budget:** \$0/mo (beyond existing Hostinger Business Plan + domain)

## 1. Problem Statement
Traditional SEO tracks Google 10-blue-link rankings, which show limited overlap (~11–12% in industry studies) with URLs cited by LLMs (ChatGPT, Perplexity, Claude, Gemini). Existing open-source GEO repos are mostly **passive mention dashboards**—they rarely help teams **fix crawlability**, **ship `/llms.txt` & schema**, or **attribute stripped-referrer ("dark AI") visits**.

## 2. Target Users
1. **Indie Hacker / Vibe-Coder** (`$0` OSS → `$29/mo` Pro) — Fast CLI + web scanner + ready-to-drop `/llms.txt`.
2. **SaaS Growth / DevRel Team** (`$29/mo` Pro) — GitHub Action CI checks, weekly regression alerts, dark AI dashboard.
3. **SEO / GEO Agency** (`$149/mo` Agency) — Multi-client audits, white-label reports, Dodo-managed License Keys.

## 3. Core MVP Requirements & Acceptance Criteria
- **Instant URL Scanner (`/`):** Public URL → 0–100 Gravity Score, Grade (`A–F`), 8-bot `robots.txt` matrix, prioritized fixes, downloadable `/llms.txt`, and copy-pasteable JSON-LD snippet. *AC:* `< 8s` response, SSRF-blocked, rate-limited, no login required.
- **Developer CLI & CI (`src/cli.mjs`):** `scan <url> --min-score <n> [--json]` and `init <url> --out ./llms.txt`. *AC:* Exits `1` if below threshold.
- **Dark AI Attribution (`public/gravity-track.js`):** ~2KB cookie-free beacon logging explicit AI referrals and stripped-referrer deep landing pages (`possible_dark_ai`).
- **Live Dashboard (`/dashboard.html`):** Total events, explicit AI referrals, possible dark AI visits, engine breakdown, top landing paths, and recent scan history.
- **Open-Core MRR (Dodo Payments):** Checkout + signature-verified HMAC-SHA256 webhooks with `webhook-id` idempotency + License Key validation endpoint.
- **Viral Badge (`GET /api/badge.svg?host=...`):** Clean SVG score badge for GitHub READMEs.

## 4. Non-Goals (MVP v1.0)
- No Playwright / headless Chrome inside Hostinger.
- No persistent workers, Kafka, Redis, or WebSockets.
- No HTTP `402` edge proxy inside the Node core (deferred to Phase 5 Cloudflare Worker template).

## 5. Illustrative Success Targets *(Not Historical Metrics)*
- First 10 Pro users → `\$290/mo` gross MRR
- 50 Pro + 5 Agency → `\$2,195/mo` gross MRR
- 250 Pro + 20 Agency → `\$10,230/mo` gross MRR
*(Before Dodo Payments transaction fees, hosting, and any optional LLM API costs.)*
