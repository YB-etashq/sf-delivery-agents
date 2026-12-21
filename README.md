# sf-delivery-agents: add the AI delivery agents to any Salesforce project

**Step-by-step setup (Command Palette flow): see [SETUP-GUIDE.md](SETUP-GUIDE.md).**

One command adds the planner, developer, tester and browser agents for Claude Code to an
SFDX project and sets up its `project-config.yaml`. No more copying files by hand.

```
SFDX: Create Project  →  Tasks: Run Task → "Salesforce: Add AI Delivery Agents"  →  answer 5 questions  →  /plan
```

---

## 1. One-time setup: the company (whoever maintains the agents)

1. Put this folder in a company Git repo, e.g. `github.com/<your-org>/sf-delivery-agents`
   (private is fine).
2. When you improve an agent, edit the files under `template/`, raise `"version"` in
   `package.json` (e.g. 1.0.0 → 1.1.0), and push.
3. Edit `template/planner-config/org-standards.md` once with your company rules, so every
   new project starts with them.

## 2. One-time setup: each developer's machine

**a) Install the command** (Node 18+ is already there if you installed Claude Code with npm):
```bash
npm install -g git+https://github.com/<your-org>/sf-delivery-agents.git
sf-agents help
```
(From a local copy instead: `npm install -g ./sf-delivery-agents`)

**b) Add it to the VS Code Command Palette.** Run `sf-agents setup-vscode` once; the seven Salesforce tasks then work in every project.

**c) Optional keyboard shortcut.** `Ctrl+Shift+P` → **Preferences: Open Keyboard Shortcuts (JSON)**, add:
```json
{ "key": "ctrl+alt+a", "command": "workbench.action.tasks.runTask", "args": "Salesforce: Add AI Delivery Agents" }
```

## 3. Every new project

1. `Ctrl+Shift+P` → **SFDX: Create Project** (or open an existing SFDX project), as usual.
2. Optional but recommended: authorise your sandbox first (`SFDX: Authorize an Org`, or
   `sf org login web --alias <alias> --instance-url https://test.salesforce.com`), so the
   installer can list it.
3. `Ctrl+Shift+P` → **Tasks: Run Task** → **Salesforce: Add AI Delivery Agents**.
4. Answer the questions in the terminal (press Enter to accept the default):
   - project name, project code, client, one-line description
   - build org: picked from your connected orgs (production orgs are never offered)
   - test org: the same as build, or another org
   - deployment method: SF CLI without Git, Git CI/CD, change sets, DevOps Center, or hybrid
5. Open `planner-config/project-config.yaml` and fill in the rest (packages, trigger
   pattern, logger, integrations).
6. Put a requirement in `requirements/<CODE>/`, start a **new** Claude Code conversation,
   and run `/plan requirements/<CODE>/<file>.md`.

The same works for an **existing** project: open it and run the task.

## 4. What it adds to the project

| Path | What | On `update` |
|---|---|---|
| `.claude/agents/` | sf-planner, sf-developer, sf-tester, sf-browser | replaced with the new version |
| `.claude/commands/` | /plan, /build, /fix, /test, /test-and-fix, /handoff | replaced |
| `.claude/settings.json` | safety rules (asks before deploys, blocks PROD-risky commands) | **merged**: your rules kept, kit rules added, kit "deny" rules always win |
| `CLAUDE.md` | agent workflow section between `sf-agents:start/end` markers | only that section replaced; your text kept |
| `planner-config/plan-template.md`, `handoff-template.md`, `AGENTS-GUIDE.md` | formats and the full guide | replaced |
| `planner-config/project-config.yaml` | project settings, filled from your answers | **never touched** (warns if a new section is missing) |
| `planner-config/org-learnings.md` | verified org facts | **never touched** |
| `planner-config/org-standards.md` | company rules | kept; replaced only with `--standards` |
| `requirements/<CODE>/`, `plans/`, `manifest/` | folders | kept |
| `.claude/skills/` | your team's skills (+ a README on writing them) | **never touched**: your skills are yours |
| `.gitignore`, `.forceignore` | adds `.sf-planner-tmp/`, `.sf-tester-tmp/` | adds only what's missing |
| `.claude/sf-agents-version` | installed kit version | updated |

## 5. Updating projects when the agents improve

```bash
npm install -g git+https://github.com/<your-org>/sf-delivery-agents.git   # get the latest kit
```
Then in each project: `Ctrl+Shift+P` → **Tasks: Run Task** → **Salesforce: Update AI Delivery Agents**
(or `sf-agents update`). Start a new Claude Code conversation afterwards.
Use **Salesforce: AI Delivery Agents Status** (`sf-agents status`) to see which version a project has.

## 5b. Team skills

Add skills to a project's `.claude/skills/<name>/SKILL.md` (or `~/.claude/skills/` for all your
projects). All agents check for skills before they work and load the ones that fit. Details are in
`.claude/skills/README.md`, which the installer adds. To share a skill with every new project,
add it to the kit under `template/.claude/skills/<name>/` and list its file in `PROJECT_OWNED` in
`bin/sf-agents.js`; it's then copied once and never overwritten.

**Skills from git repos:** `sf-agents skills add <git-url> --ref <tag> --path <folder> [--include a,b] [--prefix none]` adds a
pointer and installs that repo's skills; `sf-agents skills sync` refreshes them after you change
`ref:`; `sf-agents skills` lists everything. Details are in `.claude/skills/README.md`.

## 6. Command reference

```
sf-agents init      add the agents and set up project-config.yaml
sf-agents update    refresh agent files (keeps your config and learnings)
sf-agents status    show what is installed and the version
sf-agents setup-vscode   add the Salesforce tasks to the VS Code Command Palette (once per machine)
sf-agents retrieve  download the build org's metadata into force-app
sf-agents skills preset salesforce|salesforce-core|salesforce-all   install/switch Salesforce skill sets (presets/skills.json)
sf-agents skills available [--filter word]   list every skill in a pointer's repo
sf-agents skills [add <git-url> | sync [name]]   list / add / sync skills kept in git repos

--yes                 accept defaults, ask nothing (e.g. for scripts)
--force               run outside an SFDX project
--name "<name>" --code <CODE> --client "<client>"
--build-org <alias> --test-org <alias>
--deploy-method sfdx_no_git|git_cicd|change_sets|devops_center|hybrid
--standards           (update) also replace org-standards.md
```
Example without questions:
`sf-agents init --yes --name "Acme CPQ" --code ACME --client Acme --build-org ACME_DEV --deploy-method git_cicd`

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| `sf-agents: command not found` (or "not recognized" on Windows) | Reinstall with `npm install -g ...`; check that `npm prefix -g` (Windows: `%AppData%\npm`) is on PATH; restart VS Code |
| Task not in the list | It must be a **User** task (Tasks: Open User Tasks), not one in a project's `.vscode/tasks.json` |
| "does not look like a Salesforce project" | Open the folder that contains `sfdx-project.json` in VS Code |
| No orgs offered | Authorise the sandbox first (`sf org list` should show it), or type the alias when asked |
| `/plan` not available after install | Start a new Claude Code conversation (or Developer: Reload Window) |
| PowerShell blocks the script ("running scripts is disabled") | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or set the terminal to Command Prompt |
