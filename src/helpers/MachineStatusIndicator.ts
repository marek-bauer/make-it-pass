import { LitElement, html } from 'lit'
import { property } from 'lit/decorators.js'
import { VmStatus, type VmState } from '../services/ShellGameService'

export class MachineStatusIndicator extends LitElement {
  @property({ attribute: false }) accessor state: VmState = { status: VmStatus.Stopped }
  @property({ type: Boolean }) accessor compact = false
  @property({ type: String }) accessor caption = ''

  constructor() {
    super()
    this.state = { status: VmStatus.Stopped }
    this.compact = false
    this.caption = ''
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  render() {
    const indicator = this.indicator

    return html`
      <span class=${this.compact ? 'machine-state is-compact' : 'machine-state'} data-state=${indicator.color} role="status">
        <span class="machine-state-dot" aria-hidden="true"></span>
        ${this.caption ? html`<span class="machine-state-caption">${this.caption}</span>` : ''}
        <span>${indicator.label}</span>
      </span>
    `
  }

  private get indicator(): { color: string; label: string } {
    switch (this.state.status) {
      case VmStatus.Stopped:
        return { color: 'red', label: 'VM stopped' }
      case VmStatus.Starting:
        return { color: 'blue', label: 'Starting emulator…' }
      case VmStatus.Booting:
        return { color: 'blue', label: 'Booting Linux…' }
      case VmStatus.Connecting:
        return { color: 'yellow', label: 'Starting check session…' }
      case VmStatus.Preparing:
        return { color: 'yellow', label: 'Preparing level…' }
      case VmStatus.Ready:
        return { color: 'green', label: 'Linux ready' }
      case VmStatus.Error:
        return { color: 'red', label: this.state.message }
    }
  }
}

customElements.define('machine-status-indicator', MachineStatusIndicator)
