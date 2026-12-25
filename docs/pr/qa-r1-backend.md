# Close backend QA gaps for the manual pilot (C1?C15)

Client accounts can no longer read tenant data or be invited; public /c uses only visible confirmed evidence and strips internal photo paths/project IDs. Foremen see scoped worker-link names. Read-only and paused projects reject review/report writes, while link revocation remains available. Registration/onboarding is closed and requires confirmed email and an existing manually provisioned profile.

Adds contractor contacts, rate-limited access requests, demo pending reports plus real photo assets (passwords preserved), explicit decrease handling, stable worker error codes, flat CSV/24-hour export photos, Tallinn calendar trials/monthly invoice calculation, custom project stages, and an opt-in audited company deletion script. Small frontend contract adaptations cover Review, budget reads, /c, and custom stage names; other R2 frontend branches are not merged.

Deployment: apply 016?030 in order, each TEST_with_rollback before APPLY, then deploy matching API/frontend. No DB/Storage/Auth changes were made. See [runbook](../qa/2027-01/backend-r1-runbook.md) for all manual steps and remaining C11/C13/integration work.

Validation: 60 API/script tests; strict API typecheck; 182 app tests; lint; preview build; seed/import checks; offline parsing of 15 migrations/30 bundles and 103 pgTAP assertions. pgTAP was not run against PostgreSQL. Production build remains blocked by pre-existing legal placeholders. Existing SQL suites are historical and were not claimed to pass the new contracts.
