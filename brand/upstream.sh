#!/usr/bin/env bash
# This branch next to the release of Home Assistant that it is based on.
#
#   brand/upstream.sh own               list our own commits
#   brand/upstream.sh update <version>  move to another release, on a new branch
#
# README.md in this folder explains when and why.
set -euo pipefail

cd "$(dirname "$0")/.."

url="${UPSTREAM_URL:-https://github.com/home-assistant/frontend}"
current="$(node -p 'require("./brand/upstream.json").version')"

fail() {
  echo "upstream: $*" >&2
  exit 1
}

fetch() { # <version>
  git rev-parse --quiet --verify "refs/tags/$1^{commit}" >/dev/null ||
    git fetch --quiet --no-tags "$url" "refs/tags/$1:refs/tags/$1" ||
    fail "Home Assistant has no frontend version $1"
}

# Is this commit a copy of one that is part of the version?
in_version() { # <commit> <version>
  local original
  original="$(git log -1 --format=%B "$1" |
    sed -nE 's/^\(cherry picked from commit ([0-9a-f]{40})\)$/\1/p' | tail -1)"
  [[ -n "$original" ]] &&
    git merge-base --is-ancestor "$original" "refs/tags/$2" 2>/dev/null
}

# Our commits: not in the version, and not in one that it replaced (see update)
ours() { # [file]
  local replaced
  replaced="$(git log --merges --format='%H' \
    --grep='^Home Assistant frontend [0-9.]* replaces [0-9.]*$')"
  # shellcheck disable=SC2086 # one argument for each commit
  git log --no-merges --format='%h' HEAD --not "refs/tags/$current" $replaced -- "$@"
}

own() {
  fetch "$current"
  local commit
  for commit in $(ours); do
    in_version "$commit" "$current" ||
      git log -1 --format='%h %cs %s' "$commit"
  done
}

update() { # <version>
  local new="$1" theirs texts file commit
  [[ -z "$(git status --porcelain)" ]] || fail "commit or remove your changes first"
  [[ -d node_modules ]] || fail "run 'pnpm install --frozen-lockfile' first"
  fetch "$current"
  fetch "$new"
  [[ "$(printf '%s\n' "$current" "$new" | sort -V | tail -1)" == "$new" && "$new" != "$current" ]] ||
    fail "this branch is on $current already"
  git merge-base --is-ancestor "refs/tags/$current" HEAD ||
    fail "$current is not in the history of this branch. When the last update was" \
      "merged with 'Squash', repair that first: git merge -s ours $current"

  # These read files that can have conflicts later
  texts="$(node brand/new-texts.mjs "$current" "$new")"
  git switch --quiet --create "update-$new"
  node brand/fetch-translations.mjs --pin "$new"

  # Upstream copies fixes from its main line to the release. Git would see those
  # copies as our work and give conflicts in files that we never touched. This
  # tells it that the new version replaces the old one completely.
  theirs="refs/tags/$new"
  if ! git merge-base --is-ancestor "refs/tags/$current" "$theirs"; then
    theirs="$(git commit-tree "$theirs^{tree}" -p "refs/tags/$current" -p "$theirs" \
      -m "Home Assistant frontend $new replaces $current")"
  fi
  git merge --quiet --no-commit --no-ff \
    -m "Update to Home Assistant frontend $new" "$theirs" >/dev/null || true
  git rev-parse --quiet --verify MERGE_HEAD >/dev/null || fail "git could not merge $new"
  sed -i.bak "s/${current//./\\.}/$new/" NOTICE.md
  rm NOTICE.md.bak
  git add NOTICE.md brand/upstream.json

  echo "== Texts to look at"
  echo "${texts:-None}"
  echo
  echo "== Backports that $new has too. In a conflict, take the version of Home Assistant"
  for commit in $(ours); do
    if in_version "$commit" "$new"; then git log -1 --format='%h %s' "$commit"; fi
  done
  echo
  echo "== New workflows of Home Assistant. Switch them off on GitHub after the merge"
  git diff --name-only --diff-filter=A "refs/tags/$current" "refs/tags/$new" -- .github/workflows
  echo
  if git diff --quiet --diff-filter=U; then
    git commit --quiet --no-edit
    echo "== No conflicts, the update is committed on the branch update-$new"
  else
    echo "== Conflicts, with the commits of ours that touch the file"
    git diff --name-only --diff-filter=U | while IFS= read -r file; do
      echo "$file"
      for commit in $(ours "$file"); do git log -1 --format='    %h %s' "$commit"; done
    done
    echo "What we changed in a file: git diff $current HEAD -- <file>"
    echo "Solve them, 'git add' the files and 'git commit'"
  fi
  echo "Next: pnpm install --frozen-lockfile && brand/build.sh"
}

case "${1:-}" in
  own) own ;;
  update) update "${2:?usage: brand/upstream.sh update <version>}" ;;
  *)
    sed -n '2,7s/^# \{0,1\}//p' "$0"
    exit 1
    ;;
esac
