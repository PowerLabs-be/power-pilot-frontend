#!/usr/bin/env bash
# This branch next to the release of Home Assistant that it is based on.
#
#   brand/upstream.sh own                list our own commits
#   brand/upstream.sh backport <commit>  take over a fix that is not released yet,
#                                        by the address of the merged commit on GitHub
#   brand/upstream.sh update <version>   move to another release, on a new branch
#
# .github/README.md explains when and why.
set -euo pipefail

cd "$(dirname "$0")/.."

url="${UPSTREAM_URL:-https://github.com/home-assistant/frontend}"
numbered='\(#[0-9]+\)$' # the title of a complete pull request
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

# Is this commit a copy of one that is in the version? Or did it remove the copy?
# A release has copies too, of commits on the main line. They keep the title, which
# ends with a number: Fix the filter (#57019).
in_version() { # <commit> <version>
  local text copy original title
  text="$(git log -1 --format=%B "$1")"
  copy="$(sed -nE 's/^This reverts commit ([0-9a-f]{40})\.$/\1/p' <<<"$text")"
  if [[ -n "$copy" ]]; then
    in_version "$copy" "$2"
    return
  fi
  original="$(sed -nE 's/^\(cherry picked from commit ([0-9a-f]{40})\)$/\1/p' <<<"$text" | tail -1)"
  [[ -n "$original" ]] || return 1
  git merge-base --is-ancestor "$original" "refs/tags/$2" 2>/dev/null && return
  title="$(git log -1 --format=%s "$original" 2>/dev/null || git log -1 --format=%s "$1")"
  [[ "$title" =~ $numbered ]] &&
    [[ -n "$(git log -1 --format=%h --fixed-strings --grep="$title" "refs/tags/$2")" ]]
}

# Our commits: not in the version, and not in one that it replaced (see update)
ours() { # [option of git log ...]
  local replaced
  replaced="$(git log --merges --format='%H' \
    --grep='^Home Assistant frontend [0-9.]* replaces [0-9.]*$')"
  # shellcheck disable=SC2086 # one argument for each commit
  git log --no-merges --format='%h' HEAD --not "refs/tags/$current" $replaced "$@"
}

own() {
  fetch "$current"
  local commit
  for commit in $(ours); do
    in_version "$commit" "$current" ||
      git log -1 --format='%h %cs %s' "$commit"
  done
}

backport() { # <commit, or its address on GitHub>
  local id="${1%%[?#]*}" title
  id="${id##*/}"
  local where="On the page of the pull request, click the id in 'merged commit ... into dev' and copy the address"
  [[ "$id" =~ ^[0-9a-f]{40}$ ]] || fail "this is not the address or the full id (40 characters) of a commit. $where"
  git fetch --quiet --no-tags "$url" "$id" || fail "there is no commit $id in $url"
  if git rev-parse --quiet --verify "$id^2" >/dev/null; then
    fail "this commit only joins two branches, it is not a fix. $where"
  fi
  title="$(git log -1 --format=%s "$id")"
  [[ "$title" =~ $numbered ]] ||
    fail "this can be one part of a fix: the title '$title' has no number of a pull request. $where." \
      "Sure that you want only this? git cherry-pick -x $id. An update does not remove it, so do that yourself"
  git cherry-pick -x "$id" ||
    fail "solve what git says, 'git add' the files and 'git cherry-pick --continue'. Leave the title as it is"
}

update() { # <version>
  local new="$1" theirs texts file commit result
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || fail "commit or remove your changes first"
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
  node brand/fetch-translations.mjs --pin "$new"
  git switch --quiet --create "update-$new"

  echo "== Texts to look at"
  echo "${texts:-None}"
  echo
  # Almost half of them would be in conflict, because upstream went on with the
  # same code. The new version has the fix itself.
  echo "== Our backports that are part of $new, so ours are removed"
  for commit in $(ours --grep='^(cherry picked from commit '); do
    if in_version "$commit" "$new" && ! in_version "$commit" "$current"; then
      git log -1 --format='%h %s' "$commit"
      if ! git revert --no-edit "$commit" >/dev/null 2>&1; then
        git revert --abort
        echo "    was not removed. If it is in conflict, take the code of $new"
      fi
    fi
  done
  echo

  # Upstream copies fixes from its main line to the release. Git would see those
  # copies as our work and give conflicts in files that we never touched. This
  # tells it that the new version replaces the old one completely.
  theirs="refs/tags/$new"
  if ! git merge-base --is-ancestor "refs/tags/$current" "$theirs"; then
    theirs="$(git commit-tree "$theirs^{tree}" -p "refs/tags/$current" -p "$theirs" \
      -m "Home Assistant frontend $new replaces $current")"
  fi
  result="$(git -c merge.conflictStyle=zdiff3 merge --no-commit --no-ff \
    -m "Update to Home Assistant frontend $new" "$theirs" 2>&1)" || true
  git rev-parse --quiet --verify MERGE_HEAD >/dev/null || fail "git says: $result"
  sed -i.bak "s/${current//./\\.}/$new/" NOTICE.md
  rm NOTICE.md.bak
  git add NOTICE.md brand/upstream.json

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
      for commit in $(ours -- "$file"); do git log -1 --format='    %h %s' "$commit"; done
    done
    echo "What we changed in a file: git diff $current HEAD -- <file>"
    echo "Solve them, 'git add' the files and 'git commit'"
  fi
  echo "Next: pnpm install --frozen-lockfile && brand/test.sh && brand/build.sh"
}

case "${1:-}" in
  own) own ;;
  backport) backport "${2:?usage: brand/upstream.sh backport <commit>}" ;;
  update) update "${2:?usage: brand/upstream.sh update <version>}" ;;
  *)
    sed -n '2,9s/^# \{0,1\}//p' "$0"
    exit 1
    ;;
esac
