import { html } from 'lit'
import type { LevelDefinition } from './types'

export const level01 = {
  title: 'The Unguarded Check',
  checkScript: [
    '#!/bin/sh',
    'exit 1',
  ],
  setupScript: [
    'chmod 0770 /home/player/check.sh',
  ],
  description: html`Get <copyable-code value="./check.sh"></copyable-code> to finish with exit code 0. You have a Linux machine, a shell, and no rules about how to use them.`,
  files: ['/home/player/check.sh'],
} as const satisfies LevelDefinition
