# `aitrafficgravity.com` — Prompt Engineering Playbook (Step-by-Step)

Each prompt below maps 1:1 to `BUILD_STATE.json`. When you type **`continue`**, the agent pulls the next pending step, executes it, verifies with `node --test`, fixes bugs, updates `BUILD_STATE.json`, and prints the next prompt.

---

## Phase 2 (`v0.3.0`) — Multi-Site Dashboard, Auth & Storage

### `P2-S1` — Pluggable DB Interface
```text
Role: Senior Node.js Backend Architect.
Task (P2-S1): Refactor src/server/store.mjs to expose a clean pluggable repository interface (recordEvent, recordScan, hasProcessedWebhook, markWebhookProcessed, getDashboardSummary, getLatestScoreByHost) while keeping the zero-dependency JSON file store as the default. Add a documented env switch (STORAGE_DRIVER=json|mysql|supabase) and clear stub adapters in src/server/adapters/ that fail gracefully with actionable setup errors if credentials are missing.
Constraints: Zero external npm dependencies added. Do not break existing tests.
Verify: Run `node --test` and confirm all tests pass. Update BUILD_STATE.json to P2-S2.
```

### `P2-S2` — `site_key` & Tenant Isolation
```text
Role: Security-Focused Full-Stack Engineer.
Task (P2-S2): Add site registration helpers in store.mjs generating random 24-char site_key tokens via crypto.randomBytes. Update /api/collect to accept optional `k` (site_key) and group events per site. Add GET /api/dashboard?siteKey=<key> returning scoped analytics only for that site (defaulting to "default" in single-tenant OSS mode).
Constraints: Never leak one site's events when querying another site_key. Rate-limit invalid keys.
Verify: Add unit tests for cross-site isolation in test/scanner.test.mjs and run `node --test`. Update BUILD_STATE.json to P2-S3.
```

### `P2-S3` — Enhanced `/dashboard.html`
```text
Role: Minimalist SaaS UI Engineer.
Task (P2-S3): Upgrade public/dashboard.html to display: (1) Dark AI Ratio % card (possibleDarkAi / totalEvents), (2) SVG inline bar chart for AI Engine breakdown, (3) 7-day / 30-day / All-time client filter, (4) one-click CSV export of recent scans and events.
Constraints: Pure vanilla HTML/CSS/JS matching public/styles.css dark palette. Escape all dynamic strings to prevent XSS.
Verify: Run `node --test` and verify HTML serves cleanly with HTTP 200 on local server. Update BUILD_STATE.json to P2-S4.
```

### `P2-S4` — Lightweight Session Auth Middleware
```text
Role: Auth & Security Engineer.
Task (P2-S4): Add HMAC-signed stateless session cookie helpers in src/server/auth.mjs (using crypto.createHmac + timingSafeEqual, SESSION_SECRET env var, HttpOnly, SameSite=Lax, Secure in production). Protect mutating account/site routes while keeping /, /api/scan, /api/collect, and /api/badge.svg public.
Constraints: Fail closed when SESSION_SECRET is unset on protected routes. Zero external deps.
Verify: Add unit tests for valid/expired/tampered session tokens in test/scanner.test.mjs and run `node --test`. Update BUILD_STATE.json to P3-S1.
```

---

## Phase 3 (`v0.4.0`) — Dodo Payments Live MRR & Usage Credits

### `P3-S1` — Webhook-Driven Entitlements
```text
Role: Payments & Billing Engineer.
Task (P3-S1): Extend POST /api/webhooks/dodo and store.mjs to map verified Dodo webhook events (subscription.active, subscription.renewed, subscription.cancelled, subscription.on_hold, payment.succeeded) to user plan records (free|pro|agency) with idempotent webhook-id deduplication.
Constraints: Never downgrade or upgrade plans on unverified webhooks. Never log secrets.
Verify: Add unit tests verifying full webhook lifecycle state transitions in test/scanner.test.mjs and run `node --test`. Update BUILD_STATE.json to P3-S2.
```

### `P3-S2` — Usage Credit Metering
```text
Role: SaaS Usage-Billing Engineer.
Task (P3-S2): Add atomic credit balance tracking per user (free allowance 100/mo, Pro 500/mo) and a clean reportDodoUsageEvent() helper in src/server/dodo.mjs for metered overage billing.
Constraints: Handle unconfigured Dodo API gracefully in preview mode without crashing scans.
Verify: Add unit tests covering free allowance exhaustion and credit deduction. Run `node --test`. Update BUILD_STATE.json to P3-S3.
```

### `P3-S3` — `/account.html` Self-Serve Billing View
```text
Role: Product Frontend Engineer.
Task (P3-S3): Create public/account.html displaying current plan, monthly credits remaining, embedded gravity-track.js snippet with the user's site_key, and Upgrade / Manage buttons wired to /api/checkout.
Constraints: Match dark minimalist styles.css palette. No fake billing numbers.
Verify: Verify page serves cleanly and passes `node --test`. Update BUILD_STATE.json to P4-S1.
```

---

## Phase 4 (`v0.5.0`) — Distribution, GitHub Action & SEO Engine

### `P4-S1` — Reusable GitHub Action (`action.yml`)
```text
Role: DevRel & CI Engineer.
Task (P4-S1): Create action.yml at repo root so any repo can run AI Traffic Gravity audits via GitHub Actions with inputs (url, min-score) and write a Markdown summary table to $GITHUB_STEP_SUMMARY.
Verify: Validate YAML syntax and CLI --json compatibility. Update BUILD_STATE.json to P4-S2.
```

### `P4-S2` — Static SEO Blog (`/blog`)
```text
Role: Technical SEO & Content Engineer.
Task (P4-S2): Add public/blog/index.html and 3 crisp, genuinely helpful SEO/GEO articles (Dark AI Traffic in GA4, llms.txt Complete Guide, Allowing AI Citation Bots vs Training Scrapers) with canonical URLs, Article JSON-LD, and sitemap.xml updates.
Verify: Confirm sitemap.xml contains all new URLs and `node --test` passes. Update BUILD_STATE.json to P4-S3.
```

### `P4-S3` — Benchmark Script & npm Publish Prep
```text
Role: Open-Source Maintainer.
Task (P4-S3): Add scripts/benchmark-list.mjs that scans a JSON list of public URLs politely (concurrency=2) and exports an anonymized Markdown benchmark table for viral X/Reddit/HN posts. Add `files` field to package.json for clean `npm publish`.
Verify: Test benchmark script on 2 URLs and verify `npm pack --dry-run` excludes .env and data/. Update BUILD_STATE.json to P5-S1.
```

---

## Phase 5 (`v1.0.0 - v2.0.0`) — Agentic Web Expansion

### `P5-S1` — Clean Markdown Mirror Endpoint
```text
Role: Agentic Web Engineer.
Task (P5-S1): Add a pure HTML-to-Markdown summarizer in src/core/llms-gen.mjs and expose it via CLI (`node src/cli.mjs mirror <url>`) so sites can generate clean token-efficient pages for AI agents.
Verify: Add unit tests for heading/paragraph/link conversion and run `node --test`. Update BUILD_STATE.json to P5-S2.
```

### `P5-S2` — Starter MCP Docs Server Generator
```text
Role: MCP Protocol Architect.
Task (P5-S2): Add a CLI command (`node src/cli.mjs mcp-init <url>`) that scaffolds a minimal read-only MCP server JSON manifest & instructions file from a site's scanned links and llms.txt.
Verify: Test on https://example.com and inspect valid JSON output. Update BUILD_STATE.json to P5-S3.
```

### `P5-S3` — Cloudflare Worker Template (`Allow` / `Markdown` / `HTTP 402`)
```text
Role: Edge Infrastructure Engineer.
Task (P5-S3): Add templates/cloudflare-worker-bot-router.js (MIT example) demonstrating edge classification of citation bots (Allow/Markdown) vs aggressive scrapers (Rate-limit/HTTP 402 header stub).
Constraints: Keep as a separate opt-in template so Hostinger Business core stays zero-dependency.
Verify: Syntax-check template with `node --check` and run `node --test`. Update BUILD_STATE.json as complete.
```
