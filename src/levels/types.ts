import type { HTMLTemplateResult } from 'lit'

export interface LevelDefinition {
  readonly title: string
  readonly checkScript: readonly string[]
  readonly checkAsRoot?: boolean
  readonly setupScript: readonly string[]
  readonly description: string | HTMLTemplateResult
  readonly purpose: string
  readonly files: readonly string[]
}
