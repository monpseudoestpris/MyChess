#!/usr/bin/env bash
# Script d'installation portable de SquareOne sur Linux (Debian/Ubuntu, Fedora, Arch).
set -euo pipefail

cd "$(dirname "$0")"
ROOT="$(pwd -P)"

usage() {
  cat <<'EOF'
Script d'installation portable de SquareOne sur Linux (Debian/Ubuntu, Fedora, Arch).
Usage : ./install.sh [options]
  --minimal              socle + Node/build + Stockfish uniquement
  --cpu                  complet CPU : Stockfish, Rodent IV/V, Lc0 (OpenBLAS) + Maia & T1
  --rocm                 complet AMD GPU : idem + ROCm/OpenCL + Lc0 GPU + Maia, T1 & T3
  --syzygy               télécharge aussi les tablebases Syzygy 3-4 pièces (~6,8 Mo)
  --data <dir>           dossier de données cible (défaut : ./data)
  --no-reuse-lc0         force la recompilation de Lc0 même si un binaire existe déjà
  --no-system-deps       saute l'installation des paquets système (apt/dnf/pacman)
  --no-engines           installe uniquement Node/dépendances et build le frontend
  -y, --non-interactive  aucune question interactive (défaut : profil --cpu)
  -h, --help             affiche cette aide
EOF
}

PROFILE=""
WITH_SYZYGY=0
SKIP_SYS_DEPS=0
SKIP_ENGINES=0
NO_REUSE_LC0=0
NON_INTERACTIVE=0
DATA_DIR="$ROOT/data"

while [ $# -gt 0 ]; do
  case "$1" in
    --minimal) PROFILE="minimal"; shift ;;
    --cpu) PROFILE="cpu"; shift ;;
    --rocm) PROFILE="rocm"; shift ;;
    --syzygy) WITH_SYZYGY=1; shift ;;
    --data)
      [ $# -ge 2 ] || { echo "Option --data : chemin manquant" >&2; exit 2; }
      DATA_DIR="$2"; shift 2 ;;
    --no-reuse-lc0) NO_REUSE_LC0=1; shift ;;
    --no-system-deps) SKIP_SYS_DEPS=1; shift ;;
    --no-engines) SKIP_ENGINES=1; shift ;;
    -y|--non-interactive) NON_INTERACTIVE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Option inconnue : $1 (essayez ./install.sh --help)" >&2; exit 2 ;;
  esac
done

SUDO=()
if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO=(sudo)
  fi
fi

run_privileged() {
  if [ "$(id -u)" -ne 0 ] && [ "${#SUDO[@]}" -eq 0 ]; then
    echo "✗ Droits administrateur requis (sudo absent). Relancez en root ou avec --no-system-deps." >&2
    exit 1
  fi
  "${SUDO[@]}" "$@"
}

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
    echo " Installation de SquareOne"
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

echo "→ Profil sélectionné : $PROFILE (Syzygy 3-4 : $WITH_SYZYGY, données : $DATA_DIR)"

# ---------------------------------------------------------------- 2. Prérequis système
install_system_deps() {
  local pm
  pm="$(detect_pkg_manager)"
  echo "→ Détection du gestionnaire de paquets : $pm"

  case "$pm" in
    apt)
      local pkgs=(git curl ca-certificates zstd p7zip-full tar unzip xz-utils)
      if [ "$PROFILE" = "cpu" ] || [ "$PROFILE" = "rocm" ]; then
        pkgs+=(build-essential golang-go meson ninja-build pkg-config libopenblas-dev zlib1g-dev pciutils)
      fi
      if [ "$PROFILE" = "rocm" ]; then
        pkgs+=(ocl-icd-opencl-dev opencl-headers)
      fi
      run_privileged apt-get update
      run_privileged apt-get install -y "${pkgs[@]}"
      if [ "$(node_major)" -lt 18 ]; then
        echo "→ Installation de Node.js 22 LTS…"
        curl -fsSL https://deb.nodesource.com/setup_22.x | run_privileged bash -
        run_privileged apt-get install -y nodejs
      fi
      ;;
    dnf)
      local pkgs=(git curl ca-certificates zstd p7zip p7zip-plugins tar unzip xz)
      if [ "$PROFILE" = "cpu" ] || [ "$PROFILE" = "rocm" ]; then
        pkgs+=(gcc-c++ make golang meson ninja-build pkgconf-pkg-config openblas-devel zlib-devel pciutils)
      fi
      if [ "$PROFILE" = "rocm" ]; then
        pkgs+=(ocl-icd-devel opencl-headers)
      fi
      if [ "$(node_major)" -lt 18 ]; then
        pkgs+=(nodejs npm)
      fi
      run_privileged dnf install -y "${pkgs[@]}"
      ;;
    pacman)
      local pkgs=(git curl ca-certificates zstd p7zip tar unzip xz)
      if [ "$PROFILE" = "cpu" ] || [ "$PROFILE" = "rocm" ]; then
        pkgs+=(base-devel go meson ninja pkgconf openblas zlib pciutils)
      fi
      if [ "$PROFILE" = "rocm" ]; then
        pkgs+=(ocl-icd opencl-headers)
      fi
      if [ "$(node_major)" -lt 18 ]; then
        pkgs+=(nodejs npm)
      fi
      run_privileged pacman -Sy --needed --noconfirm "${pkgs[@]}"
      ;;
    *)
      echo "⚠ Gestionnaire de paquets non reconnu (apt/dnf/pacman absent)."
      echo "  Assurez-vous d'avoir installé : node >= 18 (22 LTS recommandé), npm, git, curl, zstd, unzip, 7z."
      if [ "$PROFILE" != "minimal" ]; then
        echo "  Pour Rodent/Lc0 : g++, make, go, meson, ninja, pkg-config, openblas, zlib."
      fi
      if [ "$PROFILE" = "rocm" ]; then
        echo "  Pour Lc0 ROCm/OpenCL : ocl-icd, opencl-headers et toolkit ROCm."
      fi
      ;;
  esac
}

if [ "$SKIP_SYS_DEPS" -eq 0 ]; then
  install_system_deps
else
  echo "→ Étape prérequis système ignorée (--no-system-deps)."
fi

NODE_MAJ="$(node_major)"
if [ "$NODE_MAJ" -lt 18 ]; then
  echo "✗ Node.js >= 18 est requis (détecté : $(node -v 2>/dev/null || echo 'absent'))." >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "✗ npm est requis mais introuvable dans le PATH." >&2
  exit 1
fi
echo "✓ Node.js $(node -v) / npm $(npm -v)"
if [ "$NODE_MAJ" -lt 22 ]; then
  echo "ℹ Node.js 22 LTS est recommandé (préconisé par @google/genai pour le Prof d'échecs IA optionnel)."
fi

# Vérification légère des outils requis pour l'installation des moteurs
if [ "$SKIP_ENGINES" -eq 0 ]; then
  MISSING_TOOLS=()
  command -v tar >/dev/null 2>&1 || MISSING_TOOLS+=("tar")
  if [ "$PROFILE" = "cpu" ] || [ "$PROFILE" = "rocm" ]; then
    for bin in g++ make go meson ninja pkg-config; do
      command -v "$bin" >/dev/null 2>&1 || MISSING_TOOLS+=("$bin")
    done
    if ! command -v 7z >/dev/null 2>&1 && ! command -v 7zz >/dev/null 2>&1; then
      MISSING_TOOLS+=("7z")
    fi
  fi
  if [ "${#MISSING_TOOLS[@]}" -gt 0 ]; then
    echo "⚠ Outils système manquants pour le profil '$PROFILE' : ${MISSING_TOOLS[*]}"
    echo "  Certains moteurs risquent d'échouer à la compilation (relancez sans --no-system-deps)."
  fi
fi

# ---------------------------------------------------------------- 3. Dépendances npm & build
echo "→ Installation des dépendances npm…"
npm install --no-audit --no-fund

echo "→ Compilation du frontend (web/dist)…"
npm run build

# ---------------------------------------------------------------- 4. Support AMD ROCm optionnel
if [ "$PROFILE" = "rocm" ] && [ "$SKIP_ENGINES" -eq 0 ]; then
  if has_amd_gpu; then
    if [ ! -d /opt/rocm ] && ! command -v rocminfo >/dev/null 2>&1 && ! command -v amd-smi >/dev/null 2>&1; then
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
  CLI_ARGS=(--profile "$PROFILE" --data "$DATA_DIR")
  if [ "$WITH_SYZYGY" -eq 1 ]; then
    CLI_ARGS+=(--syzygy)
  fi
  if [ "$NO_REUSE_LC0" -eq 1 ]; then
    CLI_ARGS+=(--no-reuse-lc0)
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
echo " SquareOne est installé et prêt !"
echo "=================================================================="
echo "  Lancer en local uniquement :"
echo "    ./launch.sh --open"
echo ""
echo "  Lancer sur le réseau local (accessible depuis d'autres machines) :"
echo "    ./launch.sh --lan"
echo ""
echo "  Lancer sur le réseau local avec code PIN de protection :"
echo "    ./launch.sh --lan --pin"
echo ""
echo "  Options facultatives :"
echo "    • Prof d'échecs IA (Vertex AI + voix TTS) : ./setup-vertex.sh [PROJECT_ID]"
echo "      ou configurez une clé API dans Paramètres → Prof d'échecs IA."
echo "    • Poids Lc0 supplémentaires (Gyal, etc.) : Moteurs → Diagnostic Lc0."
echo "=================================================================="
