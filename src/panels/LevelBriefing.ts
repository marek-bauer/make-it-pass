import { LitElement, html, nothing } from 'lit'
import { property } from 'lit/decorators.js'
import type { LevelDefinition } from '../levels'
import { shoelaceIcons } from '../utils/icons'
import '../helpers/CopyableCode'

export class LevelBriefing extends LitElement {
  @property({ attribute: false }) accessor description: LevelDefinition['description'] = ''
  @property({ attribute: false }) accessor purpose: LevelDefinition['purpose'] = ''
  @property({ attribute: false }) accessor files: LevelDefinition['files'] = []
  @property({ attribute: false }) accessor levelIndex = 0
  @property({ attribute: false }) accessor open = false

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

    const isMacOS = navigator.platform.toLowerCase().includes('mac')
    const modifierKey = isMacOS ? '⌘' : 'Ctrl'
    const shiftKey = isMacOS ? nothing : html` + <kbd>Shift</kbd>`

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
            ${this.files.map((file) => html`<li><copyable-code .value=${file}></copyable-code></li>`)}
          </ul>
        </section>
        <section class="brief-section help-section">
          <h3>Terminal quick help</h3>
          <p>
            Click the terminal to type. Use <kbd>${modifierKey}</kbd>${shiftKey} + <kbd>V</kbd> to paste, or right-click.
            Select text and use <kbd>${modifierKey}</kbd>${shiftKey} + <kbd>C</kbd> to copy.
            To interrupt a running command press <kbd>Ctrl</kbd> + <kbd>C</kbd>.
          </p>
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
