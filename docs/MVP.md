# MVP Launch Blueprint — 30-Day Execution Guide

## Day 1–7: Ship Live on `aitrafficgravity.com`
1. Push this repo to GitHub (public MIT).
2. Connect GitHub repo in **Hostinger hPanel → Websites → Add Node.js Web App** (`node src/server/index.mjs`).
3. Put **Cloudflare Free** in front for DNS, SSL, and static caching.
4. Verify `https://aitrafficgravity.com/api/health`, `/robots.txt`, `/llms.txt`, `/sitemap.xml`, and `/api/badge.svg?host=aitrafficgravity.com`.
5. Run UptimeRobot Free pointing at `/api/health`.

## Day 8–14: Turn On Persistence & Live Dodo Payments
1. Import `sql/schema.sql` into Hostinger MySQL (or stay on `data/store.json` for initial validation).
2. Create Dodo Payments products (`Pro $29/mo`, `Agency $149/mo`, optional `Scan Credits`).
3. Configure `.env` variables in Hostinger hPanel and test `test_mode` checkout + webhook delivery.
4. Flip `DODO_PAYMENTS_MODE=live_mode` once verified.

## Day 15–30: First Organic Distribution & MRR Loop
- **Benchmark Post:** Scan 50–100 public YC/open-source dev tool sites and share anonymized findings on X, Reddit, and Hacker News linking to the free scanner.
- **GitHub README Badge:** Embed `![AI Gravity Score](https://aitrafficgravity.com/api/badge.svg?host=aitrafficgravity.com)` so early adopters spread backlinks automatically.
- **SEO Pillar Article:** Publish *"Why 80% of Your AI Traffic Is Invisible in GA4 (And How to Fix It in 5 Minutes)"*.
- **60-Second Demo Video:** Record Hook (0–8s) → Live Scan (8–25s) → Download `llms.txt` & CLI (25–38s) → `gravity-track.js` & Dashboard (38–52s) → Pricing CTA (52–60s).
