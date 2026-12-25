# Closed registration and manual provisioning

Current contract: migration 023; owner decision, QA R1. Public self-signup is disabled in Supabase Auth configuration. The product owner creates the Auth account, company and `gc` profile manually. Employees receive `worker`/`foreman` profiles through `/api/invite`; `client` is rejected. Customers use `/c` links.

`create_company_and_profile(p_company_name text, p_full_name text default null, p_locale text default 'et')` keeps its old signature for compatibility but creates nothing. It requires `auth.uid()` and `auth.users.email_confirmed_at`, then returns the existing authorized profile's company ID. Errors: `authentication_required`, `email_not_confirmed`, `registration_closed`, company-email errors. Direct authenticated INSERT into companies/profiles is revoked.

The API defaults invitations to Estonian and supplies `locale` to Auth email metadata. Invite and OTP templates contain `{{ .Token }}`; configure them and Confirm email in the cloud dashboard before deployment. `supabase/config.toml` alone does not change the cloud configuration.

[Deployment order and manual actions](../qa/2027-01/backend-r1-runbook.md).
