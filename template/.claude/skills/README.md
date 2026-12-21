# Team skills for the delivery agents

Put your team's skills here, one folder per skill:

```
.claude/skills/
  apex-trigger-framework/SKILL.md
  lwc-conventions/SKILL.md
  apex-test-data-factory/SKILL.md
  salesforce-ui-navigation/SKILL.md
```

All four agents (sf-planner, sf-developer, sf-tester, sf-browser) **must** check this folder
(and `~/.claude/skills/` on your machine) before they work. They load every skill whose
`description` fits the work, follow it, and record which skills they used: in the plan header,
each build-log task, the test report, and handoff results.

## Writing a skill the agents will pick up

```markdown
---
name: apex-trigger-framework
description: Use when creating or changing Apex triggers or trigger handler classes in this org. Covers our one-trigger-per-object handler pattern, bypass settings and recursion guard.
---

# Apex trigger framework
1. One trigger per object, named `<Object>Trigger`, with logic in `<Object>TriggerHandler`.
2. ...
```

- **The description decides when it's used.** Name the work it applies to (metadata types,
  objects, testing, UI navigation, an integration). Agents match on it.
- **Be specific and testable:** naming, patterns, "always / never" rules, examples.
  Put long references in extra files in the same folder and point to them from SKILL.md.
- **Don't** add `disable-model-invocation: true` unless the skill should only be run by
  hand. Agents skip those unless `project-config.yaml` names them.

## Skills kept in a git repo (open source or company-shared)

Don't copy them by hand. Add a **pointer** and let `sf-agents` download a pinned version:

```bash
sf-agents skills add https://github.com/<owner>/<repo>.git --name apex-skills --ref v1.2.0 --path skills
# only some skills, keeping their original folder names:
sf-agents skills add https://github.com/<owner>/<repo>.git --name apex-skills --ref v1.2.0 --path skills --prefix none --include skill-a,skill-b
```

That creates `.claude/skills/apex-skills/SKILL.md`, a pointer you can also write by hand:

```markdown
---
name: apex-skills
description: Pointer to skills kept in a git repo. Not a skill itself; installed by "sf-agents skills sync".
disable-model-invocation: true
source: https://github.com/<owner>/<repo>.git
ref: v1.2.0              # tag or commit. Always pin it.
path: skills             # folder in the repo that holds the skill folders (empty = whole repo)
prefix: apex-skills      # installed as .claude/skills/apex-skills-<skill>/ ("" = original names)
include: []              # only these skill folders, e.g. [apex-patterns] (empty = all)
---
```

Then run `sf-agents skills sync` (or the VS Code task **Salesforce: Sync Skills from Git**). It:
- clones the repo at `ref` and copies every folder that has a `SKILL.md` into `.claude/skills/`, so
  Claude Code and the agents load them like any other skill
- marks each installed folder with `.sf-skill-source.json` (source, ref, commit) and records
  everything in `.claude/skills/skills-lock.json`. Commit both, so the whole team uses the same versions.
- warns if a skill grants itself tools without asking (`allowed-tools`); **BROAD** grants such as
  plain `Bash` can get around the agents' "ask before deploy" rules, so leave those out of `include` unless you trust them
- warns if a skill contains scripts (review them: agents may run what a skill tells them to),
  has no description, or clashes with a team skill of the same name (the team skill is kept)
- on the next sync, replaces only what that pointer installed. To upgrade, change `ref:` and sync.

Private repos work with your normal git login. Agents never download skills themselves; they only
read what's installed. `sf-agents skills` lists every skill and where it came from.

**Before you pin a new version, read what changed.** A skill is instructions your agents follow.

### Presets, wildcards and "all"

- `sf-agents skills preset salesforce` (28 starter skills), `salesforce-core` (~66) or
  `salesforce-all` (~224, every cloud). All of them skip risky skills. Running another preset
  switches the list; `--reset` restores a preset's original list.
- In a pointer, `include:` and `exclude:` take exact names or wildcards: `platform-*`,
  `service-omni-*`, or `"*"` for everything. An empty `include: []` also means everything.
- `skip-broad: true` never installs skills whose `allowed-tools` grant shell or deploy access.
  To allow one after review: set `skip-broad: false` and list it by exact name.
- After every sync, the installer writes `SKILLS-INDEX.md` here: one line per skill. With many
  skills, Claude Code's own skill list drops descriptions to save space; the agents read this
  index instead. Rebuild it any time with `sf-agents skills index`.

## Forcing or blocking skills

In `planner-config/project-config.yaml`:

```yaml
skills:
  always: ["company-apex-patterns"]     # every agent loads it
  developer: ["apex-trigger-framework"] # only the developer always loads it
  never: ["old-deploy-process"]         # agents must not use it
```

## Precedence if a skill disagrees

Proven org facts (`org-learnings.md`) → the approved plan → `org-standards.md` → skills →
general knowledge. Agents follow the stronger one and record the conflict, so update the
skill (or the standards) when you see one.

This README and SKILLS-INDEX.md are not skills (no SKILL.md), so they aren't loaded as skills.
Skills here belong to the project: `sf-agents update` never changes or deletes them.
