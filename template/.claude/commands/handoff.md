---
description: Run browser handoff requests in Chrome (Setup steps, sign-ins, UI checks) and write their result files
argument-hint: [optional request file, or "all"]
---

Use the **sf-browser** subagent to run browser handoffs.

Input: $ARGUMENTS

- If a request file is given, run only that one.
- Otherwise run every `plans/*/handoffs/*_request.md` with Status `Waiting for result`
  that has no `_result.md` yet.

Chrome must be connected (`/chrome` or `@browser`). If the sf-browser subagent reports
that it has no browser tools, run the request yourself in this session with the Claude in
Chrome tools, following `.claude/agents/sf-browser.md` exactly.

When finished, list each request, its Overall status and any mismatches, and tell me
whether to run `/build` or `/test` next.
