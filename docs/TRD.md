# Technical Requirements Document (TRD) — `aitrafficgravity.com`

## 1. Runtime & Stack Constraints
- **Runtime:** Node.js `>=18` (tested on `v24.21.0`), pure ESM (`.mjs`), **zero external npm dependencies**.
- **Hosting:** Hostinger Business (2 CPU, 3 GB RAM, 50 GB NVMe, 120 NPROC, 60 entry processes, 120s timeout, no daemons/WebSockets).
- **Start Command:** `node src/server/index.mjs` (zero build step).

## 2. Module Map
- `src/core/robots.mjs` — `robots.txt` parser & 8-bot AI access matrix.
- `src/core/html-parser.mjs` — Zero-dep HTML metadata, JSON-LD, headings, semantic `<main>`, and internal link extractor.
- `src/core/llms-gen.mjs` — Generates spec-compliant `/llms.txt` and copy-pasteable JSON-LD `SoftwareApplication` snippet.
- `src/core/scanner.mjs` — Orchestrates parallel fetches, SSRF guard (`isPrivateHostname` + DNS-rebinding `isPrivateIp`), 0–100 scoring, and fix prioritization.
- `src/cli.mjs` — CLI entrypoint (`scan`, `init`).
- `src/server/dodo.mjs` — Dodo Payments checkout creation, constant-time HMAC-SHA256 webhook verification, and license key validation.
- `src/server/store.mjs` — Zero-dep JSON-backed persistence (`data/store.json`); swap to MySQL using `sql/schema.sql`.
- `src/server/index.mjs` — Stateless HTTP server serving API + static `/public` assets.

## 3. API Contracts
| Method & Path | Purpose | Security / Rate Limit |
| :--- | :--- | :--- |
| `GET /api/health` | Uptime & Dodo config check | Public, returns `{ status, service, dodoConfigured, timestamp }` |
| `POST /api/scan` | Live Gravity audit | Rate-limited (15/min/IP), SSRF + DNS-rebinding guard |
| `POST /api/collect` | `gravity-track.js` beacon ingest | Payload capped at `16 KB`, returns `204 No Content` |
| `GET /api/dashboard` | Aggregated events & recent scans | JSON summary from store |
| `GET /api/badge.svg?host=` | Live SVG Gravity score badge | Escaped SVG, reads cached store only (no outbound fetch) |
| `POST /api/checkout` | Create Dodo checkout session | Returns `{ checkoutUrl }` or `202` preview message if unconfigured |
| `POST /api/webhooks/dodo` | Dodo webhook receiver | Constant-time HMAC-SHA256 verify + `webhook-id` deduplication |
| `POST /api/license/validate` | Validate Agency license key | Proxies Dodo License API or returns `202` preview message |

## 4. Database Schema
See [`sql/schema.sql`](../sql/schema.sql) for ready-to-import Hostinger MySQL / MariaDB tables: `users`, `sites`, `scans`, `ai_events`, `processed_webhooks`.

## 5. Verification Standard
Every code change must pass `node --test` (built-in Node test runner, zero external deps).
