import { LitElement, html, nothing, type PropertyValues } from 'lit'
import { live } from 'lit/directives/live.js'

const NOTES_STORAGE_KEY = 'make-it-pass.notes.v1'

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function loadNotes(): Readonly<Record<string, string>> {
  try {
    const savedNotes = localStorage.getItem(NOTES_STORAGE_KEY)
    if (!savedNotes) return {}

    const parsed: unknown = JSON.parse(savedNotes)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Saved notes must be an object.')
    }

    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
    )
  } catch (error: unknown) {
    console.error('Could not load saved level notes:', error)
    return {}
  }
}

export class LevelNotes extends LitElement {
  static properties = {
    levelIndex: { attribute: false },
    open: { attribute: false },
    notesByLevel: { state: true },
    notesCopyMessage: { state: true },
    notesCopyState: { state: true },
  }

  declare levelIndex: number
  declare open: boolean
  declare private notesByLevel: Readonly<Record<string, string>>
  declare private notesCopyMessage: string
  declare private notesCopyState: string

  constructor() {
    super()
    this.levelIndex = 0
    this.open = false
    this.notesByLevel = loadNotes()
    this.notesCopyMessage = ''
    this.notesCopyState = ''
  }

  protected createRenderRoot(): HTMLElement {
    return this
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    if (changedProperties.has('open') && this.open) {
      this.querySelector<HTMLTextAreaElement>('#level-notes')?.focus()
    }
  }

  render() {
    if (!this.open) return nothing

    const note = this.notesByLevel[String(this.levelIndex)] ?? ''
    return html`
      <footer class="bottom-dock">
        <section class="notes-panel">
          <div class="notes-heading">
            <label for="level-notes">Level notes</label>
            <div class="notes-heading-actions">
              <span class="notes-copy-message" data-state=${this.notesCopyState} role="status" aria-live="polite">${this.notesCopyMessage}</span>
              <button
                class="notes-copy"
                type="button"
                aria-label="Copy notes to clipboard"
                ?disabled=${note.length === 0}
                @click=${this.copyNotes}
              >Copy</button>
              <span>Saved on this device</span>
            </div>
          </div>
          <textarea
            id="level-notes"
            .value=${live(note)}
            placeholder="Jot down commands, ideas, or what you discovered..."
            aria-label="Notes for this level"
            @input=${this.handleNotesInput}
          ></textarea>
        </section>
      </footer>
    `
  }

  private handleNotesInput = (event: Event): void => {
    const note = (event.currentTarget as HTMLTextAreaElement).value
    const notesByLevel = { ...this.notesByLevel, [String(this.levelIndex)]: note }
    this.notesByLevel = notesByLevel
    this.notesCopyMessage = ''
    this.notesCopyState = ''

    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notesByLevel))
    } catch (error: unknown) {
      console.error('Could not save level notes:', error)
    }
  }

  private copyNotes = async (): Promise<void> => {
    const note = this.notesByLevel[String(this.levelIndex)] ?? ''
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is not available in this browser.')
      }

      await navigator.clipboard.writeText(note)
      this.notesCopyMessage = 'Copied'
      this.notesCopyState = 'success'
    } catch (error: unknown) {
      this.notesCopyMessage = `Copy failed: ${getErrorMessage(error)}`
      this.notesCopyState = 'error'
    }
  }
}

customElements.define('level-notes', LevelNotes)
