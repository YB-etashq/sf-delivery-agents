---
description: Run the full test → fix → retest loop between sf-tester and sf-developer until tests pass or a human is needed
argument-hint: [plan file]
---

Run the test-and-fix loop for: $ARGUMENTS
(If no plan file is given, use the newest `*_plan.md` for this project.)

Read `tester.max_fix_cycles` from `planner-config/project-config.yaml` (default 3). Then repeat:

1. **Test.** Use the **sf-tester** subagent. In cycle 1, run all test cases. In later
   cycles, tell it to "retest".
2. **Decide**, from the test report:
   - Result **Passed** → stop. Report: ready for release, plus any pending manual checks.
   - Result **Waiting for browser results** → use the **sf-browser** subagent to run the
     waiting handoff requests (Chrome must be connected; if it isn't, stop and ask me to
     connect it with `/chrome`). Then run the sf-tester subagent again to evaluate the
     results, and decide again. This doesn't count as a fix cycle.
   - Only `Plan gap`, `Environment` or `Needs human` defects open → stop. Report what a
     person must do.
   - **Code defects** Open or Reopened → go to step 3.
   - Cycle count reached `max_fix_cycles` → stop. Report the defects still open and why
     the loop isn't converging.
3. **Fix.** Use the **sf-developer** subagent in fix mode for the open Code defects. Pass
   it the defect IDs. The full details are in the test report. If it raises browser
   handoffs, run them with sf-browser, then run sf-developer again to verify the results.
4. Go back to step 1 with "retest".

Rules:
- Never deploy to production. Each agent uses only its own org (developer → build org,
  tester → test org; sf-browser only the org host named in the request).
- Don't edit code, tests or reports yourself. Only the subagents do that.
- Stop and ask me if either agent reports a pre-flight failure.

At the end, show a short table per cycle (tests passed/failed, defects opened/fixed/closed)
and the final result and next step.
