#!/bin/sh
set -eu

BUILDROOT_SOURCE=/opt/buildroot
PROJECT=/workspace
OUTPUT=/buildroot-output
DOWNLOADS="$PROJECT/buildroot/dl"
DEFCONFIG="$PROJECT/buildroot/shellgame_x86_defconfig"
IMAGES="$OUTPUT/images"

mkdir -p "$OUTPUT" "$DOWNLOADS"

if [ "$(id -u)" -eq 0 ]; then
    if [ ! -f "$OUTPUT/.ownership-initialized" ]; then
        chown -R "${BUILD_UID:?}:${BUILD_GID:?}" "$OUTPUT"
        : > "$OUTPUT/.ownership-initialized"
        chown "${BUILD_UID}:${BUILD_GID}" "$OUTPUT/.ownership-initialized"
    fi
    exec gosu "${BUILD_UID}:${BUILD_GID}" "$0" "$@"
fi

run_make() {
    make -C "$BUILDROOT_SOURCE" O="$OUTPUT" BR2_DL_DIR="$DOWNLOADS" "$@"
}

ensure_config() {
    if [ ! -f "$OUTPUT/.config" ]; then
        run_make BR2_DEFCONFIG="$DEFCONFIG" defconfig
    fi
}

command=${1:-help}
if [ "$#" -gt 0 ]; then
    shift
fi

case "$command" in
    config)
        run_make BR2_DEFCONFIG="$DEFCONFIG" defconfig
        ;;
    menuconfig)
        ensure_config
        run_make menuconfig
        ;;
    save)
        ensure_config
        run_make BR2_DEFCONFIG="$DEFCONFIG" savedefconfig
        ;;
    build)
        ensure_config
        run_make BR2_DEFCONFIG="$DEFCONFIG" savedefconfig
        run_make -j"${JOBS:-2}"
        install -m 0644 "$IMAGES/bzImage" "$PROJECT/public/v86/shellgame-bzImage"
        install -m 0644 "$IMAGES/rootfs.cpio.gz" "$PROJECT/public/v86/shellgame-rootfs.cpio.gz"
        printf 'Built and installed the game image in public/v86/.\n'
        ;;
    clean)
        ensure_config
        run_make clean
        ;;
    help|--help|-h)
        cat <<'EOF'
Usage: ./scripts/buildroot.sh <command>

Commands:
  config      Reset the Buildroot .config from shellgame_x86_defconfig
  menuconfig  Select packages and configure the guest
  save        Save menuconfig changes back to the project defconfig
  build       Build and install the x86 kernel and initramfs for v86
  clean       Remove generated Buildroot output (downloads are kept)
EOF
        ;;
    *)
        printf 'Unknown Buildroot command: %s\n' "$command" >&2
        exit 2
        ;;
esac
