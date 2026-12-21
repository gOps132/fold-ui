#!/usr/bin/env bash
# verify-fold-ui: build fold-ui, start it on a free port, drive it like a user,
# keep the evidence, then stop only the server this script started.
#
#   verify.sh run [--feature <slug>]... [--no-build] [--port <n>]
#   verify.sh doctor [--url <base-url>]        read-only environment check
#   verify.sh cleanup <scratch-dir>            stop a recorded server, drop scratch
#
# Works from any path, including the .claude/skills symlink: the script
# resolves its own directory with `pwd -P` before finding the repo.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd -P)"
REPO="$(cd "$SCRIPT_DIR/../../../.." && pwd -P)"
EVIDENCE_ROOT="$REPO/.verification/fold-ui"

die() { echo "verify-fold-ui: $*" >&2; exit 1; }

# Globals, not locals: the EXIT trap runs after cmd_run has returned.
RUN_SERVER_PID=""
RUN_SCRATCH=""
on_exit() {
  stop_server "$RUN_SERVER_PID"
  if [[ -n "$RUN_SCRATCH" ]]; then rm -rf "$RUN_SCRATCH"; fi
}

# Ask the OS for a free loopback port; nothing else is bound to it afterwards.
free_port() {
  node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"
}

# Exit 0 only when nothing is listening on 127.0.0.1:<port> right now.
port_is_free() {
  node -e "const s=require('net').createServer();s.once('error',()=>process.exit(1));s.listen(Number(process.argv[1]),'127.0.0.1',()=>s.close(()=>process.exit(0)))" "$1"
}

# The verification scratch root. Every run's scratch dir is created directly
# under it as verify-fold-ui-<run-id>; cleanup refuses anything else.
scratch_root() {
  (cd "${TMPDIR:-/tmp}" && pwd -P)
}

# Stop a server by the pid this script recorded. Only the process group led by
# that pid is signalled, and only if the pid really leads its own group, so an
# unrelated process is never touched.
stop_server() {
  local pid="${1:-}"
  [[ -n "$pid" ]] || return 0
  kill -0 "$pid" 2>/dev/null || return 0
  local pgid
  pgid="$(ps -o pgid= -p "$pid" 2>/dev/null | tr -d ' ' || true)"
  if [[ "$pgid" == "$pid" ]]; then
    kill -TERM -- "-$pid" 2>/dev/null || true
  else
    kill -TERM "$pid" 2>/dev/null || true
  fi
  for _ in $(seq 1 20); do
    kill -0 "$pid" 2>/dev/null || return 0
    sleep 0.25
  done
  if [[ "$pgid" == "$pid" ]]; then kill -KILL -- "-$pid" 2>/dev/null || true; else kill -KILL "$pid" 2>/dev/null || true; fi
}

cmd_run() {
  local features=() build=1 port=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --feature) [[ $# -ge 2 ]] || die "--feature needs a slug"; features+=("--feature" "$2"); shift 2 ;;
      --no-build) build=0; shift ;;
      --port) [[ $# -ge 2 ]] || die "--port needs a number"; port="$2"; shift 2 ;;
      *) die "unknown argument: $1" ;;
    esac
  done

  # A fixed port must be free. If something else already listens there, the
  # readiness probe would pass against that foreign server, so fail up front.
  if [[ -n "$port" ]]; then
    [[ "$port" =~ ^[0-9]+$ ]] && (( port >= 1 && port <= 65535 )) || die "--port must be a number from 1 to 65535"
    port_is_free "$port" || die "port $port is busy on 127.0.0.1; stop that process or omit --port"
  fi

  local run_id evidence scratch port_used
  run_id="$(date -u +%Y%m%dT%H%M%SZ)-$$"
  evidence="$EVIDENCE_ROOT/$run_id"
  scratch="$(scratch_root)/verify-fold-ui-$run_id"
  mkdir -p "$evidence/screenshots" "$scratch"
  RUN_SCRATCH="$scratch"

  # Cleanup runs on every exit path. Evidence is kept; scratch and our server go.
  trap on_exit EXIT

  cd "$REPO"
  if (( build )); then
    echo "build: pnpm build (log: $evidence/build.log)"
    pnpm build >"$evidence/build.log" 2>&1 || die "pnpm build failed; see $evidence/build.log"
  fi

  port_used="${port:-$(free_port)}"
  echo "serve: next start on 127.0.0.1:$port_used"
  # Job control gives the server its own process group, so cleanup can signal
  # exactly the tree this script started.
  set -m
  ( cd "$REPO" && exec pnpm exec next start -H 127.0.0.1 -p "$port_used" ) >"$evidence/server.log" 2>&1 &
  RUN_SERVER_PID=$!
  set +m
  echo "$RUN_SERVER_PID" >"$scratch/server.pid"

  # Our server must still be alive before any answer on the port counts. If it
  # lost the port race it exits, and that is reported instead of a foreign answer.
  local ready=0
  for _ in $(seq 1 120); do
    kill -0 "$RUN_SERVER_PID" 2>/dev/null || die "server exited early (port $port_used in use?); see $evidence/server.log"
    if curl -fsS -o /dev/null "http://127.0.0.1:$port_used/" 2>/dev/null; then ready=1; break; fi
    sleep 0.5
  done
  (( ready )) || die "server not ready after 60s; see $evidence/server.log"

  local status=0
  node "$SCRIPT_DIR/drive.mjs" --base "http://127.0.0.1:$port_used" --evidence "$evidence" ${features[@]+"${features[@]}"} || status=$?

  echo
  echo "evidence: $evidence"
  echo "report:   $evidence/report.md"
  echo "result:   $([[ $status -eq 0 ]] && echo PASS || echo FAIL)"
  return "$status"
}

cmd_doctor() {
  local url=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --url) url="$2"; shift 2 ;;
      *) die "unknown argument: $1" ;;
    esac
  done
  local bad=0
  check() { if eval "$2" >/dev/null 2>&1; then echo "ok   $1"; else echo "FAIL $1"; bad=1; fi; }
  check "node present" "command -v node"
  check "pnpm present" "command -v pnpm"
  check "dependencies installed (node_modules/playwright)" "test -d '$REPO/node_modules/playwright'"
  check "production build present (.next/BUILD_ID)" "test -f '$REPO/.next/BUILD_ID'"
  if node "$SCRIPT_DIR/drive.mjs" --doctor; then echo "ok   chromium for playwright"; else echo "FAIL chromium for playwright (run: pnpm exec playwright install chromium)"; bad=1; fi
  if [[ -n "$url" ]]; then
    check "server answers at $url" "curl -fsS -o /dev/null '$url/'"
  fi
  return "$bad"
}

cmd_cleanup() {
  local scratch="${1:-}"
  [[ -n "$scratch" && -d "$scratch" && ! -L "$scratch" ]] || die "cleanup needs an existing scratch dir (not a symlink)"
  # Only a verify-fold-ui-<run-id> directory directly under the scratch root.
  local root parent base
  root="$(scratch_root)"
  parent="$(cd "$(dirname "$scratch")" && pwd -P)"
  base="$(basename "$scratch")"
  [[ "$parent" == "$root" && "$base" == verify-fold-ui-?* && "$base" != *"/"* ]] \
    || die "refusing to clean $scratch: it is not a verify-fold-ui scratch dir directly under $root"
  if [[ -f "$scratch/server.pid" ]]; then
    stop_server "$(cat "$scratch/server.pid")"
  fi
  rm -rf -- "$parent/$base"
  echo "cleaned: $parent/$base (evidence under $EVIDENCE_ROOT untouched)"
}

case "${1:-}" in
  run) shift; cmd_run "$@" ;;
  doctor) shift; cmd_doctor "$@" ;;
  cleanup) shift; cmd_cleanup "$@" ;;
  *) sed -n '2,8p' "$0"; exit 2 ;;
esac
