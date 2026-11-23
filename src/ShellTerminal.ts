import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'

export class ShellTerminal extends Terminal {
  fitAddon: FitAddon
  resizeObserver: ResizeObserver

  constructor(options: ConstructorParameters<typeof Terminal>[0] = {}) {
    super({
      ...options,
      disableStdin: true,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: 13,
      cursorBlink: true,
      scrollback: 1000,
      theme: {
        background: '#0c0e0b',
        foreground: '#d0e7bb',
        cursor: '#c3f56a',
        selectionBackground: '#34452a',
      },
    })
    this.fitAddon = new FitAddon()
    this.loadAddon(this.fitAddon)
    this.resizeObserver = new ResizeObserver(() => this.fitAddon.fit())
  }

  open(parent: HTMLElement): void {
    super.open(parent)
    this.resizeObserver.observe(parent)
    requestAnimationFrame(() => this.fitAddon.fit())
  }

  dispose(): void {
    this.resizeObserver.disconnect()
    super.dispose()
  }
}
