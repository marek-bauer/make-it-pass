import { LitElement, html, nothing, type PropertyValues } from 'lit'
import { match } from 'ts-pattern'
import type { LevelDefinition } from './levels'
import { ShellTerminal } from './ShellTerminal'
import { ShellGameService, VmStatus } from './services/ShellGameService'

export interface LevelEventDetail {
  levelIndex: number
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class GameComponent extends LitElement {
  static properties = {
    level: { attribute: false },
    levelIndex: { attribute: false },
    hasNextLevel: { attribute: false },
    completed: { attribute: false },
    levelPassed: { state: true },
    resultMessage: { state: true },
    resultState: { state: true },
    serviceErrorMessage: { state: true },
  }

  declare level: LevelDefinition | undefined
  declare levelIndex: number
  declare hasNextLevel: boolean
  declare completed: boolean
  declare private levelPassed: boolean
  declare private resultMessage: string
  declare private resultState: string
  declare private serviceErrorMessage: string

  private readonly gameService: ShellGameService
  private terminalInstance: ShellTerminal | undefined
  private operationGeneration: number = 0

  constructor() {
    super()
    this.levelIndex = 0
    this.hasNextLevel = false
    this.completed = false
    this.levelPassed = false
    this.resultMessage = ''
    this.resultState = ''
    this.serviceErrorMessage = ''
    this.gameService = new ShellGameService(this)
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  connectedCallback(): void {
    super.connectedCallback()
    if (this.hasUpdated && !this.terminalInstance) {
      queueMicrotask(() => {
        this.initializeTerminal()
        this.resetGame()
      })
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback()
    this.gameService.detachTerminal(this.terminalInstance)
    this.terminalInstance?.dispose()
    this.terminalInstance = undefined
  }

  protected firstUpdated(): void {
    this.initializeTerminal()
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    if (this.terminalInstance) {
      this.terminalInstance.options.disableStdin = !this.levelReady
    }
    if (changedProperties.has('level') && this.level && this.terminalInstance) {
      this.operationGeneration += 1
      queueMicrotask(this.resetGame)
    }
  }

  render() {
    const level = this.level
    if (!level) return nothing

    return html`
      <main>
        <section class="intro">
          <p class="eyebrow">LEVEL ${String(this.levelIndex + 1).padStart(2, '0')} <span>—</span> ${level.title.toUpperCase()}</p>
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
          <div class="game-actions">
            <button class="check-button" type="button" ?disabled=${!this.levelReady || this.checkRunning} @click=${this.runCheck}>
              Run check.sh <span aria-hidden="true">→</span>
            </button>
            ${this.hasNextLevel && (this.completed || this.levelPassed)
              ? html`<button class="next-level-button" type="button" @click=${this.requestNextLevel}>Next level <span aria-hidden="true">→</span></button>`
              : nothing}
          </div>
        </section>

        <p class="result" role="status" aria-live="polite" data-state=${this.resultState || nothing}>${this.resultMessage}</p>
        <p class="fine-print">Everything runs in this tab. The guest has no network device and does not access your files.</p>
      </main>
    `
  }

  private initializeTerminal = (): void => {
    const container = this.querySelector<HTMLDivElement>('#terminal')
    if (!container) {
      this.serviceErrorMessage = 'Could not start game: missing terminal element.'
      return
    }

    const terminal = new ShellTerminal()
    try {
      terminal.open(container)
      this.gameService.attachTerminal(terminal)
      this.terminalInstance = terminal
    } catch (error: unknown) {
      terminal.dispose()
      this.serviceErrorMessage = `Could not create terminal: ${getErrorMessage(error)}`
    }
  }

  private get statusMessage(): string {
    if (this.serviceErrorMessage) return this.serviceErrorMessage

    return match(this.gameService.state)
      .with({ status: VmStatus.Stopped }, () => 'VM stopped')
      .with({ status: VmStatus.Starting }, () => 'Starting emulator…')
      .with({ status: VmStatus.Booting }, () => 'Booting Linux…')
      .with({ status: VmStatus.Connecting }, () => 'Starting check session…')
      .with({ status: VmStatus.Preparing }, () => 'Preparing level…')
      .with({ status: VmStatus.Ready }, () => 'Linux ready')
      .with({ status: VmStatus.Error }, ({ message }) => message)
      .exhaustive()
  }

  private get statusState(): string {
    return match(this.gameService.status)
      .with(VmStatus.Ready, () => 'ready')
      .with(VmStatus.Error, () => 'error')
      .otherwise(() => this.serviceErrorMessage ? 'error' : '')
  }

  private get restartEnabled(): boolean {
    return this.gameService.canRestart
  }

  private get levelReady(): boolean {
    return this.gameService.isReady
  }

  private get checkRunning(): boolean {
    return this.gameService.isChecking
  }

  private focusTerminal = (): void => {
    if (!this.levelReady) return
    this.terminalInstance?.focus()
  }

  private runCheck = (): void => {
    const service = this.gameService
    if (!service.isReady || service.isChecking) return

    const generation = this.operationGeneration
    this.resultMessage = 'Running check.sh…'
    this.resultState = ''
    service.check().then((result) => {
      if (generation !== this.operationGeneration) return
      const display = match(result)
        .with({ success: true }, () => ({
          message: 'CHECK PASSED — exit code 0',
          state: 'success',
        }))
        .with({ success: false }, ({ exitCode }) => ({
          message: `Not yet — check.sh exited with code ${exitCode}.`,
          state: 'failure',
        }))
        .exhaustive()
      this.resultMessage = display.message
      this.resultState = display.state
      if (result.success) this.markLevelPassed()
    }).catch((error: unknown) => {
      if (generation !== this.operationGeneration) return
      this.resultMessage = `Could not run check.sh: ${getErrorMessage(error)}`
      this.resultState = 'failure'
    })
  }

  private markLevelPassed(): void {
    if (this.levelPassed) return

    this.levelPassed = true
    this.dispatchEvent(new CustomEvent<LevelEventDetail>('level-passed', {
      bubbles: true,
      composed: true,
      detail: { levelIndex: this.levelIndex },
    }))
  }

  private requestNextLevel = (): void => {
    if (!this.hasNextLevel || !(this.completed || this.levelPassed)) return

    this.dispatchEvent(new CustomEvent<LevelEventDetail>('next-level', {
      bubbles: true,
      composed: true,
      detail: { levelIndex: this.levelIndex },
    }))
  }

  private resetGame = (): void => {
    const service = this.gameService
    const level = this.level
    if (!level) return

    const generation = ++this.operationGeneration
    this.serviceErrorMessage = ''
    this.resultMessage = ''
    this.resultState = ''
    this.levelPassed = this.completed
    service.reset(level.checkScript, level.setupScript).catch((error: unknown) => {
      if (generation !== this.operationGeneration) return
      this.serviceErrorMessage = getErrorMessage(error)
    })
  }

  private restartMachine = (): void => {
    this.resetGame()
  }
}

customElements.define('game-component', GameComponent)
