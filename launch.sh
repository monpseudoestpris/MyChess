#!/usr/bin/env bash
# Lance MyChess : backend (127.0.0.1:3101) + frontend (http://127.0.0.1:5173).
# Usage : ./launch.sh [--open]
#   --open   ouvre le navigateur par défaut
set -euo pipefail

cd "$(dirname "$0")"

OPEN=0
for arg in "$@"; do
  case "$arg" in
    --open) OPEN=1 ;;
    -h|--help) sed -n '2,5p' "$0"; exit 0 ;;
    *) echo "Option inconnue : $arg" >&2; exit 2 ;;
  esac
done

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js est requis (>= 18)." >&2
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "→ Installation des dépendances…"
  npm install --no-audit --no-fund
fi

PIDS=()
cleanup() {
  trap - INT TERM EXIT
  echo
  echo "→ Arrêt…"
  for pid in "${PIDS[@]:-}"; do
    [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "→ Backend  : http://127.0.0.1:3101"
npm run start --workspace=server &
PIDS+=("$!")

echo "→ Frontend : http://127.0.0.1:5173"
npm run dev:web &
PIDS+=("$!")

if [ "$OPEN" -eq 1 ]; then
  sleep 2
  (xdg-open "http://127.0.0.1:5173" || open "http://127.0.0.1:5173") >/dev/null 2>&1 || true
fi

echo "→ Ctrl+C pour arrêter."
# Si l'un des deux processus s'arrête, on arrête tout.
wait -n
