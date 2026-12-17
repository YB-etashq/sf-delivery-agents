---
description: Send defects from the test report to the sf-developer agent to fix in the build org
argument-hint: [plan file] [optional DEF-IDs, e.g. DEF-01 DEF-03]
---

Use the **sf-developer** subagent in **fix mode**.

Input: $ARGUMENTS

- If a plan file is given, use it. Otherwise use the newest `*_plan.md` for this project.
- If defect IDs are given, fix only those. Otherwise fix every defect in the test report
  with Type `Code defect` and Status `Open` or `Reopened`, most severe first.

When the subagent finishes, show me each defect with its new status and a one-line fix
summary, and remind me to run `/test <plan> retest`.
