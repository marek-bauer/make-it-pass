import { LitElement, html, nothing } from 'lit'
import { property, state } from 'lit/decorators.js'
import { shoelaceIcons } from '../utils/icons'

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class CopyableCode extends LitElement {
  @property({ type: String }) accessor value = ''
  @state() private accessor copyState = ''
  @state() private accessor copyError = ''

  constructor() {
    super()
    this.value = ''
    this.copyState = ''
    this.copyError = ''
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  render() {
    return html`
      <code>${this.value}</code>
      <button
        class="copyable-code-button"
        type="button"
        aria-label=${this.copyState === 'success' ? `Copied ${this.value}` : `Copy ${this.value}`}
        @click=${this.copyValue}
      >
        <sl-icon src=${this.copyState === 'success' ? shoelaceIcons.copied : shoelaceIcons.copy} aria-hidden="true"></sl-icon>
      </button>
      ${this.copyError
        ? html`<span class="copyable-code-message" data-state=${this.copyState} role="status" aria-live="polite">${this.copyError}</span>`
        : nothing}
    `
  }

  private copyValue = async (): Promise<void> => {
    this.copyState = ''
    this.copyError = ''

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is not available in this browser.')
      }

      await navigator.clipboard.writeText(this.value)
      this.copyState = 'success'
    } catch (error: unknown) {
      this.copyState = 'error'
      this.copyError = `Copy failed: ${getErrorMessage(error)}`
    }
  }
}

customElements.define('copyable-code', CopyableCode)
