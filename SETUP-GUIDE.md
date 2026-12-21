# Setup guide: from "SFDX: Create Project" to agents and skills

Everything is done from the VS Code **Command Palette** (`Ctrl+Shift+P`, Mac: `Cmd+Shift+P`).
You never clone a repository by hand:
- the **agents** are installed straight from `https://github.com/YB-etashq/sf-delivery-agents.git`
- the **skills** are downloaded straight from `https://github.com/forcedotcom/sf-skills.git`

You can follow this guide yourself, or open Claude Code in VS Code and say:

> Follow SETUP-GUIDE.md step by step.

---

## How to read this guide

| Mark | Meaning |
|---|---|
| **[YOU]** | Clicks in VS Code or a browser login. Only a person can do these |
| **Claude can do it:** | The same step as one terminal command, for Claude Code or for anyone who prefers the terminal |
| **Check** | How to confirm the step worked. Don't continue until it does |

### Instructions for Claude Code
If you are Claude Code following this guide:
1. **Ask first.** Before Part 2, ask the user (AskUserQuestion) for: project name, project code
   (capitals and numbers, no spaces), client, project folder name and parent folder, build org
   alias, test org alias (or "same"), and deployment method (`sfdx_no_git`, `git_cicd`,
   `change_sets`, `devops_center` or `hybrid`). Never guess an org alias.
2. **Who does what.** You can't press `Ctrl+Shift+P`. For every step, tell the user the
   Command Palette clicks, **or**, if they prefer, run the "Claude can do it" command. Browser
   logins are always done by the user: start the command, then wait until they confirm.
3. **Order and checks.** Work in order and run each **Check**. If one fails, stop, show the
   output and the matching Troubleshooting row, and ask how to continue.
4. **Safety.** Never connect, deploy to or change a production org, never use `--force`, and
   don't edit files in `.claude/agents/`, `.claude/commands/` or skill folders that came from git.
5. **Finish** with the Final checklist as a table: item, result, notes.

---

## Part 1. Once per computer (about 10 minutes)

### 1.1 Install the apps  [YOU]
| App | Where |
|---|---|
| Node.js 18 or later (LTS) | https://nodejs.org |
| Git | https://git-scm.com |
| VS Code | https://code.visualstudio.com |
| **Salesforce Extension Pack** | VS Code → Extensions (`Ctrl+Shift+X`) → search "Salesforce Extension Pack" → Install |
| **Claude Code** (by Anthropic) | VS Code → Extensions → search "Claude Code" → Install, then sign in |
| Chrome + **Claude in Chrome** (optional, for UI testing) | Chrome Web Store → "Claude in Chrome". Sign in with the same Claude account |

Restart VS Code after installing.

### 1.2 Install the Salesforce CLI and the agents command
Open a terminal in VS Code (**Terminal → New Terminal**, or `` Ctrl+` ``) and run:

```
npm install -g @salesforce/cli
npm install -g git+https://github.com/YB-etashq/sf-delivery-agents.git
```

The second command downloads the agents directly from the GitHub repo; there's nothing to clone.

**Check:** `sf --version` prints a version, and `sf-agents help` starts with `sf-agents v1.5.0`
or later. (If it's older, the repo needs updating: see Part 5.)

### 1.3 Put the Salesforce tasks in the Command Palette
In the same terminal:

```
sf-agents setup-vscode
```

This adds nine tasks to VS Code. Your own VS Code tasks are kept.

**Check:** `Ctrl+Shift+P` → **Tasks: Run Task** lists:

| Task | What it does |
|---|---|
| Salesforce: Add AI Delivery Agents | Adds the agents to the open project |
| Salesforce: Retrieve Org Metadata | Downloads your org's metadata into the project |
| Salesforce: Add Salesforce Skills (sf-skills) | Installs Salesforce's official skills (starter set) |
| Salesforce: Add Core Salesforce Skills (sf-skills) | Installs all core platform skills (~66) |
| Salesforce: Add ALL Salesforce Skills (sf-skills) | Installs every skill for every cloud (~224) |
| Salesforce: Show Available Skills | Lists every skill you could add |
| Salesforce: Sync Skills from Git | Re-installs skills after you change the skill list |
| Salesforce: Update AI Delivery Agents | Updates the agents to the newest version |
| Salesforce: AI Delivery Agents Status | Shows what's installed in this project |

If they don't appear: `Ctrl+Shift+P` → **Developer: Reload Window**.

### 1.4 Connect Claude Code to Chrome (optional)  [YOU]
In the Claude Code panel type `/chrome` and turn on **Enabled by default**. This is needed
only for the browser steps the agents use for UI testing.

---

## Part 2. Every new project

### Step 1. Create the project  [YOU]
1. `Ctrl+Shift+P` → **SFDX: Create Project**
2. Choose **Standard**
3. Type the project folder name (e.g. `salpay`) and press Enter
4. Pick the parent folder → **Create Project**
5. VS Code opens the new project in a window. **Do every following step in that window.**

**Claude can do it:** `sf project generate --name <folder-name> --template standard --output-dir <parent-folder>`
(then the user opens that folder with **File → Open Folder**).

**Check:** the Explorer shows `force-app`, `manifest` and `sfdx-project.json`.

### Step 2. Connect your sandbox  [YOU]
1. `Ctrl+Shift+P` → **SFDX: Authorize an Org**
2. Choose **Sandbox** (or **Custom** and paste your sandbox's My Domain URL)
3. Type an alias, e.g. `SALPAY_DEV`, and press Enter
4. Log in to the **sandbox** in the browser that opens, and click **Allow**
5. Repeat for a separate test org, if you have one

**Claude can do it:** `sf org login web --alias <alias> --instance-url https://test.salesforce.com`
(the user still logs in in the browser).

**Check:** the alias appears in the VS Code status bar (bottom left), and `sf org list` shows it as Connected.
**Never authorise a production org here.** Agents don't need it; a person deploys to production.

### Step 3. Add the agents  [YOU]
1. `Ctrl+Shift+P` → **Tasks: Run Task** → **Salesforce: Add AI Delivery Agents**
2. Answer the questions in the terminal panel (press Enter to accept the value in [brackets]):

| Question | Example |
|---|---|
| Project name | Salary and Payment Automation |
| Project code | SALPAY |
| Client / business unit | EtashQ (internal) |
| One-line description | Payroll and reimbursement automation |
| Build org | pick the sandbox from Step 2 (production orgs are never shown) |
| Is the test org the same? | y, or n and pick it |
| Deployment method | 1 = SF CLI without Git, 2 = Git + CI/CD, 3 = change sets, 4 = DevOps Center, 5 = mix |

**Claude can do it:** `sf-agents init --yes --name "<name>" --code <CODE> --client "<client>" --build-org <alias> --test-org <alias> --deploy-method <method>`

**Check:** **Tasks: Run Task → Salesforce: AI Delivery Agents Status** shows every file with ✓.
The Explorer now has `.claude/`, `planner-config/`, `requirements/<CODE>/`, `plans/` and `CLAUDE.md`.

### Step 4. Download your org's metadata  [YOU]
`Ctrl+Shift+P` → **Tasks: Run Task** → **Salesforce: Retrieve Org Metadata**

It lists everything in the build org and downloads it into `force-app`, so the agents can read
your org. Large orgs can take several minutes.

**Claude can do it:** `sf-agents retrieve`

**Check:** `force-app/main/default/` contains folders such as `objects` and `classes`.

### Step 5. Add Salesforce's skills  [YOU]
`Ctrl+Shift+P` → **Tasks: Run Task** → pick **one** of:

| Task | Installs | When to choose it |
|---|---|---|
| **Salesforce: Add Salesforce Skills (sf-skills)** | **28** hand-picked skills: Apex, tests, objects, fields, validation rules, Flow, LWC, permissions, sharing, reports, integrations, SOQL, Code Analyzer | Recommended to start; smallest and fastest |
| **Salesforce: Add Core Salesforce Skills (sf-skills)** | **~66**: every platform, Flow, LWC, LDS, integration, Code Analyzer and SLDS skill | Core platform development, broader coverage |
| **Salesforce: Add ALL Salesforce Skills (sf-skills)** | **~224**: every skill for every cloud (Agentforce, Service, Commerce, Field Service, Industries, OmniStudio, Data 360…) | Projects across many clouds |

All three come from `forcedotcom/sf-skills` version 1.75.0 and **skip skills that give themselves
shell or deploy access without asking** (about 51 in the full repo), because those would get
around the agents' "ask before deploying" safety rules. You can switch between the three at
any time: running another one replaces the list (your previous list is saved as
`.claude/skills/sf-skills/previous-pointer.md.txt`). Your team's own skills are never touched.

**Claude can do it:** `sf-agents skills preset salesforce` (or `salesforce-core`, or `salesforce-all`)

**Check:** the output ends with `= <n> skill(s) installed from sf-skills` and
`SKILLS-INDEX.md written`. The **Status** task lists the skills as `from git (sf-skills @ …)`.

**Many skills and Claude Code:** with hundreds of skills, Claude Code's own skill list keeps
only part of each description (it has a fixed space budget). The agents don't depend on that
list: they read `.claude/skills/SKILLS-INDEX.md`, a short one-line-per-skill index that the
installer writes, and load only the few skills the current work needs.

### Step 6. Finish the project settings  [YOU, Claude can help]
Open `planner-config/project-config.yaml` and fill in what the questions didn't cover:
- `salesforce.edition`, `managed_packages`, `trigger_framework`, `logger`
- `features.cpq` and `features.integrations` (only systems this project touches)
- `delivery.release_window` and `component_tracker`

**Claude can help:** ask *"Fill in the salesforce and features sections of project-config.yaml
from force-app and `sf package installed list`, and show me the changes."*

Also check `planner-config/org-standards.md` once (your company rules).

### Step 7. Start working  [YOU]
1. Start a **new** Claude Code conversation (or **Developer: Reload Window**) so the agents and
   skills load.
2. Copy `requirements/_example/sample-requirement.md` into `requirements/<CODE>/`.
3. In Claude Code, run: `/plan requirements/<CODE>/sample-requirement.md`

**Check:** a plan appears in `plans/<CODE>/`, and its header shows
`Org checked: ...` (the live org was checked) and `Skills applied: ...` (skills were read).

From here the cycle is: review and approve the plan → `/build` → `/test-and-fix` → a person releases.
The full guide is in `planner-config/AGENTS-GUIDE.md`.

---

## Part 3. Working with skills later

| I want to… | Do this |
|---|---|
| See every skill I could add | **Tasks: Run Task → Salesforce: Show Available Skills**. ✓ = installed, `BROAD` = risky (see below). Claude: `sf-agents skills available --filter apex` |
| Install everything / the core set | **Tasks: Run Task → Salesforce: Add ALL Salesforce Skills** (or **Add Core Salesforce Skills**). Claude: `sf-agents skills preset salesforce-all` |
| Add more Salesforce skills | Open `.claude/skills/sf-skills/SKILL.md`, add names under `include:` (one per line, `  - skill-name`), save, then **Tasks: Run Task → Salesforce: Sync Skills from Git** |
| Add a whole area at once | Use a wildcard in `include:`, e.g. `  - service-omni-*` or `  - platform-*`. `  - "*"` means every skill |
| Leave some out | Add names or wildcards under `exclude:`, e.g. `  - education-cloud-*`, then sync |
| Allow a skipped "BROAD" skill | Only after the team has read it: set `skip-broad: false` in the pointer and list that skill by exact name in `include:`, then sync |
| Go back to a preset's original list | Claude: `sf-agents skills preset <name> --reset` |
| Remove a skill | Delete its line from `include:` and sync again |
| Add my team's own skill | Create `.claude/skills/<any-name>/SKILL.md` with a `description:` saying when to use it. No sync needed. See `.claude/skills/README.md` |
| Add skills from another git repo | Claude: `sf-agents skills add <git-url> --name <name> --ref <tag> --path <folder> --include a,b` |
| Use a newer sf-skills version | Change `ref:` in `.claude/skills/sf-skills/SKILL.md` (read the repo's CHANGELOG first), then sync |
| See what's installed | **Tasks: Run Task → Salesforce: AI Delivery Agents Status** |

**About `BROAD` skills:** some sf-skills give themselves permission to run any shell command
or deploy without asking. That gets around the agents' "ask before deploying" safety rules.
Don't add a skill marked `BROAD` unless your team has read it and agreed. If you add one by
mistake, remove it from `include:` and sync.

After adding or changing skills, start a new Claude Code conversation.

---

## Part 4. Keeping up to date

| What changed | Do this |
|---|---|
| The agents were improved in the repo | Terminal: `npm install -g git+https://github.com/YB-etashq/sf-delivery-agents.git`, then in each project **Tasks: Run Task → Salesforce: Update AI Delivery Agents**. Your config, org learnings, standards and skills are kept |
| A new version added tasks | Terminal: `sf-agents setup-vscode` |
| Sandbox refreshed | **SFDX: Authorize an Org** again (same alias), then **Salesforce: Retrieve Org Metadata** |

---

## Part 5. For the person who maintains the agents repo

Everyone installs from `https://github.com/YB-etashq/sf-delivery-agents.git`, so that repo
must hold the current kit (**v1.5.0** or later for this guide). To publish a new version
without cloning: on github.com, open the repo → **Add file → Upload files** → drag in the
kit's contents (`bin`, `template`, `presets`, `vscode`, `package.json`, `README.md`,
`SETUP-GUIDE.md`) → **Commit changes**.

To change what every project gets:
- **Company rules:** `template/planner-config/org-standards.md`
- **Skill presets (starter, core, all), their version and the skip-broad rule:** `presets/skills.json`

---

## Final checklist

| # | Item | Check |
|---|---|---|
| 1 | Apps installed | Node, Git, VS Code, Salesforce Extension Pack, Claude Code |
| 2 | Commands installed | `sf --version`; `sf-agents help` shows v1.5.0 or later |
| 3 | Tasks in Command Palette | Tasks: Run Task lists the 9 Salesforce tasks |
| 4 | Project created | `sfdx-project.json` in the open folder |
| 5 | Sandbox connected (never production) | alias in the status bar; `sf org list` |
| 6 | Agents added | Status task: all ✓ |
| 7 | Metadata downloaded | `force-app/main/default/objects` exists |
| 8 | Salesforce skills | Status task lists them "from git (sf-skills)"; `.claude/skills/SKILLS-INDEX.md` exists |
| 9 | First plan | header has `Org checked:` and `Skills applied:` |

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `sf` or `sf-agents` "not recognized" / "command not found" | Close and reopen VS Code. If it persists, check that the folder from `npm prefix -g` (Windows: `%AppData%\npm`) is on PATH |
| PowerShell: "running scripts is disabled" | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or switch the terminal to Command Prompt |
| Installing the agents fails with an authentication error | The repo is private: sign in to GitHub on this computer (e.g. `gh auth login` or GitHub Desktop), then retry 1.2 |
| `sf-agents help` shows a version below 1.5.0 | The repo has an older kit (Part 5). After it's updated, rerun the second command in 1.2 |
| Salesforce tasks missing | `sf-agents setup-vscode`, then **Developer: Reload Window** |
| `not in the repo (check spelling)` after a sync | A name in `include:` doesn't exist in that sf-skills version. Check it with **Show Available Skills** |
| A skill you need was "skipped … BROAD" | It grants itself shell/deploy access. Review it with the team; to allow it, see "Allow a skipped BROAD skill" in Part 3 |
| "does not look like a Salesforce project" | You ran a task in a window without the project open. Open the project folder (Step 1.5) |
| No org offered in Step 3 | Do Step 2 first. You can also type the alias when asked |
| Retrieve fails on some metadata types | Remove those types from `manifest/package.xml`, then run `sf project retrieve start --manifest manifest/package.xml --target-org <alias>` |
| A skill was "skipped: already exists" | A team skill has the same folder name. Rename yours, or set `prefix:` in `.claude/skills/sf-skills/SKILL.md` |
| `/plan` doesn't appear in Claude Code | Start a new conversation or **Developer: Reload Window** |
| Plan header has no `Skills applied:` | Run **Salesforce: Update AI Delivery Agents** |
