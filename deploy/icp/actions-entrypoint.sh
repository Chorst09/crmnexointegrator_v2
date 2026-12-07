#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
# Installed at /opt/nexos-icp-config/actions-entrypoint.sh, owned by root.
[[ ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ ([0-9a-f]{40})$ ]] || { echo 'Only deploy <commit> is allowed'; exit 1; }
export EXPECTED_COMMIT=${BASH_REMATCH[1]}
exec 8>/opt/nexos-icp-config/actions.lock
flock -n 8 || { echo 'Another Actions deployment is running'; exit 1; }
cd /opt/nexos-icp-github
[[ $(git remote get-url origin) == https://github.com/Chorst09/crmnexointegrator_v2.git && $(git branch --show-current) == main && -z $(git status --porcelain) ]] || { echo 'Unexpected checkout; deployment stopped'; exit 1; }
git fetch origin main
[[ $(git rev-parse origin/main) == "$EXPECTED_COMMIT" ]] || { echo 'Requested commit must be the current main'; exit 1; }
git merge --ff-only origin/main
bash deploy/icp/deploy.sh
