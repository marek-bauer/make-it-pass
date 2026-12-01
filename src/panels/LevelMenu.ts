import { LitElement, html, nothing } from 'lit'
import { property } from 'lit/decorators.js'
import type { LevelDefinition } from '../levels'
import { shoelaceIcons } from '../utils/icons'

export interface LevelSelectionDetail {
  readonly levelIndex: number
}

export class LevelMenu extends LitElement {
  @property({ attribute: false }) accessor levels: readonly LevelDefinition[] = []
  @property({ attribute: false }) accessor selectedIndex: number | undefined = undefined
  @property({ attribute: false }) accessor completedLevels: readonly number[] = []

  constructor() {
    super()
    this.levels = []
    this.selectedIndex = undefined
    this.completedLevels = []
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  render() {
    return html`
      <aside class="level-menu-panel" aria-label="Level navigation">
        <div class="level-menu-header">
          <div><span class="panel-kicker">CAMPAIGN</span><h2>All levels</h2></div>
          <button class="panel-close" type="button" aria-label="Close levels panel" @click=${this.closePanel}><sl-icon src=${shoelaceIcons.close} aria-hidden="true"></sl-icon></button>
        </div>
        <nav class="level-menu-scroll" aria-label="All levels">
          <ol class="level-list">
            ${this.levels.map((level, index) => {
              const passed = this.completedLevels.includes(index)
              return html`
                <li>
                  <button
                    class=${index === this.selectedIndex ? 'level-nav-button is-current' : 'level-nav-button'}
                    type="button"
                    aria-current=${index === this.selectedIndex ? 'page' : nothing}
                    @click=${() => this.selectLevel(index)}
                  >
                    <span class="level-number">${String(index + 1).padStart(2, '0')}</span>
                    <span class="level-nav-copy">
                      <strong>${level.title}</strong>
                      <small class=${passed ? 'level-status is-passed' : 'level-status'}>
                        ${passed ? 'Completed' : 'In progress'}
                      </small>
                    </span>
                    <span class=${passed ? 'level-status-icon is-passed' : 'level-status-icon'} aria-hidden="true">
                      <sl-icon src=${passed ? shoelaceIcons.verify : shoelaceIcons.inProgress}></sl-icon>
                    </span>
                  </button>
                </li>
              `
            })}
          </ol>
        </nav>
        <div class="level-menu-footer"><span class="local-indicator"></span> Progress saved in this browser</div>
      </aside>
    `
  }

  private closePanel = (): void => {
    this.dispatchEvent(new CustomEvent('level-panel-close', { bubbles: true, composed: true }))
  }

  private selectLevel(index: number): void {
    this.dispatchEvent(new CustomEvent<LevelSelectionDetail>('level-select', {
      bubbles: true,
      composed: true,
      detail: { levelIndex: index },
    }))
  }
}

customElements.define('level-menu', LevelMenu)
