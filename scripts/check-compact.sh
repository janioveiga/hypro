#!/usr/bin/env bash
# Keep complete output available locally and never convert a failure into a pass.
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p .superpowers/logs
run_check() {
  local step="$1" log result
  shift
  log="$(mktemp ".superpowers/logs/${step}.XXXXXXXX")"
  if "$@" > "$log" 2>&1; then
    printf '%s passou. Registro completo em %s\n' "$step" "$log"
    grep -E 'Test Files|Tests +[0-9]|built in|^\(!\)|warning|WARN' "$log" | tail -12 || true
  else
    result=$?
    printf '%s falhou. Registro completo em %s\n' "$step" "$log" >&2
    grep -m 10 -E 'FAIL|error TS|AssertionError|Error:|×' "$log" >&2 || true
    tail -15 "$log" >&2
    return "$result"
  fi
}
case "${1:-all}" in
  all) run_check tests npm test; run_check types npm run typecheck; run_check build npm run build ;;
  test) shift; run_check tests npm test -- "$@" ;;
  *) echo "Uso: $0 [all | test arquivo...]" >&2; exit 2 ;;
esac
