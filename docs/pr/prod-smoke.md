# claude/prod-smoke: smoke-test the production API from GitHub Actions

**Base:** `origin/main` e4deda8.

## What was done

New workflow `.github/workflows/prod-smoke.yml`.

**When it runs:**
- on a push to `main`;
- on the schedule `cron: '17 */6 * * *'` (every 6 hours, at minute 17);
- by hand: `workflow_dispatch` in the Actions tab.

**What the `smoke` job does** (`ubuntu-latest`, Node 22, time limit
10 minutes):
1. Checks out the repository.
2. On a push only: waits `sleep 180`, so that Vercel has deployed the new
   commit.
3. Runs `node scripts/smoke-api.mjs https://build-proof-three.vercel.app`.

The script POSTs `{}` to every `api/*.ts` function. It fails when a function
crashed (500 `FUNCTION_INVOCATION_FAILED`), on a network error, or when
Vercel Deployment Protection answered instead of the function.

**Other settings:**
- `npm ci` is not run: the script uses only Node built-ins.
- `permissions: contents: read`.
- `concurrency: prod-smoke`: two runs never overlap. A run that is already
  going is not cancelled.

## Checks

- The script was run locally against prod:
  `smoke-api: endpoints=10 crashed=0 protected=0`.
- The workflow file parses as YAML; its triggers and steps are as above.
- `npm run lint`, `npm test`, the build and `node scripts/run-checks.mjs`
  pass. The run is logged in `docs/design/test-log-claude.md`.

## Not done / left

- A failed scheduled run is reported only through GitHub's usual
  notifications to the repository owner. No Slack or e-mail step was added.
- If a Vercel build ever takes longer than 3 minutes, the push run tests the
  previous deployment. The next scheduled run tests the new one.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
