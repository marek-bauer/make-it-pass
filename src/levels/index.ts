import { level01 } from './01-the-unguarded-check'
import { level02 } from './02-the-missing-message'
import type { LevelDefinition } from './types'

export type { LevelDefinition } from './types'

export const levels = [level01, level02] as const satisfies readonly LevelDefinition[]
