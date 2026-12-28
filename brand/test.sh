#!/usr/bin/env bash
# Checks the types and the style, and runs the unit tests. The same on your
# computer and in GitHub.
#
# Needs: pnpm install --frozen-lockfile
set -euo pipefail

cd "$(dirname "$0")/.."

node brand/fetch-translations.mjs

# The files that upstream makes for its own tests. A new version can need more.
resources="$(sed -nE 's/^ *run: .*gulp (gen-icons-json .*)$/\1/p' \
  .github/workflows/ci.yaml | head -1)"
if [[ -z "$resources" ]]; then
  echo "Upstream changed the step 'Build resources' in .github/workflows/ci.yaml, change brand/test.sh too" >&2
  exit 1
fi
# shellcheck disable=SC2086 # one argument for each task
SKIP_FETCH_NIGHTLY_TRANSLATIONS=1 ./node_modules/.bin/gulp $resources

pnpm run lint:eslint --quiet
pnpm run lint:types
pnpm run lint:lit --quiet
pnpm run lint:prettier
pnpm run test
