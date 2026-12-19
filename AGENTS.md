# AGENTS.md — Operating Rules for AI Coding Agents on `aitrafficgravity.com`

Every AI coding agent (Google Antigravity, Cursor, Claude Code, Codex) working in this repository MUST follow these rules:

## 1. Anti-Hallucination Guardrails
- **Inspect before editing:** Read target files before modifying them. Never assume function signatures, env var names, or routes exist without checking.
- **No invented metrics or fake APIs:** Never fabricate MRR, traffic, conversion rates, or undocumented third-party API endpoints. Label illustrative examples explicitly as assumptions.
- **Zero-dependency discipline:** Keep the core runtime pure Node.js ESM (`>=18`). Do NOT add heavy npm packages without explicit user approval.
- **Verify every change:** Run `node --test` after code changes and fix all failures before reporting completion or advancing `BUILD_STATE.json`.

## 2. Hostinger Business Constraints
- Target environment: **2 CPU, 3 GB RAM, 50 GB NVMe, 120 NPROC, 60 entry processes, 120s request timeout**.
- **No** persistent background daemon workers, **no** inbound WebSockets, **no** headless Chrome/Playwright inside the web server.
- Offload long multi-page / multi-LLM crawls to **GitHub Actions cron** (`.github/workflows/gravity-check.yml`).

## 3. Security Baseline
- Never commit `.env`, API keys, webhook secrets, or `data/`.
- Preserve SSRF protection (`isPrivateHostname` + DNS-rebinding `isPrivateIp` check) on any server-side URL fetcher.
- Always verify Dodo Payments webhook signatures in constant time (`crypto.timingSafeEqual`) and deduplicate by `webhook-id`.
- Escape untrusted strings before inserting into HTML or SVG responses.

## 4. The `"continue"` Protocol
When the user simply writes **`continue`**, follow [CONTINUE_PROTOCOL.md](./CONTINUE_PROTOCOL.md) step by step:
1. Read `BUILD_STATE.json`.
2. Display the engineered prompt for the current next task (`status: "pending"`).
3. Execute the task, run `node --test`, and fix any bugs found.
4. Update `BUILD_STATE.json` (mark completed step `"done"`, advance pointer).
5. Pause cleanly and print the **next** task's engineered prompt so the user only needs to reply `continue`.
