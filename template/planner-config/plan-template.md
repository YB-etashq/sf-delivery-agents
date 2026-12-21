# <REQ-ID>: <Title> — Plan

**Project:** <code> · **Date:** YYYY-MM-DD · **Status:** Draft – awaiting review <!-- reviewer changes to: Approved --> · **Source:** <requirement file>
**Deploy method:** <deployment_method> · **Effort:** <total> <unit> (incl. <x>% contingency) · **Duration:** ~<n> sprints
**Org checked:** <org name> (<alias>) on YYYY-MM-DD HH:MM <!-- or "NO, offline plan" -->
**Skills applied:** <skill names, or "none found">

---

## 1. Summary
<!-- Max 5 lines. What the business wants, what we will build, the main decision. -->

## 2. Requirements
<!-- One row per requirement. Plain words, max ~15 words each. -->
| ID | Requirement | Priority |
|---|---|---|
| R-01 | | Must |

## 3. Open questions & assumptions
<!-- Only the important ones (max ~8). "Blocks" = task IDs that cannot start until answered.
     Leave "Answer" empty; a reviewer fills it in. The developer agent builds blocked tasks only once it is answered. -->
| ID | Question or assumption | Owner | Blocks | Answer |
|---|---|---|---|---|
| Q-01 | | | T-03 | |
| A-01 | Assumed: | — | — | |

## 4. Approach
<!-- 1-2 lines per requirement or group of requirements. Only state a rejected alternative when the choice is not obvious. -->
- **R-01, R-02:** <approach>

```mermaid
%% Optional: include ONLY if there is an integration or a multi-step async flow. Max ~10 nodes.
```

### Org check
<!-- Planner step 1b: live state of every component this requirement touches, checked in the org (not just local files). -->
| Component | In org now | Local force-app | Drift / note |
|---|---|---|---|
| `Account` (object) | 1 trigger, 1 active record-triggered flow, 2 validation rules | same | — |

### Org facts verified
<!-- One row per metadata type in section 5 (planner check 1). Evidence = an org-learnings ID, a file, a query or a retrieve
     from THIS org; never "as in an earlier requirement". If it can't be proven now, name the probe task. -->
| Metadata type | Fact (references, namespace, API version) | Evidence | Probe task |
|---|---|---|---|
| Flow | | | — |

### Controls vs real users
<!-- Planner check 2: one row per "cannot / only / must" requirement. -->
| Req | Control used | Who meets it | Who can bypass it | Decision / question |
|---|---|---|---|---|
| R-03 | | | | |

### In-between states
<!-- Planner check 5: what users, existing tests, integrations or data loads can't do between tasks (and during release).
     Write "None" if the task order avoids every gap. -->
| After task | Until task | Who / what is affected | Impact |
|---|---|---|---|
| | | | |

## 5. Components
<!-- The single list of everything to create or change. The developer agent builds exactly this list. -->
| # | Type | API name | New / Change | Purpose | Req |
|---|---|---|---|---|---|
| C-01 | CustomField | `Object__c.Field__c` (Type) | New | | R-01 |

## 6. Build tasks (in build order)
<!-- One card per task. A task = something one developer can finish and unit-test in ≤ 1 day.
     Keep this exact format; the developer agent reads it. -->

### T-01 · <short title>
- **Components:** C-01, C-02
- **Do:** <1-3 lines, concrete: what to build and how>
- **Done when:**
  - <testable acceptance criterion>
  - <runtime proof if the task deploys behaviour: named test method that runs the path and asserts the result, or "deployed inactive; activated in T-xx">
  - <existing tests still pass: classes that touch the same object, if any>
- **Depends on:** — · **Blocked by:** — · **Estimate:** <n> <unit> · **Owner:** <role> | browser | human

## 7. Tests
<!-- For the testing agent / QA, run in the test org after the build is complete. Key scenarios only (max ~15).
     How: Auto = Apex scenario test, read-only query or retrieved metadata;
          Browser = needs the screen (UI behaviour, LWC/VF output, real external system), run as a browser handoff;
          Manual = needs a person's judgement or a device (mobile, email reply, business acceptance).
     Unit-test details belong in each task's "Done when".
     Every "cannot / only / must" requirement needs a test that TRIES the forbidden action as the real persona
     (same profile and permission sets, admins included if they are the users), using a method that can prove that control
     (validation rule → Apex runAs DML; FLS → runAs + USER_MODE DML; layout/UI → Browser). A settings-only check can be added, never used alone. -->
| ID | Scenario | Setup / test data | Steps | Expected result | Req | How |
|---|---|---|---|---|---|---|
| TC-01 | | | | | R-01 | Auto |

## 8. Deployment checklist
<!-- For the release step, after testing passes. Not run by the developer agent. -->
<!-- Numbered and short. Follow the project's deployment method. Manual steps include their Setup click path. -->
**Before**
1.
**Deploy**
1.
**After**
1.
**Rollback**
1.

## 9. Top risks
<!-- Max 5. -->
| Risk | Mitigation |
|---|---|
| | |
