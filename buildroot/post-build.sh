#!/bin/sh
set -eu

TARGET_DIR=${1:?Buildroot target directory is required}
INITTAB="$TARGET_DIR/etc/inittab"
PLAYER_LOGIN="$TARGET_DIR/usr/sbin/shellgame-player-login"

if [ ! -f "$INITTAB" ]; then
    printf 'Missing generated inittab: %s\n' "$INITTAB" >&2
    exit 1
fi

if ! grep -q '^ttyS0::respawn:' "$INITTAB"; then
    printf 'Missing ttyS0 getty entry in %s\n' "$INITTAB" >&2
    exit 1
fi

if [ ! -f "$PLAYER_LOGIN" ]; then
    printf 'Missing player auto-login helper: %s\n' "$PLAYER_LOGIN" >&2
    exit 1
fi

chmod 0755 "$PLAYER_LOGIN"
sed 's|^ttyS0::respawn:.*|ttyS0::respawn:/sbin/getty -n -l /usr/sbin/shellgame-player-login -L ttyS0 115200 vt100|' "$INITTAB" > "$INITTAB.tmp"
mv "$INITTAB.tmp" "$INITTAB"

if ! grep -q '^ttyS1::respawn:' "$INITTAB"; then
    printf '%s\n' 'ttyS1::respawn:/sbin/getty -L ttyS1 115200 vt100' >> "$INITTAB"
fi

if ! grep -q '^ttyS2::respawn:' "$INITTAB"; then
    printf '%s\n' 'ttyS2::respawn:/usr/sbin/shellgame-cwd-monitor' >> "$INITTAB"
fi
