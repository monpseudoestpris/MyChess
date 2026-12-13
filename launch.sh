#!/usr/bin/env bash
# Lance SquareOne en local (par défaut) ou sur le réseau local (--lan).
# Nettoie d'abord les anciens runs de CE projet (jamais les processus d'autres programmes).
# Usage : ./launch.sh [options]
#   --open                 ouvre le navigateur par défaut
#   --lan                  expose l'app sur le réseau local (port unique, sert web/dist)
#   --dev                  combiné avec --lan, lance aussi Vite dev sur 0.0.0.0:5173
#   --port <N>             port du serveur (défaut : 3101)
#   --pin [CODE]           protège l'accès par code PIN (aléatoire si CODE omis)
#   --allow-host <HOTE>    autorise un nom d'hôte LAN supplémentaire (répétable)
#   --rebuild              force le rebuild de web/dist avant le lancement --lan
#   -h, --help             affiche cette aide
set -euo pipefail

cd "$(dirname "$0")"
ROOT="$(pwd -P)"
BACKEND_PORT=3101
FRONTEND_PORT=5173

OPEN=0
LAN=0
DEV_MODE=0
REBUILD=0
USE_PIN=0
PIN_VALUE=""
ALLOW_HOSTS=()

while [ $# -gt 0 ]; do
  case "$1" in
    --open) OPEN=1; shift ;;
    --lan) LAN=1; shift ;;
    --dev) DEV_MODE=1; shift ;;
    --rebuild) REBUILD=1; shift ;;
    --port)
      [ $# -ge 2 ] || { echo "Option --port : numéro de port manquant" >&2; exit 2; }
      BACKEND_PORT="$2"; shift 2 ;;
    --pin)
      USE_PIN=1
      if [ $# -ge 2 ] && [[ "$2" != --* ]]; then
        PIN_VALUE="$2"; shift 2
      else
        PIN_VALUE="auto"; shift
      fi ;;
    --allow-host)
      [ $# -ge 2 ] || { echo "Option --allow-host : nom d'hôte manquant" >&2; exit 2; }
      ALLOW_HOSTS+=("$2"); shift 2 ;;
    -h|--help)
      sed -n '2,12p' "$0"; exit 0 ;;
    *)
      echo "Option inconnue : $1" >&2; exit 2 ;;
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
  echo "→ Nettoyage des anciens runs de SquareOne (PID : ${stale})"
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

PORTS_TO_CHECK=("$BACKEND_PORT")
if [ "$LAN" -eq 0 ] || [ "$DEV_MODE" -eq 1 ]; then
  PORTS_TO_CHECK+=("$FRONTEND_PORT")
fi

# Un port encore occupé appartient à un autre programme : on le signale sans y toucher.
for port in "${PORTS_TO_CHECK[@]}"; do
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

SERVER_ARGS=(--port "$BACKEND_PORT")
if [ "$LAN" -eq 1 ]; then
  SERVER_ARGS+=(--lan)
fi
if [ "$USE_PIN" -eq 1 ]; then
  SERVER_ARGS+=(--pin "$PIN_VALUE")
fi
for h in "${ALLOW_HOSTS[@]}"; do
  SERVER_ARGS+=(--allow-host "$h")
done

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

if [ "$LAN" -eq 1 ] && [ "$DEV_MODE" -eq 0 ]; then
  if [ "$REBUILD" -eq 1 ] || [ ! -f web/dist/index.html ]; then
    echo "→ Build du frontend (web/dist)…"
    npm run build
  fi
  SERVER_ARGS+=(--serve-web)
  if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi "active"; then
    echo "ℹ Pare-feu UFW actif : assurez-vous que le port $BACKEND_PORT/tcp est ouvert (sudo ufw allow $BACKEND_PORT/tcp)."
  fi
  npm run start --workspace=server -- "${SERVER_ARGS[@]}" &
  PIDS+=("$!")

  if [ "$OPEN" -eq 1 ]; then
    sleep 2
    (xdg-open "http://127.0.0.1:$BACKEND_PORT" || open "http://127.0.0.1:$BACKEND_PORT") >/dev/null 2>&1 || true
  fi
else
  echo "→ Backend  : http://127.0.0.1:$BACKEND_PORT"
  npm run start --workspace=server -- "${SERVER_ARGS[@]}" &
  PIDS+=("$!")

  if [ "$LAN" -eq 1 ]; then
    echo "→ Frontend (LAN dev) : http://0.0.0.0:$FRONTEND_PORT"
    npx --workspace=web vite --host 0.0.0.0 --port "$FRONTEND_PORT" &
  else
    echo "→ Frontend : http://127.0.0.1:$FRONTEND_PORT"
    npm run dev:web &
  fi
  PIDS+=("$!")

  if [ "$OPEN" -eq 1 ]; then
    sleep 2
    (xdg-open "http://127.0.0.1:$FRONTEND_PORT" || open "http://127.0.0.1:$FRONTEND_PORT") >/dev/null 2>&1 || true
  fi
fi

echo "→ Ctrl+C pour arrêter."
# Si l'un des processus s'arrête, on arrête tout.
wait -n
