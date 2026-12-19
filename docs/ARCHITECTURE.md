# Free-Tier System Architecture — `aitrafficgravity.com`

## Current & Target Architecture (\$0 Extra Monthly Infra)

```mermaid
flowchart TD
    User["Visitors / Developers / Agencies"] --> CF["Cloudflare Free<br/>DNS, SSL, DDoS, Static Cache"]
    CF --> Hostinger["Hostinger Business (Node.js 22)<br/>src/server/index.mjs (~40 MB RAM)"]
    Hostinger --> Store["Default: data/store.json<br/>Scale: Hostinger MySQL (sql/schema.sql) or Supabase Free"]
    Hostinger --> Dodo["Dodo Payments (MoR, $0/mo fixed)<br/>Subscriptions, Usage Meters, License Keys"]
    Dodo -->|"HMAC-SHA256 Webhook"| Hostinger
    GHA["GitHub Actions Free Cron & CI<br/>.github/workflows/gravity-check.yml"] -->|"Weekly Offloaded Audits"| Hostinger
    Snippet["gravity-track.js on Customer Sites"] -->|"POST /api/collect (sendBeacon)"| Hostinger
    Hostinger --> Alerts["Resend / Brevo Free (Phase 3+)<br/>Weekly Digest Emails"]
    Uptime["UptimeRobot Free"] -->|"GET /api/health"| Hostinger
```

## Why This Stack Wins for a Solo Founder
1. **Zero DevOps Drag:** Push to GitHub → Hostinger deploys `node src/server/index.mjs` directly.
2. **Stays Under Hostinger Limits:** Parallel `fetch` with `8s` `AbortController` timeouts + `500 KB` body cap keeps RAM and process counts minimal.
3. **Global Tax Offloaded:** Dodo Payments acts as Merchant of Record across 190+ countries.
4. **Upgrade Path Without Rewrite:** `store.mjs` isolates persistence so moving from JSON → MySQL → Supabase Postgres only swaps one module.
