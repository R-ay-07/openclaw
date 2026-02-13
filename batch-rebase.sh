#!/bin/bash
set -e

BRANCHES=(
  "fix/feishu-remove-contact-permission"
  "fix/13739-cron-skip-running-jobs"
  "feat/13755-customizable-announce-summary"
  "fix/13704-tool-use-result-mismatch"
  "fix/subagent-modelid-trim-crash"
  "feat/compaction-target-tokens"
  "fix/memory-bm25-fts-scoring"
  "fix/grok-web-search-output-text"
  "fix/15796-github-skill-graphql"
  "fix/15773-compaction-docs-self-link"
  "fix/15719-billing-error-provider-model"
  "fix/15874-discord-filter-self-messages"
  "fix/15790-googlechat-space-id-case"
  "fix/15774-slack-multiple-files"
  "fix/15849-doctor-false-gateway-detection"
  "fix/zod-schema-auth-ratelimit"
  "fix/context-window-config-override"
  "fix/slack-reply-to-mode-bypass"
  "fix/line-webhook-verification"
  "fix/telegram-message-timestamp"
  "fix/cron-timer-spin-loop-16839"
  "fix/status-version-from-runtime"
  "fix/cron-agent-timeout-16841"
  "fix/telegram-thread-fallback-16816"
  "fix/context-tokens-model-cache-17586"
  "fix/telegram-poll-action-gate-17528"
  "fix/browser-dialog-unhandled-rejection-17499"
  "fix/doctor-qmd-embedding-false-positive-17263"
  "fix/cron-stale-running-marker-17554"
)

RESULTS_FILE="/root/.openclaw/workspace/openclaw/batch-results.txt"
> "$RESULTS_FILE"

for branch in "${BRANCHES[@]}"; do
  echo "========================================" | tee -a "$RESULTS_FILE"
  echo "Processing: $branch" | tee -a "$RESULTS_FILE"
  echo "========================================" | tee -a "$RESULTS_FILE"

  # Checkout
  if ! git checkout "$branch" 2>&1; then
    echo "FAIL: checkout failed for $branch" | tee -a "$RESULTS_FILE"
    git checkout main 2>/dev/null
    continue
  fi

  # Rebase
  if ! git rebase origin/main 2>&1; then
    echo "FAIL: rebase conflict for $branch" | tee -a "$RESULTS_FILE"
    git rebase --abort 2>/dev/null
    git checkout main 2>/dev/null
    continue
  fi

  # Get changed files
  CHANGED=$(git diff origin/main...HEAD --name-only 2>/dev/null)

  # Format changed files with oxfmt
  if [ -n "$CHANGED" ]; then
    echo "Formatting files..." | tee -a "$RESULTS_FILE"
    echo "$CHANGED" | xargs npx oxfmt --write 2>&1 || true
  fi

  # Check if oxfmt made changes
  if ! git diff --quiet 2>/dev/null; then
    echo "oxfmt made changes, amending commit..." | tee -a "$RESULTS_FILE"
    git add -A
    git commit --amend --no-edit 2>&1
  fi

  # Force push
  if git push fork "$branch" --force 2>&1; then
    echo "SUCCESS: $branch" | tee -a "$RESULTS_FILE"
  else
    echo "FAIL: push failed for $branch" | tee -a "$RESULTS_FILE"
  fi

  echo "" | tee -a "$RESULTS_FILE"
done

git checkout main 2>/dev/null
echo "========================================" | tee -a "$RESULTS_FILE"
echo "DONE" | tee -a "$RESULTS_FILE"
echo "========================================" | tee -a "$RESULTS_FILE"
