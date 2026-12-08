#!/usr/bin/env bash
set -e

ROCM_CORE="/opt/rocm/core-10.2"
ROCM_VERSION="${ROCM_VERSION:-10.2.0}"
GPU_ARCH="${GPU_ARCH:-gfx1201}"
ORT_TAG="${ORT_TAG:-v1.22.0}"
if [ -n "${SUDO_USER:-}" ]; then
    TARGET_USER="$SUDO_USER"
    TARGET_HOME="$(getent passwd "$SUDO_USER" | cut -d: -f6)"
else
    TARGET_USER="$USER"
    TARGET_HOME="$HOME"
fi
WEIGHTS_DIR="$TARGET_HOME/.local/share/lc0"
SRC_DIR="$TARGET_HOME/src"
ORT_DIR="$SRC_DIR/onnxruntime"
ORT_INC="$ORT_DIR/include/onnxruntime/core/session"
ORT_LIB="$ORT_DIR/build/Linux/Release"
WITH_ONNX=0

for arg in "$@"; do
    case "$arg" in
        --with-onnx) WITH_ONNX=1 ;;
        --skip-onnx) WITH_ONNX=0 ;;
    esac
done

has_amd_gpu() {
    lspci 2>/dev/null | grep -iE 'vga|3d|display' | grep -iqE 'amd|ati|radeon'
}

setup_rocm_env() {
    if [ -d "$ROCM_CORE" ]; then
        export ROCM_PATH="$ROCM_CORE"
        export HIP_PATH="$ROCM_CORE"
        export PATH="$ROCM_PATH/bin:$PATH"
        export LD_LIBRARY_PATH="$ROCM_PATH/lib:${LD_LIBRARY_PATH:-}"
    fi
    if [ -d "$ORT_LIB" ]; then
        export LD_LIBRARY_PATH="$ORT_LIB:${LD_LIBRARY_PATH:-}"
    fi
}

run_verifications() {
    setup_rocm_env

    echo "=================================================================="
    echo " VÉRIFICATIONS Lc0 (CPU + GPU ROCm / OpenCL / ONNX-ROCm)"
    echo "=================================================================="

    echo "--- 1. Binaire Lc0 et backends compilés ---"
    which lc0
    lc0 --help | grep -A 2 "Backend  DEFAULT"

    echo ""
    echo "--- 2. Poids téléchargés dans $WEIGHTS_DIR ---"
    ls -lh "$WEIGHTS_DIR"

    echo ""
    echo "--- 3. Benchmark rapide CPU (modèle T1-256x10, blas) ---"
    lc0 bench --weights="$WEIGHTS_DIR/t1-256x10-distilled-swa-2432500.pb.gz" \
        --backend=blas --threads=4 --nncache=10000000

    if has_amd_gpu; then
        echo ""
        echo "--- 4. Version ROCm et détection GPU AMD ---"
        command -v amd-smi >/dev/null 2>&1 && (amd-smi version || echo "[!] amd-smi nécessite peut-être un redémarrage.")
        command -v rocminfo >/dev/null 2>&1 && (rocminfo | grep -E "Name:|Marketing Name:" | head -n 10 || true)
        command -v clinfo >/dev/null 2>&1 && (clinfo -l || true)

        echo ""
        echo "--- 5. Benchmark rapide GPU OpenCL (modèle humain Maia 1900) ---"
        lc0 bench --weights="$WEIGHTS_DIR/maia-1900.pb.gz" --backend=opencl --threads=2 \
            || echo "[!] OpenCL non actif avant redémarrage (relancez avec --verify après reboot)."

        if lc0 --help | grep -q "onnx-rocm"; then
            echo ""
            echo "--- 6. Benchmark rapide GPU ONNX-ROCm (modèle Transformer T3) ---"
            lc0 bench --weights="$WEIGHTS_DIR/t3-512x15x16h-distill-swa-2767500.pb.gz" \
                --backend=onnx-rocm --threads=2 \
                || echo "[!] onnx-rocm non actif avant redémarrage (relancez avec --verify après reboot)."
        else
            echo ""
            echo "--- 6. Backend onnx-rocm non compilé (T1/T3 tourneront sur CPU blas) ---"
        fi
    else
        echo ""
        echo "--- 4. Pas de GPU AMD détecté : mode CPU uniquement ---"
    fi

    echo "=================================================================="
    echo " Vérifications terminées."
    echo "=================================================================="
}

# Si lancé avec --verify, exécute uniquement les tests
if [ "${1:-}" = "--verify" ]; then
    run_verifications
    exit 0
fi

echo "=================================================================="
echo " 1/5 - Installation des dépendances et compilation Lc0 (CPU)"
echo "=================================================================="
sudo apt update
sudo apt install -y git meson ninja-build build-essential pkg-config \
    libopenblas-dev zlib1g-dev wget ca-certificates gpg pciutils

mkdir -p "$SRC_DIR" && cd "$SRC_DIR"
rm -rf lc0
git clone -b v0.32.1 --recurse-submodules https://github.com/LeelaChessZero/lc0.git
cd lc0

CFLAGS="-O3 -march=native" CXXFLAGS="-O3 -march=native" \
meson setup build/release --buildtype=release -Dopencl=false

ninja -C build/release
sudo cp build/release/lc0 /usr/local/bin/lc0

echo "=================================================================="
echo " 2/5 - Téléchargement des poids (Maia 1100-1900 + T1 + T3)"
echo "=================================================================="
mkdir -p "$WEIGHTS_DIR"

for elo in 1100 1200 1300 1400 1500 1600 1700 1800 1900; do
    if [ ! -s "${WEIGHTS_DIR}/maia-${elo}.pb.gz" ]; then
        echo "Téléchargement de maia-${elo}..."
        wget -q --show-progress -O "${WEIGHTS_DIR}/maia-${elo}.pb.gz" \
            "https://github.com/CSSLab/maia-chess/raw/master/maia_weights/maia-${elo}.pb.gz"
    fi
done

if [ ! -s "${WEIGHTS_DIR}/t1-256x10-distilled-swa-2432500.pb.gz" ]; then
    echo "Téléchargement de t1-256x10-distilled..."
    wget -q --show-progress -O "${WEIGHTS_DIR}/t1-256x10-distilled-swa-2432500.pb.gz" \
        "https://storage.lczero.org/files/networks-contrib/t1-256x10-distilled-swa-2432500.pb.gz"
fi

if [ ! -s "${WEIGHTS_DIR}/t3-512x15x16h-distill-swa-2767500.pb.gz" ]; then
    echo "Téléchargement de t3-512x15x16h-distill..."
    wget -q --show-progress -O "${WEIGHTS_DIR}/t3-512x15x16h-distill-swa-2767500.pb.gz" \
        "https://storage.lczero.org/files/networks-contrib/t3-512x15x16h-distill-swa-2767500.pb.gz"
fi

echo "=================================================================="
echo " 3/5 - Détection GPU AMD et installation ROCm 10.2 + OpenCL"
echo "=================================================================="
if has_amd_gpu; then
    echo "GPU AMD détecté ! Installation de ROCm 10.2.0 ($GPU_ARCH) + OpenCL..."

    # Nettoyage d'une éventuelle ancienne version ROCm
    sudo amdgpu-install --uninstall -y || true
    sudo apt purge -y 'rocm*' 'hip*' 'amdrocm*' || true
    sudo rm -f /etc/apt/sources.list.d/rocm.list \
               /etc/apt/sources.list.d/amdgpu.list \
               /etc/apt/preferences.d/rocm-pin-600
    sudo apt autoremove --purge -y

    # Dépôt officiel ROCm 10.2 (Ubuntu 24.04)
    sudo mkdir -p --mode=0755 /etc/apt/keyrings
    wget -qO - https://stable.repo.amd.com/rocm/gpg/packages.gpg \
        | gpg --dearmor \
        | sudo tee /etc/apt/keyrings/amdrocm.gpg > /dev/null

    sudo tee /etc/apt/sources.list.d/amdrocm-stable.sources << 'EOF'
X-Repo-Id: amdrocm-stable
Types: deb
URIs: https://stable.repo.amd.com/rocm/core/packages/ubuntu2404/
Suites: stable
Components: main
Signed-By: /etc/apt/keyrings/amdrocm.gpg
EOF

    sudo apt update
    sudo apt install -y "amdrocm10.2-${GPU_ARCH}" "amdrocm-core-sdk10.2-${GPU_ARCH}" \
        ocl-icd-opencl-dev opencl-headers clinfo
    sudo usermod -aG render,video "$TARGET_USER"

    if ! grep -q "ROCM_PATH=$ROCM_CORE" "$TARGET_HOME/.bashrc"; then
        cat << EOF >> "$TARGET_HOME/.bashrc"

# ROCm 10.2
export ROCM_PATH=$ROCM_CORE
export HIP_PATH=$ROCM_CORE
export PATH="\$ROCM_PATH/bin:\$PATH"
export LD_LIBRARY_PATH="\$ROCM_PATH/lib:\$LD_LIBRARY_PATH"
EOF
    fi

    # Enregistrement du pilote OpenCL (ROCm en priorité, sinon Mesa)
    AMDOCL=$(find /opt/rocm* -name "libamdocl64.so" 2>/dev/null | head -n 1 || true)
    if [ -n "$AMDOCL" ]; then
        sudo mkdir -p /etc/OpenCL/vendors
        echo "$AMDOCL" | sudo tee /etc/OpenCL/vendors/amdocl64.icd > /dev/null
    else
        sudo apt install -y mesa-opencl-icd
    fi

    setup_rocm_env

    echo "=================================================================="
    echo " 4/5 - ONNX Runtime ROCm (pour T1/T3 sur GPU) + recompilation Lc0"
    echo "=================================================================="
    ONNX_MESON_FLAGS=()
    if [ "$WITH_ONNX" -eq 1 ]; then
        sudo apt install -y cmake python3-dev python3-numpy libeigen3-dev libdrm-dev
        if [ ! -f "$ORT_LIB/libonnxruntime_providers_rocm.so" ]; then
            DETECTED_ROCM_VER="$(cat "$ROCM_CORE/.info/version"* 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1 || true)"
            EFFECTIVE_ROCM_VER="${DETECTED_ROCM_VER:-$ROCM_VERSION}"
            if ! grep -qE '^[0-9]+\.[0-9]+\.[0-9]+-[0-9]+' "$ROCM_CORE/.info/version" 2>/dev/null; then
                echo "Écriture de $ROCM_CORE/.info/version (${EFFECTIVE_ROCM_VER}-0) au format attendu par CMake d'ONNX Runtime..."
                sudo mkdir -p "$ROCM_CORE/.info"
                echo "${EFFECTIVE_ROCM_VER}-0" | sudo tee "$ROCM_CORE/.info/version" > /dev/null
            fi
            echo "Compilation d'ONNX Runtime ${ORT_TAG} avec ROCm ${EFFECTIVE_ROCM_VER} ($GPU_ARCH) — cette étape peut prendre 15–30 min..."
            cd "$SRC_DIR"
            if [ ! -d "$ORT_DIR/.git" ]; then
                rm -rf onnxruntime
                git clone --depth 1 -b "$ORT_TAG" --recursive https://github.com/microsoft/onnxruntime.git
            fi
            cd "$ORT_DIR"
            ./build.sh --config Release --build_shared_lib --parallel \
                --use_rocm --rocm_home "$ROCM_CORE" --rocm_version "$EFFECTIVE_ROCM_VER" \
                --cmake_extra_defines "CMAKE_HIP_ARCHITECTURES=$GPU_ARCH" \
                    FETCHCONTENT_SOURCE_DIR_EIGEN3=/usr/include/eigen3 \
                --allow_running_as_root --skip_tests
        else
            echo "ONNX Runtime ROCm déjà compilé dans $ORT_LIB (réutilisé)."
        fi

        if [ -f "$ORT_LIB/libonnxruntime_providers_rocm.so" ]; then
            # Enregistre libonnxruntime.so et ROCm dans ldconfig pour que lc0 fonctionne sans LD_LIBRARY_PATH
            sudo tee /etc/ld.so.conf.d/lc0-rocm-onnx.conf << EOF > /dev/null
$ROCM_CORE/lib
$ORT_LIB
EOF
            sudo ldconfig
            ONNX_MESON_FLAGS=(
                -Donnx=true
                "-Donnx_include=$ORT_INC"
                "-Donnx_libdir=$ORT_LIB"
            )
            echo "ONNX Runtime ROCm prêt : le backend onnx-rocm sera activé dans Lc0 !"
        fi
    else
        echo "Build GPU OpenCL + CPU OpenBLAS (ajoutez --with-onnx pour compiler aussi ONNX Runtime ROCm)."
    fi

    # Recompilation de Lc0 avec OpenBLAS + OpenCL (+ ONNX-ROCm si compilé)
    cd "$SRC_DIR/lc0"
    rm -rf build
    CFLAGS="-O3 -march=native" CXXFLAGS="-O3 -march=native" \
    meson setup build/release \
        --buildtype=release \
        -Dopencl=true \
        -Dopencl_include=/usr/include \
        -Dopencl_libdirs=/usr/lib/x86_64-linux-gnu \
        "${ONNX_MESON_FLAGS[@]}"

    ninja -C build/release
    sudo cp build/release/lc0 /usr/local/bin/lc0
else
    echo "Aucun GPU AMD détecté : conservation de la version CPU (OpenBLAS)."
fi

echo "=================================================================="
echo " 5/5 - Lancement des vérifications"
echo "=================================================================="
run_verifications

if has_amd_gpu; then
    echo ""
    echo ">>> Si le GPU n'était pas encore détecté, redémarrez puis lancez :"
    echo ">>> bash $0 --verify"
fi
