import { html, type HTMLTemplateResult } from 'lit'

export interface LevelDefinition {
  title: string
  checkScript: string[]
  setupScript: string[]
  description: string | HTMLTemplateResult
}

export const level: LevelDefinition = {
  title: 'The Unguarded Check',
  checkScript: [
    '#!/bin/sh',
    'exit 1',
  ],
  setupScript: [
    'chmod 0770 /home/player/check.sh',
  ],
  description: html`Get <code>./check.sh</code> to finish with exit code 0. You have a Linux machine, a shell, and no rules about how to use them.`,
}
