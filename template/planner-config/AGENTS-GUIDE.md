# SF-Planner — Claude Agent for Salesforce Delivery Planning

SF-Planner reads a requirement (BRD, user stories, email, SOW) and writes a short,
buildable plan to `plans/<PROJECT-CODE>/`. The top of the plan is for people
(summary, requirements, open questions, approach). The rest is for the developer agent:
an exact component list, ordered build-task cards with "Done when" criteria, key tests,
a deployment checklist and the top risks. Target length is under ~300 lines.
It runs inside **Claude Code** as a *subagent*. The agent stays the same for every
project. Only a config file changes.

---

## 1. What's in the package

```
sf-planner-agent/
├── CLAUDE.md                         # workspace rules all agents follow
├── .claude/
│   ├── agents/sf-planner.md          # ★ planner agent
│   ├── agents/sf-developer.md        # ★ developer agent
│   ├── commands/plan.md              # /plan slash command
│   ├── agents/sf-tester.md           # ★ testing agent
│   ├── agents/sf-browser.md          # ★ browser executor for handoffs (Chrome)
│   ├── commands/build.md             # /build slash command
│   ├── commands/fix.md               # /fix (developer fixes defects)
│   ├── commands/test.md              # /test (tester runs section 7)
│   ├── commands/test-and-fix.md      # /test-and-fix loop
│   ├── commands/handoff.md           # /handoff (run browser requests in Chrome)
│   └── settings.json                 # safety: asks before edits/deploys, blocks PROD-risky commands
├── planner-config/
│   ├── project-config.yaml           # ★★ EDIT FOR EVERY PROJECT
│   ├── org-standards.md              # ★ edit ONCE for your company
│   ├── handoff-template.md           # browser handoff request/result format
│   ├── org-learnings.md              # verified org behaviour, grows per project (agents add to it)
│   └── plan-template.md              # output structure (edit if you want other sections)
├── requirements/
│   └── _example/sample-requirement.md
└── plans/                            # generated plans land here
```

---

## 2. One-time setup (company level)

### Step 1 — Get Claude Code access
- Each user needs a Claude account with Claude Code: a Team/Enterprise seat, or an
  Anthropic API key / Console org for API billing. For company-wide use, Team or
  Enterprise is easiest because admins can manage seats and policies.
- Check with your IT/security team about the data policy before you paste client
  requirements.

### Step 2 — Install Claude Code on developer machines
```bash
# Node.js 18+ required
npm install -g @anthropic-ai/claude-code
claude            # first run: log in with your Claude account
```
(You can also use the Claude desktop app or the VS Code extension. They read the same `.claude/` folder.)

### Step 3 — Put this package in a shared Git repo
```bash
git init sf-delivery-agents && cd sf-delivery-agents
# copy the contents of this package here
git add . && git commit -m "Add sf-planner agent"
git push   # to your company GitHub/GitLab/Bitbucket
```
The agent, standards and template are versioned and shared, so every team gets the same planner.

### Step 4 — Customise `planner-config/org-standards.md` (once)
Replace the sample rules with your company's real ones: naming conventions, trigger
framework, branching model, coverage threshold, DevOps tool, release process and
security rules. **This file has the biggest effect on plan quality.** The agent treats
it as mandatory.

### Step 5 — (Optional) Adjust `plan-template.md`
If your company has a standard plan or SOW format, change the section headings here.
The agent follows this order exactly.

### Step 6 — (Optional) Install the Salesforce CLI
Install the Salesforce CLI (`npm install -g @salesforce/cli`) so the agent can describe
objects in a sandbox with read-only `sf` commands. `settings.json` already blocks
deploy, delete and data-change commands.

### Step 7 — Test with the sample requirement
1. Fill `project-config.yaml` with dummy values (e.g. code `DEMO`).
2. `cd sf-delivery-agents && claude`
3. Run: `/plan requirements/_example/sample-requirement.md`
4. Check `plans/DEMO/…_plan.md`. Have an architect review it and tune
   `org-standards.md` / the agent prompt until the output meets your bar.

---

## 3. Connect VS Code to your Salesforce orgs (once per machine)

Agents reach orgs **only through the Salesforce CLI and its aliases**. No passwords or
tokens go into any config file; the CLI stores the login securely on your machine.

1. Install the **Salesforce CLI** (`npm install -g @salesforce/cli`) and the
   **Salesforce Extension Pack** in VS Code.
2. Log in to each sandbox with an alias (a browser window opens):
   ```bash
   sf org login web --alias SALARYANDPAYMENT --instance-url https://test.salesforce.com
   ```
   For a sandbox with My Domain, use its URL, e.g. `https://<mydomain>--<sandbox>.sandbox.my.salesforce.com`.
3. Check the connection: `sf org list`. Your alias should show as Connected.
4. Optional: make the build org the default: `sf config set target-org SALARYANDPAYMENT`.
5. Bring the org's metadata into `force-app` so agents can read real component names:
   ```bash
   sf project retrieve start --manifest manifest/package.xml --target-org SALARYANDPAYMENT
   ```
6. **Production:** it's safest **not to log in to PROD from VS Code at all**. Keep its
   `agent_access: none` and leave its alias empty. Humans deploy to PROD.
   If you need read access, use a read-only (low-permission) integration user and set `agent_access: read`.
7. Optional for code checks: `sf plugins install code-analyzer`.

Safety in `.claude/settings.json`:
- **Allowed without asking:** reading files, describing objects, queries, retrieves, deploy previews and reports.
- **Asks you first:** changing `force-app` files, deploys, validations, running tests or Apex.
- **Blocked:** Quick Deploy, deletes, data changes, org logout/delete, `git push`.
The real protection for PROD is not connecting it: permission rules match command
text, not which org the command targets.

---

## 4. Using it on a NEW project (every project)

| # | Action | Where |
|---|---|---|
| 1 | Open the project's SFDX folder in VS Code and copy in `.claude/`, `planner-config/`, `CLAUDE.md` | VS Code |
| 2 | Connect the sandboxes (section 3) and retrieve metadata into `force-app` | terminal |
| 3 | **Edit `planner-config/project-config.yaml`** (section 5) | config |
| 4 | Create `requirements/<PROJECT-CODE>/` and add the requirement as `.md` or `.txt` | requirements |
| 5 | New Claude Code conversation → `/plan requirements/<CODE>/<file>.md` | Claude Code |
| 6 | Answer the agent's questions, then review the plan in `plans/<CODE>/` | plans/ |

You can also call it without the slash command:
> "Use the sf-planner agent to plan requirements/ACME/BRD-v3.md"

---

## 5. What to edit per project (`project-config.yaml`)

| Section | Fields | Why it matters |
|---|---|---|
| 1 `project` | `name`, `code`, `client`, `type`, `description` | **Required.** `code` names the folders |
| 2 `orgs` | per org: `alias`, `type`, `purpose`, `agent_access` | **Required.** The promotion path, and what agents may do in each org |
| 3 `sfdx` | `api_version`, `build_org`, `test_org`, `test_level`, `min_coverage` | Where the developer agent deploys and tests, and the quality bar |
| 4 `salesforce` | `edition`, `managed_packages`, `trigger_framework`, `logger`, `automation_bypass` | Makes the design follow your org's existing patterns |
| 4 `features` | `cpq`, `integrations[]` (with `named_credential`), `data_migration` | Only list integrations this project uses |
| 5 `delivery` | **`deployment_method`**, `backup_approach`, `component_tracker`, `release_window` | Decides the deployment checklist and rollback |
| 5 `estimation`, `team` | `unit`, `contingency_percent`, `roles` | Estimates and task owners |
| 6 `paths` | `requirements_dir` (real folder name) | Where the planner reads requirements |
| 6 `planner` | `interactive_questions`, `extra_sections`, `extra_instructions` | Agent behaviour and project-specific rules |

**Org check before every plan:** the planner always connects to the build org (or
`planner.check_org`), retrieves the live version of every component the requirement
touches into `.sf-planner-tmp/`, queries the triggers, flows, validation rules and packages
on those objects, and plans from the org rather than from local files. The plan header records
`Org checked: <org> on <time>`. If the org isn't connected, the planner stops. Before building,
the developer checks whether those components changed in the org since that time, and stops
if a change affects the plan. Add `.sf-planner-tmp/` and `.sf-tester-tmp/` to `.gitignore` and
`.forceignore`.

**Org learnings:** `planner-config/org-learnings.md` starts empty for each project. The
developer and tester add facts they prove about the org (with evidence), and the planner
reads them before every plan. Org-specific quirks build up there, so the agents themselves
stay generic. Review new entries now and then; don't copy the file between projects with
different orgs.

**Rule of thumb:** per project you edit only `project-config.yaml`. Edit
`org-standards.md` when company policy changes. Edit `sf-planner.md` only to change
how the agent thinks.

---

## 6. Example project configurations

**CPQ implementation, no integrations**
```yaml
features: { cpq: true, integrations: [], data_migration: true }
```
**Pure integration project (e.g. Salesforce ↔ SAP via MuleSoft)**
```yaml
features:
  cpq: false
  integrations:
    - { name: "SAP S/4HANA", purpose: "Order & invoice sync", middleware: "MuleSoft", direction: "bi-directional" }
```
**Project using change sets only (no Git, no CI/CD)**
```yaml
delivery:
  deployment_method: "change_sets"
  backup_approach: "SF CLI retrieve of release package.xml before PROD deploy"
  component_tracker: "Excel tracker in SharePoint"
  cpq_data_deploy_tool: "Data Loader (manual)"
```
The plan will include: deployment connection setup, a Change Set Component List,
versioned change set names, cloning and uploading through each org, manual steps for
deletions, data and unsupported settings, validate + Quick Deploy, and a manual rollback.

**SF CLI deploys without Git**
```yaml
delivery: { deployment_method: "sfdx_no_git", backup_approach: "retrieve same manifest from target before deploy" }
```

**Hybrid**
```yaml
delivery:
  deployment_method: "hybrid"
  hybrid_notes: "Apex/LWC via SF CLI; admin config via change sets; CPQ data via SFDMU"
```

**Small enhancement / change request**
```yaml
project: { type: "support-CR" }
planner: { interactive_questions: false }
```

---

## 7. Tips for good plans
- **Give it better input.** Acceptance criteria, volumes (records/day), user counts and
  system names improve the plan far more than prompt tweaks.
- **Connect the metadata.** With `force-app` retrieved and the build org connected, the plan names real objects,
  classes and flows instead of generic ones.
- **Keep a human in the loop.** The plan is a draft (status "Draft – awaiting review").
  The architect approves it.
- **Improve it over time.** When reviewers keep fixing the same issue, add a rule to
  `org-standards.md` or the agent prompt and commit it so everyone benefits.
- **Model choice.** The agent uses `model: opus` for deeper reasoning. Switch it to
  `sonnet` in the agent's front-matter for faster and cheaper runs on small CRs.

---

## 8. The developer agent (sf-developer)

sf-developer builds from an **approved** plan: one task card at a time, in `force-app`.
It deploys each task to the build org, runs its Apex tests, fixes errors (up to
`developer.max_fix_attempts`), and records everything in `<plan>_build-log.md` next to the plan.

**Workflow**
1. `/plan requirements/<CODE>/<file>.md`: the planner writes the plan (Status: Draft).
2. Review the plan. Fill the **Answer** column for open questions and change the Status line to **Approved**.
3. `/build plans/<CODE>/<plan>.md`: builds the next pending task (`tasks_per_run: 1`).
   You can also name tasks, e.g. `/build plans/<CODE>/<plan>.md T-03`.
4. Check the build log and the org, then run `/build` again for the next task.
5. Tasks marked **Human** (credential sign-in, settings, UAT) are done by people using the steps in the log.
6. Testing: the testing agent (next) or QA runs the plan's section 7 in `sfdx.test_org`.
7. Release: follow the plan's deployment checklist with `manifest/<REQ-ID>-package.xml`,
   which the developer agent fills as it builds. A human deploys to PROD.

**Config (`developer:` section)**
| Field | Meaning |
|---|---|
| `require_approved_plan` | Refuse to build a plan whose Status isn't "Approved" |
| `tasks_per_run` | 1 = stop after each task (recommended at first); 0 = build all remaining |
| `max_fix_attempts` | How many times it may fix and retry a failing deploy or test |
| `stop_on_failure` | Stop the run when a task fails |

It deploys **only to `sfdx.build_org`** (DEV), because Salesforce code has to be deployed to
compile and to run its unit tests. That deploy is part of building, not a release. It never
touches `sfdx.test_org` (used by the testing agent) or QA/UAT/PROD (release step), and it
does not run the plan's section 7 tests or section 8 deployment checklist. When all tasks
are done, the build log says "Build status: Complete, ready for testing".

**Permission prompts:** Claude Code asks before each `force-app` edit and deploy. Once you
trust it, choose "always allow" for those during a session.

**Build log statuses:** Pending · Done · Failed · Failed: plan gap (plan needs fixing,
re-run `/plan` or edit it) · Blocked (open question unanswered) · Human.

**Next agents to add later:** sf-reviewer (code review against org standards), sf-release
(release notes, validate-only deploy).

---

## 9. The testing agent (sf-tester) and the fix loop

sf-tester runs the plan's **section 7** test cases in `sfdx.test_org` once the build log says
"Complete, ready for testing". It writes `<plan>_test-report.md` next to the plan.

**How it tests**
| How | Used for | Method |
|---|---|---|
| Auto (Apex) | Business logic, automation, access | A scenario test class per requirement (`<REQ>_Scenario_Test`) in `force-app/test/default/classes`, one method per test case, run in the test org. Data rolls back automatically, so nothing is left in the org. These classes are not released |
| Auto (query) | Configuration: fields, picklists, permissions, reports | Read-only `sf data query` / `sf sobject describe` |
| Manual | UI look, emails, real Google Drive or other systems, mobile | A short script for QA in the report ("Manual – pending QA") |

If `test_org` is different from `build_org`, it first deploys the build there from
`manifest/<REQ-ID>-package.xml`. That sets up testing; it is not a release.

**When a test fails**, the tester investigates and writes a **defect card**: expected vs
actual, evidence (the assertion or error), the likely cause with file and line, a suggested
fix and how to verify. Defect types:
- **Code defect**: goes to the developer (`/fix`).
- **Plan gap**: the plan is wrong or missing something; a human decides.
- **Environment**: setup missing in the test org (e.g. a Human task); a human acts.

**Fix loop**
1. `/fix <plan>`: the developer reproduces each Code defect with a unit test first, fixes the
   root cause in the build org, and sets the defect to `Fixed – ready for retest`.
2. `/test <plan> retest`: the tester reruns those test cases plus related ones, then closes
   or reopens each defect.
3. Or run **`/test-and-fix <plan>`** to repeat steps 1–2 automatically until the result is
   Passed, or until `tester.max_fix_cycles` is reached (then the defect becomes `Needs human`).

Defect statuses: Open → Fixed – ready for retest → Closed (or Reopened / Cannot reproduce / Needs human).
Only the tester closes defects. The developer never edits the tester's tests.

**Config (`tester:` section)**
| Field | Meaning |
|---|---|
| `require_build_complete` | Don't test until the build log says it's ready |
| `functional_tests_path` | Where the tester's scenario test classes go |
| `deploy_build_to_test_org` | Copy the build to the test org first when it differs from the build org |
| `max_fix_cycles` | Fix/retest loops before handing a defect to a human |

---

## 10. Browser handoffs (UI checks and Setup steps): sf-browser

Some work can't be done from the CLI: OAuth sign-in for Named Credentials, Setup
screens with no metadata, and checking what a page actually shows or allows. For these,
the developer or tester writes a **handoff request** (an MD file with exact steps,
expected results and what to capture). **sf-browser** carries it out in your Chrome and
writes a **result** MD file. The agent that asked then reads the result, checks it and
decides what it means. The format is in `planner-config/handoff-template.md`.

```
plans/<CODE>/handoffs/
  TEST-REQ-001_HO-01_request.md   ← written by sf-developer or sf-tester
  TEST-REQ-001_HO-01_result.md    ← written by sf-browser (or Claude in Chrome / a person)
  HO-01_s2.png                    ← screenshots captured as evidence
```

**One-time setup (per machine)**
1. Install the **Claude in Chrome** extension (version 1.0.36 or later) and sign in to the
   same Claude account and organization as Claude Code.
2. In the Claude Code panel in VS Code, type `/chrome` and turn on **Enabled by default**,
   or type `@browser` in a session when you need it. Claude Code must be signed in with
   `/login` (a Pro/Max/Team/Enterprise plan); it doesn't work with an API key.
3. In Chrome, log in to your sandbox(es) once. sf-browser uses Chrome's existing login,
   so no passwords go into any file. If a login page or MFA code appears, it pauses for you.

**Flow**
1. `/build` or `/test` writes a request and marks the task or test case *Waiting for
   handoff* / *Waiting for browser result*.
2. `/handoff`: sf-browser runs every waiting request in Chrome and writes the result files.
   Claude Code asks permission the first time it acts on the Salesforce site.
3. `/build` or `/test` again: the agent reads the result, checks it (with the CLI where it
   can), and continues, or raises a defect with the screenshot as evidence.
`/test-and-fix` runs `/handoff` automatically when the tester is waiting for browser results.

**Who decides what**
| sf-browser (executor) | sf-developer / sf-tester (requesters) |
|---|---|
| Follows steps exactly, records facts and screenshots | Write exact steps and expected values |
| Stops if the org host is wrong or it looks like production | Decide pass/fail and what to do next |
| Never fixes, improvises or uses the CLI | Verify the result with the CLI where possible |

**Without Chrome connected:** paste the request into the Claude in Chrome side panel (or
give it to a person) and save the answer as the `_result.md` file in the same folder.
The agents treat it the same way.

**Test data from browser runs** persists, unlike Apex tests, so it always uses the
`ZZTEST_<REQ-ID>_` prefix and each request ends with Clean-up steps.

**Tip:** add `.sf-tester-tmp/` (the tester's metadata scratch folder) to `.gitignore` and
`.forceignore`.

---

## 11. Team skills

Your team can add Claude Code skills in `.claude/skills/<name>/SKILL.md` (project) or
`~/.claude/skills/<name>/SKILL.md` (your machine). Every agent **must** look for skills before it
works, load the ones whose description fits the work, follow them, and record which it used:
- **sf-planner:** `Skills applied:` in the plan header
- **sf-developer:** a `Skills:` line in each task's build-log entry, re-checked for every task
- **sf-tester:** `Skills:` in the test report header for each cycle
- **sf-browser:** `Skills:` in each result file

Skills kept in a git repo (open source or shared across the company) are added as a pointer and downloaded at a pinned version with `sf-agents skills add` / `sf-agents skills sync`. Agents treat them like team skills and never download anything themselves.

To force or block a skill, use the `skills:` section of `project-config.yaml`. If a skill conflicts
with proven org facts, the approved plan or org standards, the stronger one wins and the conflict
is recorded. See `.claude/skills/README.md` for how to write skills the agents will pick up.

---

## 12. Troubleshooting
| Problem | Fix |
|---|---|
| Planner stops: org not connected | Run `sf org login web --alias <alias>` and `sf org list`, then `/plan` again. Say "plan offline" only if you accept an unchecked plan |
| Developer stops: plan gap, org changed | Someone changed a component after planning. Re-run `/plan` or update the plan, re-approve, then `/build` |
| `sf` command says org not found | Run `sf org list`; the alias in `orgs` must match exactly. Log in again if it has expired |
| `/build` says plan is not approved | Change the plan's Status line to `Approved` after review |
| Task Failed: plan gap | Fix the plan (or re-run `/plan`), then `/build <plan> T-xx` |
| `/test` says build not ready | Finish the build (`/build`) until the build log says "Complete, ready for testing" |
| Defect keeps reopening | After `max_fix_cycles` it becomes `Needs human`; read its Retest notes, which often point to a plan or environment difference |
| `/handoff` says no browser tools | Type `/chrome` in Claude Code, connect the extension (same Claude account and organization), then rerun. Or paste the request into the Claude in Chrome side panel |
| Browser handoff stopped: wrong org | Log in to the right sandbox in Chrome; check the request's org host matches `sf org display` |
| Agent not found | Make sure you start `claude` in the repo root (where `.claude/` is). Run `/agents` to list agents |
| Agent stops asking you to fill config | `<CHANGE_ME>` values are still in the REQUIRED section |
| Plan is too generic | Add acceptance criteria and volumes to the requirement, retrieve metadata into `force-app`, enrich `org-standards.md` |
| Plan is too long | Check that `features.integrations` lists only systems this requirement uses; the agent already targets ~250 lines |
| Need RACI / timeline / hypercare | Add them to `planner.extra_sections` |
| Permission prompts | Approve once, or adjust `.claude/settings.json` (keep the deny list) |
