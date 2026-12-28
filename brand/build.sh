#!/usr/bin/env bash
# Builds the Power Pilot wheel and landing page into dist/, and checks them.
#
#   brand/build.sh                  build number from brand/upstream.json
#   brand/build.sh 20261125.7+pp2   full version, must fit pyproject.toml
#
# Needs: pnpm install --frozen-lockfile, and python3 with the package "build".
set -euo pipefail

cd "$(dirname "$0")/.."

upstream="$(sed -nE 's/^version *= *"([0-9]{8}\.[0-9]+)"$/\1/p' pyproject.toml)"
build="$(node -p 'require("./brand/upstream.json").build')"
version="${1:-${upstream}+pp${build}}"
if [[ -z "$upstream" || ! "$version" =~ ^"$upstream"\+pp[0-9]+$ ]]; then
  echo "Version must be ${upstream:-<version in pyproject.toml>}+ppN, not ${version}" >&2
  exit 1
fi

node brand/fetch-translations.mjs

# The translations are in place, do not look for upstream's nightly ones.
export SKIP_FETCH_NIGHTLY_TRANSLATIONS=1
script/build_frontend
landing-page/script/build_landing_page

rm -rf dist build/lib build/bdist.* home_assistant_frontend.egg-info
mkdir -p dist

# The number is only added now, because the build refuses a version with "+".
cp pyproject.toml build/pyproject.toml.orig
trap 'mv build/pyproject.toml.orig pyproject.toml' EXIT
sed -E "s/^(version *= *)\"${upstream}\"$/\1\"${version}\"/" \
  build/pyproject.toml.orig >pyproject.toml
python3 -m build --wheel

# Without this, macOS adds a hidden file for every file.
export COPYFILE_DISABLE=1
tar -czf "dist/home_assistant_frontend_landingpage-${version}.tar.gz" \
  -C landing-page/dist .

python3 brand/check_build.py dist/*.whl dist/*.tar.gz
