#!/usr/bin/env bash
# Script d'installation portable de MyChess sur Linux (Debian/Ubuntu, Fedora, Arch).
# Usage : ./install.sh [options]
#   --minimal              socle + Node/build + Stockfish uniquement
#   --cpu                  complet CPU : Stockfish, Rodent IV/V, Lc0 (OpenBLAS) + Maia & T1
#   --rocm                 complet AMD GPU : idem + ROCm/OpenCL + Lc0 GPU + Maia, T1 & T3
#   --syzygy               télécharge aussi les tablebases Syzygy 3-4 pièces (~6,8 Mo)
#   --no-system-deps       saute l'installation des paquets système (apt/dnf/pacman)
#   --no-engines           installe uniquement Node/dépendances et build le frontend
#   -y, --non-interactive  aucune question interactive (défaut : profil --cpu)
#   -h, --help             affiche cette aide
set -euo pipefail

cd "$(dirname "$0")"
ROOT="$(pwd -P)"

PROFILE=""
WITH_SYZYGY=0
SKIP_SYS_DEPS=0
SKIP_ENGINES=0
NON_INTERACTIVE=0

while [ $# -gt 0 ]; do
  case "$1" in
    --minimal) PROFILE="minimal"; shift ;;
    --cpu) PROFILE="cpu"; shift ;;
    --rocm) PROFILE="rocm"; shift ;;
    --syzygy) WITH_SYZYGY=1; shift ;;
    --no-system-deps) SKIP_SYS_DEPS=1; shift ;;
    --no-engines) SKIP_ENGINES=1; shift ;;
    -y|--non-interactive) NON_INTERACTIVE=1; shift ;;
    -h|--help) sed -n '2,11p' "$0"; exit 0 ;;
    *) echo "Option inconnue : $1 (essayez ./install.sh --help)" >&2; exit 2 ;;
  esac
done

has_amd_gpu() {
  command -v lspci >/dev/null 2>&1 && lspci 2>/dev/null | grep -iE 'vga|3d|display' | grep -iqE 'amd|ati|radeon'
}

node_major() {
  if ! command -v node >/dev/null 2>&1; then
    echo 0
    return
  fi
  node -v | sed -E 's/^v([0-9]+).*/\1/'
}

detect_pkg_manager() {
  if command -v apt-get >/dev/null 2>&1; then echo "apt"
  elif command -v dnf >/dev/null 2>&1; then echo "dnf"
  elif command -v pacman >/dev/null 2>&1; then echo "pacman"
  else echo "unknown"
  fi
}

# ---------------------------------------------------------------- 1. Choix du profil
if [ -z "$PROFILE" ]; then
  if [ "$NON_INTERACTIVE" -eq 1 ] || [ ! -t 0 ]; then
    PROFILE="cpu"
  else
    echo "=================================================================="
    echo " Installation de MyChess"
    echo "=================================================================="
    if has_amd_gpu; then
      echo "GPU AMD détecté sur cette machine."
    fi
    echo "Choisissez un profil d'installation :"
    echo "  1) Minimal  — App + Stockfish uniquement (rapide)"
    echo "  2) CPU      — App + Stockfish, Rodent IV/V, Lc0 (CPU OpenBLAS) + Maia & T1"
    echo "  3) AMD ROCm — App + Stockfish, Rodent IV/V, Lc0 (GPU ROCm/OpenCL) + Maia, T1 & T3"
    printf "Votre choix [2] : "
    read -r choice
    case "${choice:-2}" in
      1) PROFILE="minimal" ;;
      2) PROFILE="cpu" ;;
      3) PROFILE="rocm" ;;
      *) echo "Choix invalide : $choice" >&2; exit 2 ;;
    esac
    if [ "$WITH_SYZYGY" -eq 0 ]; then
      printf "Installer aussi les tablebases Syzygy 3-4 pièces (~6,8 Mo) ? [O/n] : "
      read -r syz_ans
      case "${syz_ans:-O}" in
        n|N|non|NON) WITH_SYZYGY=0 ;;
        *) WITH_SYZYGY=1 ;;
      esac
    fi
  fi
fi

echo "→ Profil sélectionné : $PROFILE (Syzygy 3-4 : $WITH_SYZYGY)"

# ---------------------------------------------------------------- 2. Prérequis système
install_system_deps() {
  local pm
  pm="$(detect_pkg_manager)"
  echo "→ Détection du gestionnaire de paquets : $pm"

  case "$pm" in
    apt)
      local pkgs=(git curl ca-certificates zstd p7zip-full tar xz-utils)
      if [ "$PROFILE" = "cpu" ] || [ "$PROFILE" = "rocm" ]; then
        pkgs+=(build-essential golang-go meson ninja-build pkg-config libopenblas-dev zlib1g-dev pciutils)
      fi
      sudo apt-get update
      sudo apt-get install -y "${pkgs[@]}"
      if [ "$(node_major)" -lt 18 ]; then
        echo "→ Installation de Node.js 20 LTS…"
        curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
        sudo apt-get install -y nodejs
      fi
      ;;
    dnf)
      local pkgs=(git curl ca-certificates zstd p7zip p7zip-plugins tar xz)
      if [ "$PROFILE" = "cpu" ] || [ "$PROFILE" = "rocm" ]; then
        pkgs+=(gcc-c++ make golang meson ninja-build pkgconf-pkg-config openblas-devel zlib-devel pciutils)
      fi
      if [ "$(node_major)" -lt 18 ]; then
        pkgs+=(nodejs npm)
      fi
      sudo dnf install -y "${pkgs[@]}"
      ;;
    pacman)
      local pkgs=(git curl ca-certificates zstd p7zip tar xz)
      if [ "$PROFILE" = "cpu" ] || [ "$PROFILE" = "rocm" ]; then
        pkgs+=(base-devel go meson ninja pkgconf openblas zlib pciutils)
      fi
      if [ "$(node_major)" -lt 18 ]; then
        pkgs+=(nodejs npm)
      fi
      sudo pacman -Sy --needed --noconfirm "${pkgs[@]}"
      ;;
    *)
      echo "⚠ Gestionnaire de paquets non reconnu (apt/dnf/pacman absent)."
      echo "  Assurez-vous d'avoir installé : node >= 18, npm, git, curl, zstd, 7z."
      if [ "$PROFILE" != "minimal" ]; then
        echo "  Pour Rodent/Lc0 : g++, make, go, meson, ninja, pkg-config, openblas, zlib."
      fi
      ;;
  esac
}

if [ "$SKIP_SYS_DEPS" -eq 0 ]; then
  install_system_deps
else
  echo "→ Étape prérequis système ignorée (--no-system-deps)."
fi

if [ "$(node_major)" -lt 18 ]; then
  echo "✗ Node.js >= 18 est requis (détecté : $(node -v 2>/dev/null || echo 'absent'))." >&2
  exit 1
fi
echo "✓ Node.js $(node -v) / npm $(npm -v)"

# ---------------------------------------------------------------- 3. Dépendances npm & build
echo "→ Installation des dépendances npm…"
npm install --no-audit --no-fund

echo "→ Compilation du frontend (web/dist)…"
npm run build

# ---------------------------------------------------------------- 4. Support AMD ROCm optionnel
if [ "$PROFILE" = "rocm" ] && [ "$SKIP_ENGINES" -eq 0 ]; then
  if has_amd_gpu; then
    if [ ! -d /opt/rocm ] && ! command -v rocminfo >/dev/null 2>&1; then
      if [ -x "$ROOT/tools/install-lc0-rocm.sh" ] && [ "$(detect_pkg_manager)" = "apt" ]; then
        echo "→ GPU AMD détecté sans ROCm : exécution de tools/install-lc0-rocm.sh…"
        "$ROOT/tools/install-lc0-rocm.sh" || echo "⚠ Installation ROCm incomplète — repli sur Lc0 CPU si nécessaire."
      else
        echo "ℹ GPU AMD détecté : installez le toolkit ROCm de votre distribution pour activer l'accélération GPU Lc0."
      fi
    else
      echo "✓ Toolkit ROCm déjà présent."
    fi
  else
    echo "ℹ Aucun GPU AMD détecté via lspci : Lc0 sera compilé/configuré en mode CPU."
  fi
fi

# ---------------------------------------------------------------- 5. Installation moteurs & Syzygy
if [ "$SKIP_ENGINES" -eq 0 ]; then
  CLI_ARGS=(--profile "$PROFILE" --data "$ROOT/data")
  if [ "$WITH_SYZYGY" -eq 1 ]; then
    CLI_ARGS+=(--syzygy)
  fi
  npm run install-engines --workspace=server -- "${CLI_ARGS[@]}"
else
  echo "→ Installation des moteurs ignorée (--no-engines)."
fi

# ---------------------------------------------------------------- 6. Vérification finale
if [ ! -f "$ROOT/web/dist/index.html" ]; then
  echo "✗ Build frontend manquant : $ROOT/web/dist/index.html" >&2
  exit 1
fi

echo ""
echo "=================================================================="
echo " MyChess est installé et prêt !"
echo "=================================================================="
echo "  Lancer en local uniquement :"
echo "    ./launch.sh --open"
echo ""
echo "  Lancer sur le réseau local (accessible depuis d'autres machines) :"
echo "    ./launch.sh --lan"
echo ""
echo "  Lancer sur le réseau local avec code PIN de protection :"
echo "    ./launch.sh --lan --pin"
echo "=================================================================="
