#!/usr/bin/env bash
# Keeps the pick record between runs.  Usage: tracker-store.sh restore|save DIR
#
# Every deploy changes a few MB of the record. Committing each change (about 140 a day) made the repository grow without
# limit, so the working copy is an asset of a draft release (only people who can push see it), under a new name each run.
# The `tracker` branch gets a commit three times a day: 4 AM, noon and 6 PM Eastern, the last two before most games.
# It is the permanent, public record, and the fallback when the working copy cannot be read or written.
set -euo pipefail
mode=$1 dir=$2
tag=${TRACKER_TAG:-tracker-working} keep=3 repo=${GITHUB_REPOSITORY:?}
blocked="${RUNNER_TEMP:-/tmp}/tracker-restore-failed"
assets(){ gh release view "$tag" --repo "$repo" --json assets --jq '.assets[].name' | grep -E '^tracker-[0-9]+\.tar\.gz$' | sort -r || true; }
# When the branch was last committed. Asking GitHub takes a second; downloading the branch takes most of a minute, so that waits until it is needed.
branch_time(){ local at; at=$(gh api "repos/$repo/commits/tracker" --jq .commit.committer.date 2>/dev/null) && date -d "$at" +%s 2>/dev/null || { fetch && git log -1 --format=%ct refs/remotes/origin/tracker 2>/dev/null; } || echo 0; }
fetch(){ git fetch -q --depth 1 origin +tracker:refs/remotes/origin/tracker 2>/dev/null; }
from_branch(){ if fetch; then git archive refs/remotes/origin/tracker | tar -x -C "$work/branch"; replace "$work/branch"; fi; }
replace(){ rm -f "$dir"/*.json "$dir"/*.new "$dir"/record.commit; cp "$1"/*.json "$dir"/; }

if [ "$mode" = restore ]; then
  mkdir -p "$dir"; rm -f "$blocked"
  work=$(mktemp -d); mkdir "$work/branch" "$work/copy"
  if ! gh release view "$tag" --repo "$repo" --json assets >"$work/view" 2>"$work/err"; then
    # No release yet: first run. Any other failure means a newer copy may exist that this run cannot see.
    grep -qi "not found" "$work/err" || { echo "::warning::The working pick record could not be listed. This run will not save."; touch "$blocked"; }
    from_branch; exit 0
  fi
  since=$(branch_time) newer=0
  for name in $(assets); do
    at=${name#tracker-}; at=${at%.tar.gz}
    [ "$at" -gt "$since" ] || break
    newer=1
    for try in 1 2 3; do
      if gh release download "$tag" --repo "$repo" --pattern "$name" --dir "$work" --clobber && gzip -t "$work/$name" && tar -xzf "$work/$name" -C "$work/copy"; then
        replace "$work/copy"; echo "Pick record restored from $name."
        exit 0
      fi
      sleep $((try*3))
    done
    # Going back to an older copy would drop what the newer one recorded, so show the older one but do not save over it.
    echo "::warning::$name could not be read. Trying an older copy; this run will not save."; touch "$blocked"
  done
  from_branch
  [ "$newer" = 1 ] || echo "Pick record restored from the tracker branch."
  exit 0
fi

[ "$mode" = save ] || { echo "Unknown mode $mode"; exit 2; }
ls "$dir"/*.json >/dev/null 2>&1 || exit 0
# Finish a save that was cut off, so half of it is never stored (scripts/record-files.mjs).
node "$(dirname "${BASH_SOURCE[0]}")/record-files.mjs" recover "$dir" || { echo "::error::An interrupted save of the pick record could not be finished. Nothing was stored."; exit 1; }
if [ -f "$blocked" ]; then echo "::error::Pick record not saved: the newest copy could not be restored at the start of this run."; exit 1; fi
work=$(mktemp -d) now=$(date +%s) status=0 stored=0
name="tracker-$now.tar.gz"
(cd "$dir" && tar -cf - -- *.json) | gzip -4 >"$work/$name"
gh release view "$tag" --repo "$repo" >/dev/null 2>&1 ||
  gh release create "$tag" --repo "$repo" --draft --title "Working copy of the pick record" --notes "Written by scripts/tracker-store.sh on every deploy. The tracker branch holds the permanent record." >/dev/null || true
# A stuck upload once held a deploy for minutes: give it 90 seconds, twice, then use the branch.
upload(){ timeout 90 gh release upload "$tag" "$work/$name" --repo "$repo" --clobber; }
if upload || upload; then
  stored=1; echo "Pick record stored as $name ($(du -h "$work/$name" | cut -f1))."
  for old in $(assets | tail -n +$((keep+1))); do gh release delete-asset "$tag" "$old" --repo "$repo" --yes || true; done
else echo "::warning::The working copy could not be uploaded. Committing to the tracker branch instead."; fi

# The latest of today's 4 AM, noon and 6 PM Eastern, or yesterday's 6 PM.
slot=$(TZ=America/New_York date -d 'yesterday 18:00' +%s)
for hour in 04:00 12:00 18:00; do at=$(TZ=America/New_York date -d "today $hour" +%s); [ "$at" -gt "$now" ] || slot=$at; done
last=$(branch_time)
if [ "$stored" = 1 ] && [ "$last" -ge "$slot" ]; then echo "The tracker branch has this period's commit."; exit 0; fi

fetch || true
tree="$work/tree"
if git rev-parse --verify -q refs/remotes/origin/tracker >/dev/null; then git worktree add -q --detach "$tree" refs/remotes/origin/tracker
else git worktree add -q --detach "$tree"; (cd "$tree" && git checkout -q --orphan tracker && git rm -rfq --ignore-unmatch .); fi
cp "$dir"/*.json "$tree"/
# GitHub refuses the whole push when one file passes 100 MB. Leave such a file at its last saved size and report it.
for file in $(find "$tree" -maxdepth 1 -name '*.json' -size +90M); do
  echo "::error::${file##*/} is over 90 MB and was not saved."; status=1
  git -C "$tree" checkout -q -- "${file##*/}" 2>/dev/null || rm -- "$file"
done
# Retire only leg files that a storage change replaced. They remain in Git history.
for file in "$tree"/parlay-legs-*.json "$tree"/nfl-parlay-legs-*.json; do
  [ ! -f "$file" ] || [ -f "$dir/${file##*/}" ] || rm -- "$file"
done
cd "$tree"
git add -A
if git diff --cached --quiet; then echo "Pick record unchanged."; exit "$status"; fi
git -c user.name="GOING tracker" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -qm "Pick record $(date -u +%Y-%m-%dT%H:%MZ)"
git push -q origin HEAD:refs/heads/tracker
echo "Pick record committed to the tracker branch."
exit "$status"
