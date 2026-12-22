#!/usr/bin/env bash
# Starts the full Nexus stack for Playwright e2e:
#   mock OpenAI stub (3310) -> API (3000) -> embedding worker -> Vite dev (5173)
# Playwright waits on port 5173; on teardown the TERM trap kills the stack.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
# A dedicated database: the e2e suite creates a workspace per run and never
# deletes it, so sharing the development database eventually breaks strict
# selectors ("Learn" matching every card on Home). CI passes its own URL.
export DATABASE_URL="${DATABASE_URL:-postgres://nexus:nexus@localhost:5432/nexus_e2e}"
export REDIS_URL="${REDIS_URL:-redis://localhost:6379}"
# Dedicated mock-provider port so a dev stack on 3310 can never answer for the
# suite with an older stub build.
export MOCK_OPENAI_PORT="${MOCK_OPENAI_PORT:-3319}"
export OPENAI_BASE_URL="${OPENAI_BASE_URL:-http://localhost:${MOCK_OPENAI_PORT}/v1}"
# Force keyless mode even if a .env provides a key - the stub must be used.
export OPENAI_API_KEY=""
export UPLOAD_DIR="${UPLOAD_DIR:-/tmp/nexus-e2e-uploads}"
# URL ingestion is tested against a local article server started by the spec,
# so the documented private-host override is enabled for this stack only. The
# SSRF guard itself is asserted on a strict instance by the smoke suite.
export INGEST_ALLOW_PRIVATE_HOSTS="true"
# Collaboration is opt-in in the product. The suite exercises it, so this stack
# enables it by default; one spec turns it off through the UI to prove the
# locking, and puts it back.
export FEATURES_SHARING="${FEATURES_SHARING:-true}"
# Deterministic settings key so the settings panel and webhook signing work in
# the e2e/visual stack (never used by a deployment).
export SETTINGS_SECRET="${SETTINGS_SECRET:-nexus-e2e-settings-secret}"
# The proactive-tutor worker check is driven explicitly by the e2e spec through
# tutor.proactiveCheck, so no scheduled run can race an assertion.
export PROACTIVE_SCHEDULE="false"
# Deterministic web-search stub for the source scout (phase 15b). It serves
# both the search endpoint and the local article pages it proposes.
export MOCK_SEARCH_PORT="${MOCK_SEARCH_PORT:-3311}"
export RESEARCH_SEARCH_ENDPOINT="${RESEARCH_SEARCH_ENDPOINT:-http://localhost:${MOCK_SEARCH_PORT}/search}"
VITE_PORT="${VITE_PORT:-5173}"
# Backend port for this stack; the Vite proxy reads the same variable.
export API_PORT="${API_PORT:-3000}"
export PORT="$API_PORT"

# Empty the suite's database first: the specs target the newest matching row, so
# leftovers from an earlier run in the same database are a flake, not a product
# bug. Set E2E_RESET_DB=0 to keep the data (e.g. to debug a failure).
if [ "${E2E_RESET_DB:-1}" != "0" ]; then
  node "$ROOT/apps/frontend/e2e/reset-db.mjs" || true
fi

(cd "$ROOT/apps/backend" && pnpm exec tsx tools/mock-openai.ts >/tmp/nexus-e2e-mock.log 2>&1) &
MOCK_PID=$!
(cd "$ROOT/apps/backend" && pnpm exec tsx tools/mock-search.ts >/tmp/nexus-e2e-mock-search.log 2>&1) &
SEARCH_PID=$!
(cd "$ROOT/apps/backend" && pnpm exec tsx src/index.ts >/tmp/nexus-e2e-api.log 2>&1) &
API_PID=$!
(cd "$ROOT/apps/backend" && pnpm exec tsx src/entrypoints/worker.ts >/tmp/nexus-e2e-worker.log 2>&1) &
WORKER_PID=$!

# Kill the whole child tree: pnpm wraps node/tsx in another process, so killing
# only the subshell PID left servers holding their ports between runs.
signal_tree() {
  local signal="$1" pid="$2" child
  [ -z "$pid" ] && return 0
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do
    signal_tree "$signal" "$child"
  done
  kill "-$signal" "$pid" 2>/dev/null || true
}
cleanup() {
  local pids=("$VITE_PID" "$MOCK_PID" "$SEARCH_PID" "$API_PID" "$WORKER_PID")
  local pid
  for pid in "${pids[@]}"; do signal_tree TERM "$pid"; done
  sleep 0.3
  for pid in "${pids[@]}"; do signal_tree KILL "$pid"; done
}
trap cleanup EXIT TERM INT

for _ in $(seq 1 120); do
  if curl -sf "http://localhost:${MOCK_OPENAI_PORT}/v1/models" >/dev/null 2>&1 &&
    curl -sf "http://localhost:${MOCK_SEARCH_PORT}/health" >/dev/null 2>&1 &&
    curl -sf "http://localhost:${API_PORT}/healthz" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

# Run Vite from the frontend package so `pnpm exec` resolves it regardless
# of the caller's working directory.
(cd "$ROOT/apps/frontend" && pnpm exec vite --port "$VITE_PORT" --strictPort) &
VITE_PID=$!
wait "$VITE_PID"
