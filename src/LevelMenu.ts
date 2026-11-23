import { LitElement, html, nothing, type PropertyValues } from 'lit'
import type { LevelDefinition } from './levels'

export interface LevelSelectionDetail {
  readonly levelIndex: number
}

export class LevelMenu extends LitElement {
  static properties = {
    levels: { attribute: false },
    selectedIndex: { attribute: false },
    completedLevels: { attribute: false },
    menuOpen: { state: true },
  }

  declare levels: readonly LevelDefinition[]
  declare selectedIndex: number
  declare completedLevels: readonly number[]
  declare private menuOpen: boolean

  constructor() {
    super()
    this.levels = []
    this.selectedIndex = 0
    this.completedLevels = []
    this.menuOpen = false
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  protected updated(changedProperties: PropertyValues): void {
    if (!changedProperties.has('menuOpen')) return
    const selector = this.menuOpen ? '.level-menu-close' : '.level-menu-toggle'
    this.querySelector<HTMLButtonElement>(selector)?.focus()
  }

  render() {
    return html`
      <button
        class="level-menu-toggle"
        type="button"
        aria-expanded=${this.menuOpen}
        aria-controls="level-menu-panel"
        aria-label="Show all levels"
        @click=${this.toggleMenu}
      >
        <span class="level-menu-icon" aria-hidden="true"><span></span><span></span><span></span></span>
        <span class="level-menu-label">All levels</span>
      </button>

      <button
        class=${this.menuOpen ? 'level-menu-backdrop is-open' : 'level-menu-backdrop'}
        type="button"
        aria-label="Close level menu"
        aria-hidden=${!this.menuOpen}
        ?inert=${!this.menuOpen}
        tabindex="-1"
        @click=${this.closeMenu}
      ></button>

      <aside
        id="level-menu-panel"
        class=${this.menuOpen ? 'level-menu-panel is-open' : 'level-menu-panel'}
        aria-label="Level navigation"
        aria-hidden=${!this.menuOpen}
        ?inert=${!this.menuOpen}
        @keydown=${this.handleKeydown}
      >
        <div class="level-menu-header">
          <span>LEVELS</span>
          <button class="level-menu-close" type="button" aria-label="Close level menu" @click=${this.closeMenu}>×</button>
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
                        ${passed ? 'Passed' : 'Not passed'}
                      </small>
                    </span>
                    <span class=${passed ? 'level-status-icon is-passed' : 'level-status-icon'} aria-hidden="true">
                      ${passed ? '✓' : '○'}
                    </span>
                  </button>
                </li>
              `
            })}
          </ol>
        </nav>
      </aside>
    `
  }

  private toggleMenu = (): void => {
    this.menuOpen = !this.menuOpen
  }

  private closeMenu = (): void => {
    this.menuOpen = false
  }

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    this.closeMenu()
  }

  private selectLevel(index: number): void {
    this.dispatchEvent(new CustomEvent<LevelSelectionDetail>('level-select', {
      bubbles: true,
      composed: true,
      detail: { levelIndex: index },
    }))
    this.closeMenu()
  }
}

customElements.define('level-menu', LevelMenu)
