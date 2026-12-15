#!/bin/bash
# Daily: commit the post ledger (IDs, authors, publish times, SHA-256 hashes, capture times) to GOING's
# source-ledger branch, so GitHub's commit time proves when each post was captured. Usage: ledger_commit.sh STORE
set -e
STORE=$1; L=/opt/going/ledger
[ -f "$STORE/posts/ledger.jsonl" ] || exit 0
if [ ! -d "$L" ]; then
  git -C /opt/going/GOING fetch -q origin source-ledger 2>/dev/null && git -C /opt/going/GOING worktree add -q "$L" FETCH_HEAD \
    || git -C /opt/going/GOING worktree add -q --orphan -b source-ledger "$L"
fi
cd "$L"; git checkout -q -B source-ledger 2>/dev/null || true
cp "$STORE/posts/ledger.jsonl" ledger.jsonl
git add ledger.jsonl
git diff --cached --quiet && exit 0
git -c user.name="GOING ledger" -c user.email="daboli69@users.noreply.github.com" commit -qm "Post ledger $(date -u +%FT%TZ): $(wc -l < ledger.jsonl) posts"
git push -q origin source-ledger
