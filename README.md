# Shellgame

A browser-only prototype for a Linux shell puzzle. The x86 guest runs in v86/WebAssembly; the initial Buildroot kernel, BIOS files, emulator code, and game UI are served from this project. The guest has no emulated network device.

The terminal UI is xterm.js running in the browser, not a native macOS terminal. v86 connects it to the emulated Linux serial console: keystrokes travel into the guest as serial input, and Linux terminal output is rendered back in the page. That gives normal terminal behavior for Backspace, arrow keys, selection/copy, and paste. When text is selected, Ctrl/Cmd+C copies it; without a selection, Ctrl+C is sent to Linux as an interrupt. The terminal grid resizes to fit its panel; its scrollbar is hidden while scrollback remains available by scrolling.

## Run locally

Requires Node.js and pnpm. On macOS with Homebrew:

```sh
brew install node pnpm
pnpm install
pnpm dev
```

Run `pnpm typecheck` to check the TypeScript source.

## Deploy to GitHub Pages

The GitHub Actions workflow builds and deploys the page to
`https://marek-bauer.github.io/make-it-pass/` whenever changes are pushed to
`master`, or when manually triggered from the Actions tab. In the repository's
**Settings → Pages**, set the build and deployment source to **GitHub Actions**.

Build the guest image at least once using the instructions below before starting Vite. The visible serial terminal automatically logs in as the unprivileged `player` user, clears the boot output, and displays `# Good luck`. Terminal input and the **Run check.sh** button stay disabled until level setup succeeds. Level metadata and its initial `check.sh` and root setup script are defined in `src/level.ts`; the root-created check defaults to executable but read-only, while level 1 explicitly grants the `player` group write access. The **Run check.sh** button executes it as `player` in a separate, hidden root-controlled serial session and reports whether it exited with code 0. The guest root password is `I-am-a-cheater`; it is intentionally public and is not a security boundary. Restarting the machine resets the guest.

## Build your own Linux image

The Buildroot config targets 32-bit x86 and boots with a serial login prompt. The emulator allocates 256 MiB of guest RAM for the Python-enabled image. On macOS, build it in the local Colima Linux VM:

```sh
brew install colima docker
colima start --cpu 4 --memory 3 --disk 50
./scripts/buildroot.sh menuconfig
```

In `menuconfig`, choose packages under **Target packages** (for example, bash, vim, coreutils, or Python), then save and build:

```sh
./scripts/buildroot.sh save
./scripts/buildroot.sh build
pnpm dev
```

`buildroot/shellgame_x86_defconfig` is Buildroot's minimal defconfig: it records non-default settings, not a full inventory. The image includes Bash, Vim, Nano, Python 3, and common GNU tools (Coreutils, Findutils, grep, sed, gawk, diffutils, less, file, and patch), alongside default BusyBox. It creates the `player` account, adds a second getty on `ttyS1` for the hidden controller, and runs a root cwd monitor on `ttyS2` that reads the player shell's working directory through `/proc`. The browser requests a check 100 ms after Enter and retries every 3 seconds; the monitor blocks between requests. Select more tools in `menuconfig`; their `BR2_PACKAGE_*` entries are saved by `save` or automatically by `build`. The build installs `bzImage` and `rootfs.cpio.gz` under `public/v86/`; the game boots those files. Build output is kept in a persistent Docker volume, while package downloads are cached in `buildroot/dl/`. It defaults to one build job to fit a 3 GB Colima VM; set `BUILDROOT_JOBS=2` before the command if you have assigned more memory. Buildroot sources are pinned to 2025.02.9 in `buildroot/Dockerfile`. The first build can take a while; later builds reuse cached output.

## Prototype notes

- SeaBIOS and VGA BIOS are still used by the emulated PC; the Linux kernel and root filesystem are built by this project’s Buildroot config. The BIOS files come from `https://copy.sh/v86/bios/`.
- v86, its WebAssembly module, BIOS files, and the Linux image are local assets. After dependencies and these assets are present, the page does not load the VM from a CDN.
- The game image has no emulated network device. Add guest tools in Buildroot’s menuconfig; later levels can add read-only checks and progression.
