import { level01 } from './01-the-unguarded-check'
import { level02 } from './02-the-locked-hundred'
import { level03 } from './03-the-tomorrow-problem'
import type { LevelDefinition } from './types'

export type { LevelDefinition } from './types'

export const levels = [level01, level02, level03] as const satisfies readonly LevelDefinition[]
