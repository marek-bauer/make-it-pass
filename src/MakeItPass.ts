import { LitElement, html, nothing } from 'lit'
import { state } from 'lit/decorators.js'
import { levels } from './levels'
import './panels/GameComponent'
import './panels/LevelMenu'
import './helpers/CopyableCode'
import { shoelaceIcons } from './utils/icons'
import type { GameComponent, LevelEventDetail, MachineStatusDetail } from './panels/GameComponent'
import type { LevelSelectionDetail } from './panels/LevelMenu'
import { VmStatus } from './services/ShellGameService'

const PROGRESS_STORAGE_KEY = 'make-it-pass.progress.v1'

interface SavedProgress {
  readonly selectedIndex: number | null
  readonly completedLevels: readonly number[]
}

function getLevelIndexFromUrl(): number | undefined {
  const levelParam = new URLSearchParams(window.location.search).get('level')
  if (levelParam === null) return undefined

  const levelNumber = Number(levelParam)
  if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > levels.length) {
    return undefined
  }
  return levelNumber - 1
}

function loadProgress(): SavedProgress {
  const urlSelectedIndex = getLevelIndexFromUrl()
  try {
    const savedProgress = localStorage.getItem(PROGRESS_STORAGE_KEY)
    if (!savedProgress) return { selectedIndex: urlSelectedIndex ?? null, completedLevels: [] }

    const parsed: unknown = JSON.parse(savedProgress)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Saved progress must be an object.')
    }

    const record = parsed as Record<string, unknown>
    const storedSelectedIndex = record.selectedIndex === null || record.hasSelectedLevel === false
      ? null
      : typeof record.selectedIndex === 'number'
      && Number.isInteger(record.selectedIndex)
      && record.selectedIndex >= 0
      && record.selectedIndex < levels.length
      ? record.selectedIndex
      : null
    const completedLevels = Array.isArray(record.completedLevels)
      ? [...new Set(record.completedLevels.filter((index): index is number =>
        typeof index === 'number'
        && Number.isInteger(index)
        && index >= 0
        && index < levels.length))]
      : []

    return {
      selectedIndex: urlSelectedIndex ?? storedSelectedIndex,
      completedLevels,
    }
  } catch (error: unknown) {
    console.error('Could not load saved level progress:', error)
    return { selectedIndex: urlSelectedIndex ?? null, completedLevels: [] }
  }
}

export class MakeItPass extends LitElement {
  @state() private accessor selectedIndex: number | null = null
  @state() private accessor completedLevels: readonly number[] = []
  @state() private accessor levelsOpen = true
  @state() private accessor infoOpen = false
  @state() private accessor notesOpen = false
  @state() private accessor machineStatus: MachineStatusDetail = {
    state: { status: VmStatus.Stopped },
    resultMessage: '',
    resultState: '',
    canRestart: false,
    canVerify: false,
    canAdvance: false,
  }

  constructor() {
    super()
    const savedProgress = loadProgress()
    this.selectedIndex = savedProgress.selectedIndex
    this.completedLevels = savedProgress.completedLevels
    this.levelsOpen = true
    this.infoOpen = savedProgress.selectedIndex !== null
    this.notesOpen = false
    this.machineStatus = {
      state: { status: VmStatus.Stopped },
      resultMessage: '',
      resultState: '',
      canRestart: false,
      canVerify: false,
      canAdvance: false,
    }
    this.updateLevelUrl()
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  render() {
    const selectedIndex = this.selectedIndex
    const level = selectedIndex === null ? undefined : levels[selectedIndex]
    if (selectedIndex !== null && !level) return nothing

    return html`
      <div class="app-shell">
        <header class="topbar">
          <div class="topbar-brand">
            <button class="game-name home-link" type="button" aria-label="Make it pass — landing page" @click=${this.goHome}>
              Make it <strong>pass.</strong>
            </button>
            ${selectedIndex !== null && level ? html`
              <span class="topbar-divider" aria-hidden="true">/</span>
              <span class="current-level">${String(selectedIndex + 1).padStart(2, '0')} · ${level.title}</span>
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
              ?disabled=${selectedIndex === null}
              aria-pressed=${this.infoOpen}
              @click=${this.toggleInfo}
            ><sl-icon src=${shoelaceIcons.briefing} aria-hidden="true"></sl-icon> Brief</button>
            <button
              class=${this.notesOpen ? 'panel-toggle is-active' : 'panel-toggle'}
              type="button"
              ?disabled=${selectedIndex === null}
              aria-pressed=${this.notesOpen}
              @click=${this.toggleNotes}
            ><sl-icon src=${shoelaceIcons.notes} aria-hidden="true"></sl-icon> Notes</button>
            <span class="action-divider" aria-hidden="true"></span>
            <button
              class="topbar-action"
              type="button"
              ?disabled=${selectedIndex === null || !this.machineStatus.canRestart}
              @click=${this.restartMachine}
            >
              <sl-icon src=${shoelaceIcons.restart} aria-hidden="true"></sl-icon>
              Restart
            </button>
            <button
              class="topbar-action is-primary"
              type="button"
              ?disabled=${selectedIndex === null || !this.machineStatus.canVerify}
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
              .selectedIndex=${selectedIndex ?? undefined}
              .completedLevels=${this.completedLevels}
              @level-select=${this.handleLevelSelect}
              @level-panel-close=${this.closeLevels}
            ></level-menu>
          ` : nothing}

          ${selectedIndex !== null && level ? html`
            <game-component
              .level=${level}
              .levelIndex=${selectedIndex}
              .hasNextLevel=${selectedIndex < levels.length - 1}
              .completed=${this.completedLevels.includes(selectedIndex)}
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
                  the machine, figure out what <copyable-code value="check.sh"></copyable-code> measures, and make
                  the check pass—even if your solution isn't the expected one.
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
            <button class="status-bar-action" type="button" ?disabled=${selectedIndex === null || !this.machineStatus.canRestart} @click=${this.restartMachine}>Restart machine</button>
            <button class="status-bar-action is-verify" type="button" ?disabled=${selectedIndex === null || !this.machineStatus.canVerify} @click=${this.verifySolution}>Verify solution</button>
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
      }))
    } catch (error: unknown) {
      console.error('Could not save level progress:', error)
    }
    this.updateLevelUrl()
  }

  private updateLevelUrl(): void {
    const url = new URL(window.location.href)
    if (this.selectedIndex === null) {
      url.searchParams.delete('level')
    } else {
      url.searchParams.set('level', String(this.selectedIndex + 1))
    }

    try {
      window.history.replaceState(window.history.state, '', url)
    } catch (error: unknown) {
      console.error('Could not update the level in the URL:', error)
    }
  }

  private advanceLevel = (): void => {
    if (this.selectedIndex === null) return
    this.selectLevel(this.selectedIndex + 1)
  }

  private goHome = (): void => {
    this.selectedIndex = null
    this.levelsOpen = true
    this.infoOpen = false
    this.notesOpen = false
    this.machineStatus = {
      state: { status: VmStatus.Stopped },
      resultMessage: '',
      resultState: '',
      canRestart: false,
      canVerify: false,
      canAdvance: false,
    }
    this.saveProgress()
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
