import { LitElement, html, nothing } from 'lit'
import { V86 } from 'v86'
import wasmUrl from 'v86/build/v86.wasm?url'
import { level } from './level'
import { ShellTerminal } from './shell-terminal'

const ROOT_PASSWORD = 'I-am-a-cheater'

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class ShellGameApp extends LitElement {
  static properties = {
    statusMessage: { state: true },
    statusState: { state: true },
    shellReady: { state: true },
    controllerReady: { state: true },
    levelReady: { state: true },
    restartEnabled: { state: true },
    resultMessage: { state: true },
    resultState: { state: true },
  }

  declare private statusMessage: string
  declare private statusState: string
  declare private shellReady: boolean
  declare private controllerReady: boolean
  declare private levelReady: boolean
  declare private restartEnabled: boolean
  declare private resultMessage: string
  declare private resultState: string

  private emulator: V86 | undefined
  private terminalInstance: ShellTerminal | undefined
  private outputTail = ''
  private controllerOutputTail = ''
  private controllerLoginState: 'username' | 'password' | 'shell' = 'username'
  private setupMarker: string | undefined
  private activeCheckMarker: string | undefined

  constructor() {
    super()
    this.statusMessage = 'Starting emulator…'
    this.statusState = ''
    this.shellReady = false
    this.controllerReady = false
    this.levelReady = false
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
          <p class="eyebrow">LEVEL 01 <span>—</span> ${level.title.toUpperCase()}</p>
          <h1>Make it <span>pass.</span></h1>
          <p class="lede">${level.description}</p>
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
            <p>You are logged in as <code>player</code>. Edit the provided <code>check.sh</code> so it exits with code 0. Click the terminal to focus it; Backspace, arrows, and copy/paste work.</p>
          </div>
          <button class="check-button" type="button" ?disabled=${!this.levelReady || !!this.activeCheckMarker} @click=${this.runCheck}>
            Run check.sh <span aria-hidden="true">→</span>
          </button>
        </section>

        <p class="result" role="status" aria-live="polite" data-state=${this.resultState || nothing}>${this.resultMessage}</p>
        <p class="fine-print">Everything runs in this tab. The guest has no network device and does not access your files.</p>
      </main>
    `
  }

  private focusTerminal = (): void => {
    if (!this.levelReady) return
    this.querySelector<HTMLTextAreaElement>('.xterm-helper-textarea')?.focus()
  }

  private setStatus(message: string, state = ''): void {
    this.statusMessage = message
    this.statusState = state
  }

  private setTerminalInputEnabled(enabled: boolean): void {
    if (!this.terminalInstance) return

    this.terminalInstance.options.disableStdin = !enabled
  }

  private updateReadyStatus(): void {
    if (this.shellReady && this.controllerReady && this.levelReady) {
      this.setStatus('Linux ready', 'ready')
    } else if (this.shellReady && this.controllerReady) {
      this.prepareLevel()
    } else if (this.shellReady || this.controllerReady) {
      this.setStatus('Starting check session…')
    }
  }

  private prepareLevel(): void {
    if (!this.emulator || !this.shellReady || !this.controllerReady || this.setupMarker) return

    const marker = `__LEVEL_SETUP_${crypto.randomUUID().replaceAll('-', '')}__`
    const delimiter = `__LEVEL_CHECK_${crypto.randomUUID().replaceAll('-', '')}__`
    this.setupMarker = marker
    this.setStatus('Preparing level…')
    this.controllerOutputTail = ''

    const setupCommands = level.setupScript.length > 0 ? level.setupScript.join('\n') : ':'
    const command = [
      '{',
      `cat > /home/player/check.sh <<'${delimiter}'`,
      ...level.checkScript,
      delimiter,
      '_level_setup_status=$?',
      'if [ "$_level_setup_status" -eq 0 ]; then',
      '  chown root:player /home/player/check.sh && chmod 0550 /home/player/check.sh',
      '  _level_setup_status=$?',
      'fi',
      'if [ "$_level_setup_status" -eq 0 ]; then',
      '(',
      setupCommands,
      ')',
      '  _level_setup_status=$?',
      'fi',
      `printf '\\n${marker}%s\\n' "$_level_setup_status"`,
      '}',
      '',
    ].join('\n')
    this.sendControllerInput(command)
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
      this.updateReadyStatus()
    }
  }

  private sendControllerInput(input: string): void {
    this.emulator?.serial_send_bytes(1, new TextEncoder().encode(input))
  }

  private handleControllerByte(byte: number, instance: V86): void {
    if (this.emulator !== instance) return

    const character = String.fromCharCode(byte)
    if (character !== '\r') {
      this.controllerOutputTail = (this.controllerOutputTail + character).slice(-512)
    }

    if (!this.controllerReady) {
      if (this.controllerLoginState === 'username' && /login:\s*$/i.test(this.controllerOutputTail)) {
        this.controllerLoginState = 'password'
        this.sendControllerInput('root\n')
      } else if (this.controllerLoginState === 'password' && /password:\s*$/i.test(this.controllerOutputTail)) {
        this.controllerLoginState = 'shell'
        this.sendControllerInput(`${ROOT_PASSWORD}\n`)
      } else if (this.controllerLoginState === 'shell' && /# $/.test(this.controllerOutputTail)) {
        this.controllerReady = true
        this.updateReadyStatus()
      }
    }

    if (this.setupMarker) {
      const markerIndex = this.controllerOutputTail.lastIndexOf(this.setupMarker)
      if (markerIndex !== -1) {
        const exitCode = this.controllerOutputTail.slice(markerIndex + this.setupMarker.length).match(/^(\d+)/)?.[1]
        if (exitCode !== undefined) {
          this.setupMarker = undefined
          if (exitCode === '0') {
            this.levelReady = true
            this.setTerminalInputEnabled(true)
            this.updateReadyStatus()
          } else {
            this.setStatus(`Could not prepare level (exit code ${exitCode}).`, 'error')
          }
        }
      }
    }

    if (this.activeCheckMarker) {
      const markerIndex = this.controllerOutputTail.lastIndexOf(this.activeCheckMarker)
      if (markerIndex !== -1) {
        const exitCode = this.controllerOutputTail.slice(markerIndex + this.activeCheckMarker.length).match(/^(\d+)/)?.[1]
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
    this.setTerminalInputEnabled(false)
    this.restartEnabled = false
    this.shellReady = false
    this.controllerReady = false
    this.levelReady = false
    this.resultMessage = ''
    this.resultState = ''
    this.setupMarker = undefined
    this.activeCheckMarker = undefined
    this.outputTail = ''
    this.controllerOutputTail = ''
    this.controllerLoginState = 'username'
    this.setStatus('Starting emulator…')

    if (this.emulator) {
      const previous = this.emulator
      this.emulator = undefined
      await previous.destroy()
    }
    this.terminalInstance = undefined

    try {
      const terminal = this.querySelector<HTMLDivElement>('#terminal')
      if (!terminal) throw new Error('Missing required element: #terminal')

      const app = this
      class PlayerTerminal extends ShellTerminal {
        constructor(options: ConstructorParameters<typeof ShellTerminal>[0] = {}) {
          super(options)
          app.terminalInstance = this
        }
      }

      const instance = new V86({
        wasm_path: wasmUrl,
        memory_size: 256 * 1024 * 1024,
        bios: { url: '/v86/seabios.bin' },
        vga_bios: { url: '/v86/vgabios.bin' },
        bzimage: { url: '/v86/shellgame-bzImage' },
        initrd: { url: '/v86/shellgame-rootfs.cpio.gz' },
        cmdline: 'console=ttyS0,115200',
        uart1: true,
        serial_console: { type: 'xtermjs', container: terminal, xterm_lib: PlayerTerminal },
        autostart: true,
      })
      this.emulator = instance

      instance.add_listener('emulator-ready', () => {
        if (this.emulator === instance) this.setStatus('Booting Linux…')
      })
      instance.add_listener('serial0-output-byte', (byte) => this.handleSerialByte(byte, instance))
      instance.add_listener('serial1-output-byte', (byte) => this.handleControllerByte(byte, instance))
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
    if (!this.emulator || !this.levelReady || this.activeCheckMarker) return

    const marker = `__CHECK_EXIT_${crypto.randomUUID().replaceAll('-', '')}__`
    this.activeCheckMarker = marker
    this.resultMessage = 'Running check.sh…'
    this.resultState = ''
    this.controllerOutputTail = ''
    this.sendControllerInput(`/bin/su - player -c './check.sh'; result=$?; printf '\\n${marker}%s\\n' "$result"\n`)
  }

  private restartMachine = (): void => {
    this.bootMachine().catch((error: unknown) => {
      this.setStatus(`Could not restart emulator: ${getErrorMessage(error)}`, 'error')
      this.restartEnabled = true
    })
  }
}

customElements.define('shell-game-app', ShellGameApp)
