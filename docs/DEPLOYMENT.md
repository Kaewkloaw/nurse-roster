# Deployment

The live site is **https://nurseroster-df4d8.web.app** (Firebase project `nurseroster-df4d8`).

## Pipeline

| Event | What runs | Workflow |
|---|---|---|
| Pull request | Playwright E2E + performance tests, then a preview channel (`pr-<number>`, expires after 7 days) with its URL commented on the PR | `ci-cd.yml` |
| Push / merge to `main` | Tests, then **hosting** deploy to production after approval in the `production` environment, then a smoke check that the live site serves the new build | `ci-cd.yml` |
| Run workflow on `main` | Same as a push: tests, then approval-gated hosting deploy (manual redeploy) | `ci-cd.yml` |
| Manual only | `firestore.rules` deploy (type `deploy rules` to confirm), also behind `production` approval | `deploy-rules.yml` |

- Hosting never deploys if the tests fail.
- Firestore rules are not deployed automatically: a wrong rule can lock every user out or expose data.
- Preview channels run the new code against the **production** Firestore data. Do not try destructive actions on a preview.
- Playwright reports and test videos are attached to every run as the `playwright-report-<n>` artifact (kept 14 days).
- Bump `?v=` on the CSS/JS links in `public/index.html` when shipping front-end changes. The post-deploy smoke check looks for it.

## Authentication (no stored keys)

GitHub Actions signs in to Google Cloud with **Workload Identity Federation**. The pool's provider only accepts
tokens from this repository (matched by numeric repository id), and the `github-deployer` service account has only
the Firebase Hosting Admin, Firebase Rules Admin and Service Usage Consumer roles.

### One-time setup (project Owner)

1. Open Cloud Shell for the project: https://shell.cloud.google.com/?project=nurseroster-df4d8
2. Upload or paste [`scripts/setup-github-deploy.sh`](../scripts/setup-github-deploy.sh) and run `bash setup-github-deploy.sh`.
3. Set the two repository variables it prints (`GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_DEPLOY_SERVICE_ACCOUNT`).

Until those variables exist, the preview and deploy jobs are skipped, and only the tests run.

### `production` environment

Settings → Environments → `production` requires a reviewer and only accepts the `main` branch.
A deploy waits on the run page until a reviewer clicks **Review deployments → Approve**.
Approve outside clinical working hours when possible, because users with the page open will need to reload.

## Manual deploy (fallback)

```bash
firebase deploy --only hosting
firebase deploy --only firestore:rules
```

## Rollback

Firebase console → Hosting → Release history → pick the previous release → **Rollback**, or revert the commit on
`main` and let the pipeline deploy again.
