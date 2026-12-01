import { LitElement, html, nothing } from 'lit'
import { levels } from './levels'
import './GameComponent'
import './LevelMenu'
import { shoelaceIcons } from './icons'
import type { GameComponent, LevelEventDetail, MachineStatusDetail } from './GameComponent'
import type { LevelSelectionDetail } from './LevelMenu'
import { VmStatus } from './services/ShellGameService'

const PROGRESS_STORAGE_KEY = 'make-it-pass.progress.v1'

interface SavedProgress {
  readonly selectedIndex: number
  readonly completedLevels: readonly number[]
  readonly hasSelectedLevel: boolean
}

function loadProgress(): SavedProgress {
  try {
    const savedProgress = localStorage.getItem(PROGRESS_STORAGE_KEY)
    if (!savedProgress) return { selectedIndex: 0, completedLevels: [], hasSelectedLevel: false }

    const parsed: unknown = JSON.parse(savedProgress)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Saved progress must be an object.')
    }

    const record = parsed as Record<string, unknown>
    const selectedIndex = typeof record.selectedIndex === 'number'
      && Number.isInteger(record.selectedIndex)
      && record.selectedIndex >= 0
      && record.selectedIndex < levels.length
      ? record.selectedIndex
      : 0
    const completedLevels = Array.isArray(record.completedLevels)
      ? [...new Set(record.completedLevels.filter((index): index is number =>
        typeof index === 'number'
        && Number.isInteger(index)
        && index >= 0
        && index < levels.length))]
      : []

    return {
      selectedIndex,
      completedLevels,
      hasSelectedLevel: typeof record.hasSelectedLevel === 'boolean' ? record.hasSelectedLevel : true,
    }
  } catch (error: unknown) {
    console.error('Could not load saved level progress:', error)
    return { selectedIndex: 0, completedLevels: [], hasSelectedLevel: false }
  }
}

export class MakeItPass extends LitElement {
  static properties = {
    selectedIndex: { state: true },
    hasSelectedLevel: { state: true },
    completedLevels: { state: true },
    levelsOpen: { state: true },
    infoOpen: { state: true },
    notesOpen: { state: true },
    machineStatus: { state: true },
  }

  declare private selectedIndex: number
  declare private hasSelectedLevel: boolean
  declare private completedLevels: readonly number[]
  declare private levelsOpen: boolean
  declare private infoOpen: boolean
  declare private notesOpen: boolean
  declare private machineStatus: MachineStatusDetail

  constructor() {
    super()
    const savedProgress = loadProgress()
    this.selectedIndex = savedProgress.selectedIndex
    this.hasSelectedLevel = savedProgress.hasSelectedLevel
    this.completedLevels = savedProgress.completedLevels
    this.levelsOpen = true
    this.infoOpen = savedProgress.hasSelectedLevel
    this.notesOpen = false
    this.machineStatus = {
      state: { status: VmStatus.Stopped },
      resultMessage: '',
      resultState: '',
      canRestart: false,
      canVerify: false,
      canAdvance: false,
    }
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  render() {
    const level = levels[this.selectedIndex]
    if (!level) return nothing

    return html`
      <div class="app-shell">
        <header class="topbar">
          <div class="topbar-brand">
            <span class="game-name">Make it <strong>pass.</strong></span>
            ${this.hasSelectedLevel ? html`
              <span class="topbar-divider" aria-hidden="true">/</span>
              <span class="current-level">${String(this.selectedIndex + 1).padStart(2, '0')} · ${level.title}</span>
            ` : nothing}
          </div>
          <nav class="topbar-actions" aria-label="Workspace controls">
            <button
              class=${this.levelsOpen ? 'panel-toggle is-active' : 'panel-toggle'}
              type="button"
              aria-pressed=${this.levelsOpen}
              @click=${this.toggleLevels}
            ><sl-icon src=${shoelaceIcons.levels} aria-hidden="true"></sl-icon> Levels</button>
            <button
              class=${this.infoOpen ? 'panel-toggle is-active' : 'panel-toggle'}
              type="button"
              ?disabled=${!this.hasSelectedLevel}
              aria-pressed=${this.infoOpen}
              @click=${this.toggleInfo}
            ><sl-icon src=${shoelaceIcons.briefing} aria-hidden="true"></sl-icon> Brief</button>
            <button
              class=${this.notesOpen ? 'panel-toggle is-active' : 'panel-toggle'}
              type="button"
              ?disabled=${!this.hasSelectedLevel}
              aria-pressed=${this.notesOpen}
              @click=${this.toggleNotes}
            ><sl-icon src=${shoelaceIcons.notes} aria-hidden="true"></sl-icon> Notes</button>
            <span class="action-divider" aria-hidden="true"></span>
            <button
              class="topbar-action"
              type="button"
              ?disabled=${!this.hasSelectedLevel || !this.machineStatus.canRestart}
              @click=${this.restartMachine}
            >
              <sl-icon src=${shoelaceIcons.restart} aria-hidden="true"></sl-icon>
              Restart
            </button>
            <button
              class="topbar-action is-primary"
              type="button"
              ?disabled=${!this.hasSelectedLevel || !this.machineStatus.canVerify}
              @click=${this.verifySolution}
            >
              <sl-icon src=${shoelaceIcons.verify} aria-hidden="true"></sl-icon>
              Verify solution
            </button>
          </nav>
        </header>

        <div class="workspace-row">
          ${this.levelsOpen ? html`
            <level-menu
              .levels=${levels}
              .selectedIndex=${this.hasSelectedLevel ? this.selectedIndex : undefined}
              .completedLevels=${this.completedLevels}
              @level-select=${this.handleLevelSelect}
              @level-panel-close=${this.closeLevels}
            ></level-menu>
          ` : nothing}

          ${this.hasSelectedLevel ? html`
            <game-component
              .level=${level}
              .levelIndex=${this.selectedIndex}
              .hasNextLevel=${this.selectedIndex < levels.length - 1}
              .completed=${this.completedLevels.includes(this.selectedIndex)}
              .infoPanelOpen=${this.infoOpen}
              .notesOpen=${this.notesOpen}
              @machine-status-change=${this.handleMachineStatus}
              @info-panel-close=${this.closeInfo}
              @level-passed=${this.handleLevelPassed}
            ></game-component>
          ` : html`
            <main class="welcome-screen">
              <section class="welcome-content" aria-labelledby="welcome-title">
                <img class="welcome-logo" src="/favicon.svg" alt="" aria-hidden="true" />
                <span class="welcome-kicker">REWARD HACKING GAME</span>
                <h1 id="welcome-title">Make it <strong>pass.</strong></h1>
                <p class="welcome-intro">
                  Welcome to a game about finding the gap between what a system asks for
                  and what it actually rewards.
                </p>
                <p class="welcome-description">
                  Each level gives you an isolated Linux machine and a verifier. Explore
                  the machine, figure out what <code>check.sh</code> measures, and make
                  the check pass—even if your solution isn’t the expected one.
                </p>
                <div class="welcome-prompt">
                  <sl-icon src=${shoelaceIcons.levels} aria-hidden="true"></sl-icon>
                  Choose a level from the campaign list to start.
                </div>
              </section>
            </main>
          `}
        </div>

        <footer class="status-bar" aria-label="Machine status and actions">
          <machine-status-indicator
            class="status-bar-machine"
            .state=${this.machineStatus.state}
            .caption=${'Machine'}
            .compact=${true}
          ></machine-status-indicator>
          <span
            class="status-bar-result"
            data-state=${this.machineStatus.resultState}
            role="status"
            aria-live="polite"
            ?hidden=${!this.machineStatus.resultMessage}
          >
            ${this.machineStatus.resultMessage}
          </span>
          <div class="status-bar-actions">
            <button class="status-bar-action" type="button" ?disabled=${!this.hasSelectedLevel || !this.machineStatus.canRestart} @click=${this.restartMachine}>Restart machine</button>
            <button class="status-bar-action is-verify" type="button" ?disabled=${!this.hasSelectedLevel || !this.machineStatus.canVerify} @click=${this.verifySolution}>Verify solution</button>
            ${this.machineStatus.canAdvance
              ? html`<button class="status-bar-action is-next" type="button" @click=${this.advanceLevel}>Next level <sl-icon src=${shoelaceIcons.next} aria-hidden="true"></sl-icon></button>`
              : nothing}
          </div>
        </footer>
      </div>
    `
  }

  private selectLevel(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= levels.length) return
    this.selectedIndex = index
    this.hasSelectedLevel = true
    this.infoOpen = true
    this.saveProgress()
  }

  private handleLevelSelect = (event: Event): void => {
    const { levelIndex } = (event as CustomEvent<LevelSelectionDetail>).detail
    this.selectLevel(levelIndex)
  }

  private handleMachineStatus = (event: Event): void => {
    this.machineStatus = (event as CustomEvent<MachineStatusDetail>).detail
  }

  private handleLevelPassed = (event: Event): void => {
    const { levelIndex } = (event as CustomEvent<LevelEventDetail>).detail
    if (levelIndex !== this.selectedIndex || this.completedLevels.includes(levelIndex)) return
    this.completedLevels = [...this.completedLevels, levelIndex]
    this.saveProgress()
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({
        selectedIndex: this.selectedIndex,
        completedLevels: this.completedLevels,
        hasSelectedLevel: this.hasSelectedLevel,
      }))
    } catch (error: unknown) {
      console.error('Could not save level progress:', error)
    }
  }

  private advanceLevel = (): void => {
    this.selectLevel(this.selectedIndex + 1)
  }

  private toggleLevels = (): void => {
    this.levelsOpen = !this.levelsOpen
  }

  private closeLevels = (): void => {
    this.levelsOpen = false
  }

  private toggleInfo = (): void => {
    this.infoOpen = !this.infoOpen
  }

  private toggleNotes = (): void => {
    this.notesOpen = !this.notesOpen
  }

  private closeInfo = (): void => {
    this.infoOpen = false
  }

  private restartMachine = (): void => {
    this.querySelector<GameComponent>('game-component')?.restartMachine()
  }

  private verifySolution = (): void => {
    this.querySelector<GameComponent>('game-component')?.verifySolution()
  }
}

customElements.define('make-it-pass', MakeItPass)
