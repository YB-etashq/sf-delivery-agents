# Browser handoff format

A **handoff** is a browser job that an agent cannot do from the CLI: Setup screens that
can't be deployed, OAuth sign-ins, and checking what a page looks like or does on screen.
The agent writes a **request** file. The browser executor does the steps and writes a
**result** file. The agent then reads the result and checks it.

Files live in `plans/<CODE>/handoffs/`:
- `<REQ-ID>_HO-<nn>_request.md`: written by sf-developer or sf-tester
- `<REQ-ID>_HO-<nn>_result.md`: written by the executor (sf-browser agent, Claude in Chrome, or a person)

Who can run a request:
1. **sf-browser agent** (`/handoff`, in VS Code with Chrome connected). Writes the result file itself.
2. **Claude in Chrome side panel**: paste the request in, then save its answer as the result file.
3. **A person**: follows the same steps and fills in the result template.

---------------------------------------------------------------------
## REQUEST FORMAT

```markdown
# Handoff HO-01 · <short title>
| Field | Value |
|---|---|
| Requested by | sf-developer (task T-05) / sf-tester (TC-07, TC-08) |
| Plan | plans/<CODE>/<plan file> |
| Org | <org name> (sandbox) |
| Start URL | https://<instance>.sandbox.lightning.force.com/lightning/setup/... |
| Run as | Admin (your normal login) / user `ZZTEST Sales Rep` (use "Login as") |
| Status | Waiting for result |

## Safety rules (read first)
- Work only in the org above. Before step 1, check that the address bar host is
  exactly `<expected host>`. If it differs, or the page has no sandbox banner, STOP.
- Use the browser's existing login. Never type, read aloud or record passwords, codes,
  tokens or session links. If a login page or code appears, pause for the person.
- Do only the steps below, in order. If something doesn't match "Expected", stop that
  step, record what you saw, and continue only if the step says "continue on mismatch".
  Don't improvise, fix or change anything else.
- Records you create must start with `ZZTEST_<REQ-ID>_` and are deleted in Clean-up.
- Never click Delete, Deactivate, Run or Send outside the listed steps.

## Goal
<1-2 lines: what this proves or sets up>

## Steps
| # | Where | Do | Expected | Capture |
|---|---|---|---|---|
| 1 | Setup → Named Credentials → `Google_Drive_Credential` | Click **Authenticate**; complete the Google consent (person signs in if asked) | Status shows "Authenticated" | Status text |
| 2 | App Launcher → Accounts → New | Create Account `ZZTEST_TEST-REQ-001_A1`, Annual Revenue 15,000,000, Save | Customer Tier = Platinum | Tier value; screenshot `HO-01_s2.png` |

## Clean-up
1. <delete test records created above, etc.>

## Result
Write `<REQ-ID>_HO-01_result.md` in the same folder using the RESULT FORMAT below.
```

---------------------------------------------------------------------
## RESULT FORMAT

```markdown
# Result HO-01 · <same title>
| Field | Value |
|---|---|
| Done by | sf-browser agent / Claude in Chrome / <person name> |
| Date | YYYY-MM-DD HH:MM |
| Org host checked | yes: <host seen in address bar> |
| Overall | Completed / Partly completed / Stopped (reason) |

## Steps
| # | Done? | What actually happened | Matches expected? | Evidence |
|---|---|---|---|---|
| 1 | Yes | Status shows "Authenticated" | Yes | text read from page |
| 2 | Yes | Tier shows "Gold" | **No** | screenshot `HO-01_s2.png`; value read: Gold |

## Values read
- <exact values, labels, messages, error text as shown on screen>

## Problems or differences
- <anything unexpected: errors, missing fields/buttons, slow pages, login prompts>

## Clean-up
- <what was deleted, or what could not be cleaned up>

## Notes for the agent
- <anything the agent asked to report, or should know>
- Skills: <skill names used, or "none found">
```
Report facts only: what was on screen. Don't judge pass or fail. The agent decides.
