# The `"continue"` Autonomous Prompt-Relay Protocol

You do **not** need to write long prompts to build `aitrafficgravity.com`. Whenever you reply:

```text
continue
```

the AI coding agent MUST run this exact 5-step loop:

## Step 1 — Load State
Read `BUILD_STATE.json` and identify the first step with `"status": "pending"` (matching `currentStepId`).

## Step 2 — Print the Current Task Prompt
Before changing any code, show a compact block:
- **Version / Phase / Step ID**
- **Exact Engineered Prompt** for this task (copied from `docs/PROMPT_PLAYBOOK.md` and adapted if prior code changed)

## Step 3 — Execute & Self-Heal
- Implement the scoped changes cleanly (follow `AGENTS.md`).
- Run `node --test` (plus relevant smoke check).
- If any test, lint, or runtime check fails, **fix the bug immediately** and re-run until green.

## Step 4 — Persist Progress
Update `BUILD_STATE.json`:
- Mark the finished step `"status": "done"` with a brief `completedNote`.
- Advance `currentStepId` to the next `"pending"` step (and update `currentPhase` / `currentVersion` when crossing a boundary).

## Step 5 — Pause With Next Prompt Ready
End the response with:
1. Short summary of what was completed & verified (with file links).
2. A fenced block titled **`Next Task Prompt (reply "continue" to run)`** containing the engineered prompt for the *next* step in `docs/PROMPT_PLAYBOOK.md`.

## Recovery Commands
- `continue` → run the next pending step
- `status` → summarize `BUILD_STATE.json` progress without editing code
- `skip <step-id>` → mark a step `"skipped"` and move forward
- `audit` → run `node --test`, check security baseline, and inspect `git status`
