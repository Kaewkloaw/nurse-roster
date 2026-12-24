#!/usr/bin/env bash
# One-time setup so GitHub Actions can deploy to Firebase without a stored key
# (Workload Identity Federation). Must be run by a project Owner, e.g. in Google Cloud Shell:
#   https://shell.cloud.google.com/?project=nurseroster-df4d8
#   bash setup-github-deploy.sh
# Safe to re-run: existing resources are kept.
set -euo pipefail

PROJECT_ID="nurseroster-df4d8"
REPO="Kaewkloaw/nurse-roster"
REPO_ID="1448626421"              # numeric GitHub id: survives renames, cannot be re-registered by others
POOL="github"
PROVIDER="nurse-roster"
SA_NAME="github-deployer"
SA="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
ROLES=(
  roles/firebasehosting.admin            # deploy hosting and preview channels
  roles/firebaserules.admin              # deploy firestore.rules (manual workflow only)
  roles/serviceusage.serviceUsageConsumer
)

ACCOUNT="$(gcloud config get account 2>/dev/null)"
echo "==> Running as ${ACCOUNT:-<not signed in>}"
if ! PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)' 2>/dev/null)"; then
  cat >&2 <<EOF

ERROR: ${ACCOUNT:-this account} cannot access project $PROJECT_ID.
Sign in with an account that is Owner of the project, then run this script again:

  gcloud auth login <owner-email>
  gcloud config set account <owner-email>
  bash setup-github-deploy.sh
EOF
  exit 1
fi
gcloud config set project "$PROJECT_ID" --quiet >/dev/null 2>&1

echo "==> Enabling APIs"
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com

echo "==> Service account $SA"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 \
  || gcloud iam service-accounts create "$SA_NAME" --display-name="GitHub Actions deployer ($REPO)"
for role in "${ROLES[@]}"; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$SA" \
    --role="$role" --condition=None --quiet >/dev/null
  echo "    granted $role"
done

echo "==> Workload identity pool/provider"
gcloud iam workload-identity-pools describe "$POOL" --location=global >/dev/null 2>&1 \
  || gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers describe "$PROVIDER" --location=global --workload-identity-pool="$POOL" >/dev/null 2>&1 \
  || gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
       --location=global --workload-identity-pool="$POOL" \
       --display-name="$REPO" \
       --issuer-uri="https://token.actions.githubusercontent.com" \
       --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.repository_id=assertion.repository_id,attribute.ref=assertion.ref" \
       --attribute-condition="assertion.repository_id=='${REPO_ID}'"

echo "==> Allow only this repository to act as the service account"
gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/attribute.repository_id/${REPO_ID}" \
  --quiet >/dev/null

cat <<EOF

Done. Set these GitHub repository variables (Settings → Secrets and variables → Actions → Variables),
or run locally with the GitHub CLI:

  gh variable set GCP_WORKLOAD_IDENTITY_PROVIDER -R $REPO -b "projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/providers/${PROVIDER}"
  gh variable set GCP_DEPLOY_SERVICE_ACCOUNT     -R $REPO -b "$SA"
EOF
