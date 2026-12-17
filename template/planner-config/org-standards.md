# Company Salesforce Delivery Standards
> Edit ONCE for your company (not per project). The sf-planner agent treats
> everything here as mandatory. Replace the sample values with your real rules.

## 1. Naming conventions
- Custom objects/fields: PascalCase with underscores, e.g. `Contract_Line__c`, `Is_Primary__c`.
- Apex classes: `<Object>Service`, `<Object>Selector`, `<Object>TriggerHandler`, `<Name>Batch`, `<Name>Queueable`, test class = `<ClassName>Test`.
- Flows: `<Object>_<Trigger>_<Purpose>` e.g. `Opportunity_AfterSave_CreateRenewal`.
- LWC: camelCase, e.g. `quoteLineEditor`.
- Permission sets: `PS_<Feature>`; permission set groups: `PSG_<Persona>`.
- Every component must have a Description.

## 2. Architecture rules
- Declarative first; Apex only when Flow cannot meet limits/complexity.
- One trigger per object, logic in handler classes using the company trigger framework.
- No hard-coded IDs, URLs or credentials — use Custom Metadata, Named/External Credentials.
- Feature toggles via Custom Metadata or Custom Permissions.
- Bulkify everything; no SOQL/DML in loops.
- Prefer permission sets over profile changes.

## 3. Source control & branching
> Applies only to projects with `deployment_method: git_cicd` or `devops_center`.
> For change sets or SFDX without Git, see section 6b.
- Branch model: `main` (= PROD) ← `release/*` ← `develop` ← `feature/<TICKET-ID>-<short-desc>`.
- Hotfix: `hotfix/<TICKET-ID>` from `main`, merged back to `develop`.
- Pull request needs 1 peer approval + passing CI checks.
- Commit message: `<TICKET-ID>: <summary>`.

## 4. Quality gates
- Apex test coverage: **≥ 85% per class** (Salesforce minimum is 75% org-wide).
- Tests must assert outcomes, include bulk (200 records) and negative cases, use `@TestSetup` and test data factory.
- Static analysis (Salesforce Code Analyzer / PMD): zero critical/high issues.
- CPQ rules reviewed by CPQ Consultant before UAT.

## 5. Testing
- Environments: unit (DEV) → system/functional (QA) → SIT (QA/UAT) → UAT (UAT) → regression (STAGING).
- UAT sign-off by Client Product Owner is required before PROD.
- Defect severity: S1 Blocker, S2 Critical, S3 Major, S4 Minor. No open S1/S2 at Go/No-Go.

## 6. Deployment
- Always run validation-only deployment to PROD (RunSpecifiedTests or RunLocalTests) at least 24h before the window, then Quick Deploy.
- Every release has a runbook with pre/post manual steps and a rollback plan.
- Production deployments only inside the approved release window, with a change ticket.
- PROD backup (metadata + key data) before every release.

## 6b. Projects without Git (change sets / SFDX without version control)
- Change set naming: `<PROJECT-CODE>_<Release>_<Env>_v<n>`; never reuse a name.
- Keep every changed component in the project's component tracker (type, API name, ticket, developer, date).
- Before every PROD release, back up the components being changed (SF CLI retrieve with the release `package.xml`, or the backup tool).
- Validate the inbound change set in PROD at least 24h before the window, then Quick Deploy.
- Deletions and data (CPQ config, custom settings data) are manual steps in the runbook, done by a named role.
- Never edit a component directly in PROD that is also part of an in-flight change set.

## 7. Security & compliance
- Least-privilege access; FLS checked in Apex (`WITH USER_MODE` / `Security.stripInaccessible`).
- PII fields identified and classified; no PII in debug logs or integration logs.

## 8. Documentation
- Every requirement in a plan must map to at least one component, build task and test (shown via the Req columns).
- Technical design document and deployment runbook stored with the plan.
