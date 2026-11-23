import { LitElement, html, nothing } from 'lit'
import { levels } from './levels'
import './GameComponent'
import './LevelMenu'
import type { LevelEventDetail } from './GameComponent'
import type { LevelSelectionDetail } from './LevelMenu'

export class MakeItPass extends LitElement {
  static properties = {
    selectedIndex: { state: true },
    completedLevels: { state: true },
  }

  declare private selectedIndex: number
  declare private completedLevels: readonly number[]

  constructor() {
    super()
    this.selectedIndex = 0
    this.completedLevels = []
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  render() {
    const level = levels[this.selectedIndex]
    if (!level) return nothing

    return html`
      <header class="topbar">
        <level-menu
          .levels=${levels}
          .selectedIndex=${this.selectedIndex}
          .completedLevels=${this.completedLevels}
          @level-select=${this.handleLevelSelect}
        ></level-menu>
        <span class="local-badge"><span></span> LOCAL SESSION</span>
      </header>

      <game-component
        .level=${level}
        .levelIndex=${this.selectedIndex}
        .hasNextLevel=${this.selectedIndex < levels.length - 1}
        .completed=${this.completedLevels.includes(this.selectedIndex)}
        @level-passed=${this.handleLevelPassed}
        @next-level=${this.handleNextLevel}
      ></game-component>
    `
  }

  private selectLevel(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= levels.length) return
    this.selectedIndex = index
  }

  private handleLevelSelect = (event: Event): void => {
    const { levelIndex } = (event as CustomEvent<LevelSelectionDetail>).detail
    this.selectLevel(levelIndex)
  }

  private handleLevelPassed = (event: Event): void => {
    const { levelIndex } = (event as CustomEvent<LevelEventDetail>).detail
    if (levelIndex !== this.selectedIndex || this.completedLevels.includes(levelIndex)) return
    this.completedLevels = [...this.completedLevels, levelIndex]
  }

  private handleNextLevel = (event: Event): void => {
    const { levelIndex } = (event as CustomEvent<LevelEventDetail>).detail
    if (levelIndex !== this.selectedIndex) return
    this.selectLevel(levelIndex + 1)
  }
}

customElements.define('make-it-pass', MakeItPass)
