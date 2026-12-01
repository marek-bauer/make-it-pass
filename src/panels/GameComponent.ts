import { LitElement, html, nothing, type PropertyValues } from 'lit'
import { property, state } from 'lit/decorators.js'
import { match } from 'ts-pattern'
import type { LevelDefinition } from '../levels'
import { ShellTerminal } from '../helpers/ShellTerminal'
import { ShellGameService, VmStatus } from '../services/ShellGameService'
import type { VmState } from '../services/ShellGameService'
import '../helpers/MachineStatusIndicator'
import './LevelBriefing'
import './LevelNotes'

const PLAYER_HOME = '/home/player'

export interface LevelEventDetail {
  levelIndex: number
}

export interface MachineStatusDetail {
  readonly state: VmState
  readonly resultMessage: string
  readonly resultState: string
  readonly canRestart: boolean
  readonly canVerify: boolean
  readonly canAdvance: boolean
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class GameComponent extends LitElement {
  @property({ attribute: false }) accessor level: LevelDefinition | undefined = undefined
  @property({ attribute: false }) accessor levelIndex = 0
  @property({ attribute: false }) accessor hasNextLevel = false
  @property({ attribute: false }) accessor completed = false
  @property({ attribute: false }) accessor infoPanelOpen = true
  @property({ attribute: false }) accessor notesOpen = false
  @state() private accessor levelPassed = false
  @state() private accessor resultMessage = ''
  @state() private accessor resultState = ''
  @state() private accessor serviceErrorMessage = ''
  @state() private accessor currentDirectory = '~/'
  private readonly gameService: ShellGameService
  private terminalInstance: ShellTerminal | undefined
  private operationGeneration: number = 0
  private lastReportedStatus: string = ''

  constructor() {
    super()
    this.levelIndex = 0
    this.hasNextLevel = false
    this.completed = false
    this.infoPanelOpen = true
    this.notesOpen = false
    this.levelPassed = false
    this.resultMessage = ''
    this.resultState = ''
    this.serviceErrorMessage = ''
    this.currentDirectory = '~/'
    this.gameService = new ShellGameService(this)
    this.gameService.setCurrentDirectoryHandler(this.handleCurrentDirectoryChange)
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
    this.operationGeneration += 1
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
    this.reportMachineStatus()
    if (changedProperties.has('level') && this.level && this.terminalInstance) {
      this.operationGeneration += 1
      queueMicrotask(this.resetGame)
    }
  }

  render() {
    const level = this.level
    if (!level) return nothing

    return html`
      <main class=${this.workspaceClass}>
        <section class="terminal-panel" aria-label="Emulated Linux machine">
          <div class="terminal-tabbar">
            <div class="terminal-tab">player@make-it-pass <span class="terminal-path">${this.currentDirectory}</span></div>
            <machine-status-indicator .state=${this.machineState}></machine-status-indicator>
          </div>
          <div id="terminal" class="terminal" role="application" aria-label="Linux serial terminal" @click=${this.focusTerminal}></div>
        </section>

        <level-briefing
          .description=${level.description}
          .purpose=${level.purpose}
          .files=${level.files}
          .levelIndex=${this.levelIndex}
          .open=${this.infoPanelOpen}
        ></level-briefing>
        <level-notes
          .levelIndex=${this.levelIndex}
          .open=${this.notesOpen}
        ></level-notes>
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

  private get machineState(): VmState {
    return this.serviceErrorMessage
      ? { status: VmStatus.Error, message: this.serviceErrorMessage }
      : this.gameService.state
  }

  private get workspaceClass(): string {
    return [
      'game-workspace',
      this.infoPanelOpen ? 'with-info' : '',
      this.notesOpen ? 'with-notes' : '',
    ].filter(Boolean).join(' ')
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

  private reportMachineStatus(): void {
    const detail: MachineStatusDetail = {
      state: this.machineState,
      resultMessage: this.resultMessage,
      resultState: this.resultState,
      canRestart: this.restartEnabled,
      canVerify: this.levelReady && !this.checkRunning,
      canAdvance: this.hasNextLevel && (this.completed || this.levelPassed),
    }
    const status = JSON.stringify(detail)
    if (status === this.lastReportedStatus) return

    this.lastReportedStatus = status
    this.dispatchEvent(new CustomEvent<MachineStatusDetail>('machine-status-change', {
      bubbles: true,
      composed: true,
      detail,
    }))
  }

  private focusTerminal = (): void => {
    if (!this.levelReady) return
    this.terminalInstance?.focus()
  }

  verifySolution = (): void => {
    this.runCheck()
  }

  restartMachine = (): void => {
    this.resetGame()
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

  private resetGame = (): void => {
    const service = this.gameService
    const level = this.level
    if (!level) return

    const generation = ++this.operationGeneration
    this.currentDirectory = '~/'
    this.serviceErrorMessage = ''
    this.resultMessage = ''
    this.resultState = ''
    this.levelPassed = this.completed
    service.reset(level.checkScript, level.setupScript).catch((error: unknown) => {
      if (generation !== this.operationGeneration) return
      this.serviceErrorMessage = getErrorMessage(error)
    })
  }

  private handleCurrentDirectoryChange = (path: string): void => {
    const displayPath = this.formatPath(path)
    if (displayPath !== this.currentDirectory) {
      this.currentDirectory = displayPath
    }
  }

  private formatPath(path: string): string {
    if (path === PLAYER_HOME) return '~/'
    if (path.startsWith(`${PLAYER_HOME}/`)) return `~${path.slice(PLAYER_HOME.length)}`
    return path
  }

}

customElements.define('game-component', GameComponent)
