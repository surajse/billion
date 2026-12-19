# MCP Providers & AI Coding Agent Setup Guide

Honest inventory of MCP servers that accelerate building, securing, and scaling **`aitrafficgravity.com`**.

> **Important:** Agents cannot bypass OAuth or sign in to third-party accounts on your behalf. Connect/sign in to each provider directly in your Antigravity **Plugins Manager**.

## 1. Already Available in This Session (Lazy-Loaded MCPs)

| MCP Provider | How It Helps `aitrafficgravity.com` | Phase |
| :--- | :--- | :--- |
| **`context7_context7`** | Fetch live, up-to-date Node.js, Dodo Payments, and Cloudflare Worker docs (prevents outdated API hallucinations) | All |
| **`chrome-devtools-mcp`** | Audit Core Web Vitals, inspect UI, run Lighthouse SEO/Accessibility checks, debug console/network | P1–P4 |
| **`coderabbit_coderabbit`** | Automated PR code reviews & security triage before merging | All |
| **`postman_postman`** | Test `/api/scan`, `/api/checkout`, `/api/license/validate`, and simulate Dodo HMAC webhooks | P2–P3 |
| **`cloudflare_cloudflare`** | Configure DNS/SSL/cache rules and deploy Phase 5 HTTP `402` Worker template | P1, P5 |
| **`sentry_sentry`** | Track runtime errors and latency traces in production | P2+ |
| **`supabase_mcp`** | Optional zero-ops Postgres + Auth + Row Level Security migration target | P2+ |
| **`notion_notion`** | Maintain public roadmap, changelog, and SEO blog calendar | P4+ |
| **`clerk_clerk`** | Optional alternative to custom magic-link/HMAC sessions | P2+ |
| **`vercel-plugin_vercel` / `netlify_netlify` / `railway_mcp`** | Optional alternative hosts if you later outgrow Hostinger Business | P5+ |

## 2. External / Not Installed Right Now

| Provider | Status | Recommended Action |
| :--- | :--- | :--- |
| **Hostinger MCP** | No official built-in MCP installed | Deploy directly via **Hostinger hPanel → Node.js Web App → GitHub repo** (`node src/server/index.mjs`) |
| **GitHub MCP** | Not in current MCP list | Use local `git` CLI or install GitHub MCP from Marketplace if desired |

## 3. Recommended Minimal "Core 5" to Activate
To stay fast and avoid clutter, prioritize:
1. **`context7_context7`** (zero hallucinations on docs)
2. **`chrome-devtools-mcp`** (UI + Lighthouse SEO verification)
3. **`coderabbit_coderabbit`** (security & bug catching)
4. **`cloudflare_cloudflare`** (DNS/SSL + Phase 5 Worker)
5. **`postman_postman`** (API & Dodo webhook testing)
