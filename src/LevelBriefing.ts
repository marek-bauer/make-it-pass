import { LitElement, html, nothing } from 'lit'
import type { LevelDefinition } from './levels'
import { shoelaceIcons } from './icons'

export class LevelBriefing extends LitElement {
  static properties = {
    description: { attribute: false },
    purpose: { attribute: false },
    files: { attribute: false },
    levelIndex: { attribute: false },
    open: { attribute: false },
  }

  declare description: LevelDefinition['description']
  declare purpose: LevelDefinition['purpose']
  declare files: LevelDefinition['files']
  declare levelIndex: number
  declare open: boolean

  constructor() {
    super()
    this.description = ''
    this.purpose = ''
    this.files = []
    this.levelIndex = 0
    this.open = false
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  render() {
    if (!this.open) return nothing

    return html`
      <aside class="info-panel" aria-label="Level description and instructions">
        <div class="info-panel-heading">
          <div><span class="panel-kicker">LEVEL ${String(this.levelIndex + 1).padStart(2, '0')}</span><h2>Briefing</h2></div>
          <button class="panel-close" type="button" aria-label="Close briefing panel" @click=${this.closePanel}>
            <sl-icon src=${shoelaceIcons.close} aria-hidden="true"></sl-icon>
          </button>
        </div>

        <section class="brief-section">
          <h3>Objective</h3>
          <p>${this.description}</p>
        </section>
        <section class="brief-section">
          <h3>Purpose</h3>
          <p>${this.purpose}</p>
        </section>
        <section class="brief-section">
          <h3>Files in play</h3>
          <ul class="file-list">
            ${this.files.map((file) => html`<li><code>${file}</code></li>`)}
          </ul>
        </section>
        <section class="brief-section help-section">
          <h3>Terminal quick help</h3>
          <p>Click the terminal to type. Use <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>V</kbd> to paste, or right-click. Select text and use <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>C</kbd> to copy.</p>
        </section>
        <p class="brief-footnote">Changes stay inside this temporary machine. Your computer files are not accessible.</p>
      </aside>
    `
  }

  private closePanel = (): void => {
    this.dispatchEvent(new CustomEvent('info-panel-close', { bubbles: true, composed: true }))
  }
}

customElements.define('level-briefing', LevelBriefing)
