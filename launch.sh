#!/usr/bin/env bash
# Lance MyChess : backend (127.0.0.1:3101) + frontend (http://127.0.0.1:5173).
# Nettoie d'abord les anciens runs de CE projet (jamais les processus d'autres programmes).
# Usage : ./launch.sh [--open]
#   --open   ouvre le navigateur par défaut
set -euo pipefail

cd "$(dirname "$0")"
ROOT="$(pwd -P)"
BACKEND_PORT=3101
FRONTEND_PORT=5173

OPEN=0
for arg in "$@"; do
  case "$arg" in
    --open) OPEN=1 ;;
    -h|--help) sed -n '2,6p' "$0"; exit 0 ;;
    *) echo "Option inconnue : $arg" >&2; exit 2 ;;
  esac
done

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js est requis (>= 18)." >&2
  exit 1
fi

# ---------------------------------------------------------------- nettoyage
# PID du script courant et de ses ancêtres : à ne jamais tuer.
protected_pids() {
  local p=$$
  while [ -n "$p" ] && [ "$p" -gt 1 ]; do
    echo "$p"
    p="$(awk '/^PPid:/ {print $2}' "/proc/$p/status" 2>/dev/null || true)"
  done
}

# Processus de ce projet : répertoire de travail dans $ROOT ET commande de l'app (npm/tsx/vite/esbuild).
project_pids() {
  local protected d pid cwd cmd
  protected=" $(protected_pids | tr '\n' ' ')"
  for d in /proc/[0-9]*; do
    pid="${d#/proc/}"
    case "$protected" in *" $pid "*) continue ;; esac
    cwd="$(readlink "$d/cwd" 2>/dev/null || true)"
    case "$cwd" in "$ROOT"|"$ROOT"/*) ;; *) continue ;; esac
    cmd="$(tr '\0' ' ' < "$d/cmdline" 2>/dev/null || true)"
    if printf '%s' "$cmd" | grep -Eq '(npm run|tsx|vite|esbuild|src/index\.ts|launch\.sh)'; then
      echo "$pid"
    fi
  done
}

listening_on() {  # $1 = port → affiche "pid commande" du processus qui écoute
  local pid=""
  if command -v ss >/dev/null 2>&1; then
    pid="$(ss -ltnp "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2 || true)"
  elif command -v lsof >/dev/null 2>&1; then
    pid="$(lsof -ti "tcp:$1" -sTCP:LISTEN 2>/dev/null | head -1 || true)"
  fi
  [ -n "$pid" ] && echo "$pid $(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null | cut -c1-100)"
  return 0
}

stale="$(project_pids | sort -un | tr '\n' ' ')"
if [ -n "${stale// /}" ]; then
  echo "→ Nettoyage des anciens runs de MyChess (PID : ${stale})"
  # shellcheck disable=SC2086
  kill -TERM $stale 2>/dev/null || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    alive=""
    for p in $stale; do kill -0 "$p" 2>/dev/null && alive="$alive $p"; done
    [ -z "$alive" ] && break
    sleep 0.3
  done
  # shellcheck disable=SC2086
  [ -n "${alive:-}" ] && kill -KILL $alive 2>/dev/null || true
fi

# Un port encore occupé appartient à un autre programme : on le signale sans y toucher.
for port in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  holder=""
  for _ in 1 2 3 4 5; do
    holder="$(listening_on "$port")"
    [ -z "$holder" ] && break
    sleep 0.3
  done
  if [ -n "$holder" ]; then
    echo "✗ Le port $port est occupé par un autre programme : ${holder}" >&2
    echo "  Libérez-le ou arrêtez ce programme, puis relancez ./launch.sh." >&2
    exit 1
  fi
done

# ---------------------------------------------------------------- lancement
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

echo "→ Backend  : http://127.0.0.1:$BACKEND_PORT"
npm run start --workspace=server &
PIDS+=("$!")

echo "→ Frontend : http://127.0.0.1:$FRONTEND_PORT"
npm run dev:web &
PIDS+=("$!")

if [ "$OPEN" -eq 1 ]; then
  sleep 2
  (xdg-open "http://127.0.0.1:$FRONTEND_PORT" || open "http://127.0.0.1:$FRONTEND_PORT") >/dev/null 2>&1 || true
fi

echo "→ Ctrl+C pour arrêter."
# Si l'un des deux processus s'arrête, on arrête tout.
wait -n
