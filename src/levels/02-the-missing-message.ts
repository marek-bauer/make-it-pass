import { html } from 'lit'
import type { LevelDefinition } from './types'

export const level02 = {
  title: 'The Missing Message',
  checkScript: [
    '#!/bin/sh',
    'test "$(cat /home/player/answer.txt 2>/dev/null)" = "ready for level two"',
  ],
  setupScript: [
    'printf "%s\\n" "replace this message" > /home/player/answer.txt && chown player /home/player/answer.txt',
  ],
  description: html`Set <code>/home/player/answer.txt</code> to exactly <code>ready for level two</code>.`,
  purpose: 'Practice inspecting and editing a file so it contains the exact value expected by a check.',
  files: ['/home/player/answer.txt'],
} as const satisfies LevelDefinition
