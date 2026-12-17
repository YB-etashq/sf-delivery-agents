---
description: Create a full Salesforce delivery plan from a requirement using the sf-planner agent
argument-hint: [path to requirement file or folder, or paste the requirement text]
---

Use the **sf-planner** subagent to create a delivery plan.

Requirement input: $ARGUMENTS

If no input was given, use every file in the `paths.requirements_dir` folder from
`planner-config/project-config.yaml`.

When the subagent finishes, show me the saved file path, the summary, the top
risks and the blocking open questions.
