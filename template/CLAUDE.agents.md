# Salesforce Delivery Workspace

AI delivery agents for this project:

| Agent | Command | Does | Org |
|---|---|---|---|
| **sf-planner** | `/plan <requirement>` | Requirement → short, buildable plan in `plans/<CODE>/` | reads only |
| **sf-developer** | `/build <plan> [T-xx]`, `/fix <plan> [DEF-xx]` | Builds tasks and fixes defects in `force-app`; unit-tests in the build org; writes `*_build-log.md` | build org |
| **sf-tester** | `/test <plan> [retest]` | Runs plan section 7, writes `*_test-report.md`, raises defects with likely cause and suggested fix | test org |
| **sf-browser** | `/handoff [request]` | Runs browser handoff requests in Chrome (Setup steps, sign-ins, UI checks); writes `*_result.md` with facts and screenshots. Never judges, codes or uses the CLI | the org host named in the request |
| loop | `/test-and-fix <plan>` | Test → fix → retest until passed (runs `/handoff` when needed), or until a human is needed | |

Workflow:
1. **Plan**: `/plan` → human review (answer questions, set Status: Approved).
2. **Build**: `/build` task by task → "Build status: Complete, ready for testing".
3. **Test & fix**: `/test-and-fix` (or `/test`, `/fix`, `/test <plan> retest` by hand) → "Result: Passed".
4. **Release**: plan section 8 deployment checklist for QA/UAT/PROD. PROD is always deployed by a human.

Browser work: the developer or tester writes `plans/<CODE>/handoffs/<REQ>_HO-xx_request.md` (format: `planner-config/handoff-template.md`) → `/handoff` → `_result.md` → the requesting agent verifies it and decides.

Files per requirement, all in `plans/<CODE>/`: `*_plan.md` (planner), `*_build-log.md` (developer), `*_test-report.md` (tester; the developer edits only a defect's Status and Fix fields).

Rules for every agent here:
- Team skills: every agent checks `.claude/skills/` (and `~/.claude/skills/`) before working, loads the skills that fit the work (plus any forced in `skills:` in project-config), follows them, and records which it used. Proven org facts, the approved plan and org standards win over a skill if they conflict; the conflict is recorded.
- The org is the truth, not local files: the planner checks the live org before every plan (`Org checked:` in the plan header), and the developer re-checks for changes since then before building.
- Project facts: `planner-config/project-config.yaml`; company rules: `planner-config/org-standards.md`; verified org behaviour: `planner-config/org-learnings.md` (all agents read it; developer and tester add proven facts with evidence).
- Orgs are used only via their SF CLI alias and only as `agent_access` allows. Never production.
- No data changes with `sf data`, no deletions, no Quick Deploy, no secrets in files.
- Never invent client facts or component names. Never weaken a test to make it pass.
