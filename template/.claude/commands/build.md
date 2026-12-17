---
description: Build tasks from an approved sf-planner plan using the sf-developer agent
argument-hint: [plan file] [optional task IDs, e.g. T-01 or T-02 to T-04]
---

Use the **sf-developer** subagent to build from a plan.

Input: $ARGUMENTS

- If a plan file is given, use it. Otherwise use the newest `*_plan.md` for this project.
- If task IDs are given, build only those. Otherwise build the next pending tasks
  (as many as `developer.tasks_per_run` in the config).

When the subagent finishes, show me the task status table, test and coverage results,
what needs a person, and the next task.
