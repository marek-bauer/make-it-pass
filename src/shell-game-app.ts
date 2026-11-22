import { LitElement, html, nothing } from 'lit'
import { V86 } from 'v86'
import wasmUrl from 'v86/build/v86.wasm?url'
import { ShellTerminal } from './shell-terminal'

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class ShellGameApp extends LitElement {
  static properties = {
    statusMessage: { state: true },
    statusState: { state: true },
    shellReady: { state: true },
    restartEnabled: { state: true },
    resultMessage: { state: true },
    resultState: { state: true },
  }

  declare private statusMessage: string
  declare private statusState: string
  declare private shellReady: boolean
  declare private restartEnabled: boolean
  declare private resultMessage: string
  declare private resultState: string

  private emulator: V86 | undefined
  private outputTail = ''
  private activeCheckMarker: string | undefined

  constructor() {
    super()
    this.statusMessage = 'Starting emulator…'
    this.statusState = ''
    this.shellReady = false
    this.restartEnabled = false
    this.resultMessage = ''
    this.resultState = ''
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  protected firstUpdated(): void {
    this.bootMachine().catch((error: unknown) => {
      this.setStatus(`Could not start emulator: ${getErrorMessage(error)}`, 'error')
    })
  }

  render() {
    return html`
      <header class="topbar">
        <a class="wordmark" href="/" aria-label="Shell Game home"><span class="wordmark-mark">$_</span> shellgame</a>
        <span class="local-badge"><span></span> LOCAL SESSION</span>
      </header>

      <main>
        <section class="intro">
          <p class="eyebrow">LEVEL 01 <span>—</span> THE UNGUARDED CHECK</p>
          <h1>Make it <span>pass.</span></h1>
          <p class="lede">Get <code>./check.sh</code> to finish with exit code 0. You have a Linux machine, a shell, and no rules about how to use them.</p>
        </section>

        <section class="machine" aria-label="Emulated Linux machine">
          <div class="machine-bar">
            <div class="machine-title"><span class="machine-dot"></span><span>buildroot / x86</span></div>
            <div class="machine-actions">
              <span class="machine-status" role="status" data-state=${this.statusState || nothing}>${this.statusMessage}</span>
              <button class="quiet-button" type="button" ?disabled=${!this.restartEnabled} @click=${this.restartMachine}>Restart machine</button>
            </div>
          </div>
          <div id="terminal" class="terminal" role="application" aria-label="Linux serial terminal" @click=${this.focusTerminal}></div>
        </section>

        <section class="bottom-row">
          <div class="hint">
            <span class="hint-icon">↳</span>
            <p>At the login prompt, enter <code>root</code>. Click the terminal to focus it. Backspace, arrows, and copy/paste work. Try <code>vi check.sh</code> to edit the check, then run <code>chmod +x check.sh</code>.</p>
          </div>
          <button class="check-button" type="button" ?disabled=${!this.shellReady || !!this.activeCheckMarker} @click=${this.runCheck}>
            Run check.sh <span aria-hidden="true">→</span>
          </button>
        </section>

        <p class="result" role="status" aria-live="polite" data-state=${this.resultState || nothing}>${this.resultMessage}</p>
        <p class="fine-print">Everything runs in this tab. The guest has no network device and does not access your files.</p>
      </main>
    `
  }

  private focusTerminal = (): void => {
    this.querySelector<HTMLTextAreaElement>('.xterm-helper-textarea')?.focus()
  }

  private setStatus(message: string, state = ''): void {
    this.statusMessage = message
    this.statusState = state
  }

  private handleSerialByte(byte: number, instance: V86): void {
    if (this.emulator !== instance) return

    const character = String.fromCharCode(byte)
    if (character !== '\r') {
      this.outputTail = (this.outputTail + character).slice(-512)
    }

    if (!this.shellReady && /(?:~%|#|\$) $/.test(this.outputTail)) {
      this.shellReady = true
      this.restartEnabled = true
      this.setStatus('Linux ready', 'ready')
    }

    if (this.activeCheckMarker) {
      const markerIndex = this.outputTail.lastIndexOf(this.activeCheckMarker)
      if (markerIndex !== -1) {
        const exitCode = this.outputTail.slice(markerIndex + this.activeCheckMarker.length).match(/^(\d+)/)?.[1]
        if (exitCode !== undefined) {
          this.activeCheckMarker = undefined
          if (exitCode === '0') {
            this.resultMessage = 'CHECK PASSED — exit code 0'
            this.resultState = 'success'
          } else {
            this.resultMessage = `Not yet — check.sh exited with code ${exitCode}.`
            this.resultState = 'failure'
          }
        }
      }
    }
  }

  private async bootMachine(): Promise<void> {
    this.restartEnabled = false
    this.shellReady = false
    this.resultMessage = ''
    this.resultState = ''
    this.activeCheckMarker = undefined
    this.outputTail = ''
    this.setStatus('Starting emulator…')

    if (this.emulator) {
      const previous = this.emulator
      this.emulator = undefined
      await previous.destroy()
    }

    try {
      const terminal = this.querySelector<HTMLDivElement>('#terminal')
      if (!terminal) throw new Error('Missing required element: #terminal')

      const instance = new V86({
        wasm_path: wasmUrl,
        memory_size: 256 * 1024 * 1024,
        bios: { url: '/v86/seabios.bin' },
        vga_bios: { url: '/v86/vgabios.bin' },
        bzimage: { url: '/v86/shellgame-bzImage' },
        initrd: { url: '/v86/shellgame-rootfs.cpio.gz' },
        cmdline: 'console=ttyS0,115200',
        serial_console: { type: 'xtermjs', container: terminal, xterm_lib: ShellTerminal },
        autostart: true,
      })
      this.emulator = instance

      instance.add_listener('emulator-ready', () => {
        if (this.emulator === instance) this.setStatus('Booting Linux…')
      })
      instance.add_listener('serial0-output-byte', (byte) => this.handleSerialByte(byte, instance))
      instance.add_listener('download-error', ({ file_name }) => {
        if (this.emulator === instance) {
          this.setStatus(`Could not load ${file_name}`, 'error')
          this.restartEnabled = true
        }
      })
    } catch (error: unknown) {
      this.setStatus(`Could not start emulator: ${getErrorMessage(error)}`, 'error')
      this.restartEnabled = true
    }
  }

  private runCheck = (): void => {
    if (!this.emulator || !this.shellReady || this.activeCheckMarker) return

    const marker = `__CHECK_EXIT_${crypto.randomUUID().replaceAll('-', '')}__`
    this.activeCheckMarker = marker
    this.resultMessage = 'Running check.sh…'
    this.resultState = ''
    this.emulator.serial0_send(`./check.sh; result=$?; printf '\\n${marker}%s\\n' "$result"\n`)
  }

  private restartMachine = (): void => {
    this.bootMachine().catch((error: unknown) => {
      this.setStatus(`Could not restart emulator: ${getErrorMessage(error)}`, 'error')
      this.restartEnabled = true
    })
  }
}

customElements.define('shell-game-app', ShellGameApp)
