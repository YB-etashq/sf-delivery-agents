---
description: Run the plan's test cases (section 7) with the sf-tester agent, or retest fixed defects
argument-hint: [plan file] [optional: retest | TC-IDs]
---

Use the **sf-tester** subagent.

Input: $ARGUMENTS

- If a plan file is given, use it. Otherwise use the newest `*_plan.md` for this project.
- "retest" → retest the defects marked `Fixed – ready for retest` plus their regression set.
- Test case IDs (e.g. TC-03 TC-05) → run only those.
- Otherwise → run every test case in the plan's section 7.

When the subagent finishes, show me the result line, the counts, the open defects
(ID, title, type, severity, likely cause) and the next step.
