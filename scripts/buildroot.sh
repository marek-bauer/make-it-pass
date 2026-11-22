#!/bin/sh
set -eu

PROJECT_ROOT=$(CDPATH= cd "$(dirname "$0")/.." && pwd)
IMAGE=shellgame-buildroot:2025.02.9
BUILD_UID=$(id -u)
BUILD_GID=$(id -g)

if ! docker info >/dev/null 2>&1; then
    printf 'Docker is not running. Start the local Linux VM with: colima start\n' >&2
    exit 1
fi

mkdir -p "$PROJECT_ROOT/buildroot/dl" "$PROJECT_ROOT/public/v86"

docker build \
    --tag "$IMAGE" \
    --file "$PROJECT_ROOT/buildroot/Dockerfile" \
    "$PROJECT_ROOT/buildroot"

if [ "$#" -eq 0 ]; then
    set -- help
fi

COMMAND=$1
shift

if [ "$COMMAND" = menuconfig ]; then
    docker run --rm -it \
        --env HOME=/workspace/buildroot \
        --env JOBS="${BUILDROOT_JOBS:-1}" \
        --env BUILD_UID="$BUILD_UID" \
        --env BUILD_GID="$BUILD_GID" \
        --mount type=volume,source=shellgame-buildroot-output,target=/buildroot-output \
        --mount "type=bind,source=$PROJECT_ROOT,target=/workspace" \
        --workdir /workspace \
        "$IMAGE" "$COMMAND" "$@"
else
    docker run --rm \
        --env HOME=/workspace/buildroot \
        --env JOBS="${BUILDROOT_JOBS:-1}" \
        --env BUILD_UID="$BUILD_UID" \
        --env BUILD_GID="$BUILD_GID" \
        --mount type=volume,source=shellgame-buildroot-output,target=/buildroot-output \
        --mount "type=bind,source=$PROJECT_ROOT,target=/workspace" \
        --workdir /workspace \
        "$IMAGE" "$COMMAND" "$@"
fi
