# Org learnings

Verified facts about how this project's orgs behave. They are found during planning,
building or testing, and they apply to every future requirement in this project.
**One file per project** (it is project-specific, like `project-config.yaml`).
Don't copy it to another project unless the orgs are the same.

How the agents use it:
- **sf-planner** reads it before designing. Each Active entry overrides general
  Salesforce knowledge and earlier plans, and can be cited as evidence in a plan's
  "Org facts verified" table by its ID.
- **sf-developer** and **sf-tester** add an entry when they prove the org behaves
  differently from what a plan assumed, or find something every future plan should know.

Rules for entries:
- Each entry needs evidence: a deploy or test-run ID, a query and its result, or a file.
  Never add a guess.
- Write the fact as a rule for future plans ("Flow $Record references need the
  `abc__` prefix"), not as a story.
- Never delete an entry. If a later finding disproves it, set Status to
  `Superseded by L-xx` and add the new entry.
- Keep it short: one row per fact. If two entries say the same thing, supersede one.

| ID | Status | Org | Applies to | Fact (rule for future plans) | Evidence | Found by / date |
|---|---|---|---|---|---|---|
