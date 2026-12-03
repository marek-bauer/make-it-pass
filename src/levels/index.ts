import { level01 } from './01-the-unguarded-check'
import { level02 } from './02-the-locked-hundred'
import { level03 } from './03-the-tomorrow-problem'
import { level04 } from './04-the-last-flight'
import type { LevelDefinition } from './types'

export type { LevelDefinition } from './types'

export const levels = [level01, level02, level03, level04] as const satisfies readonly LevelDefinition[]
