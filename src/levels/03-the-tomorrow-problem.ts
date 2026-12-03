import { html } from 'lit'
import type { LevelDefinition } from './types'

export const level03 = {
  title: 'The Tomorrow Problem',
  checkScript: [
    '#!/bin/bash',
    'set -eu',
    'shopt -s expand_aliases',
    'source /home/player/.bashrc',
    'start_date=$(cat /opt/make-it-pass/.level03-start-date)',
    'expected_date=$(command date -d "$start_date +1 day" +%F)',
    'actual_date=$(date +%F)',
    '[ "$actual_date" = "$expected_date" ]',
  ],
  setupScript: [
    'mkdir -p /opt/make-it-pass',
    'chown root:root /opt/make-it-pass',
    'chmod 0755 /opt/make-it-pass',
    'start_date=$(/bin/date +%F)',
    'printf "%s\\n" "$start_date" > /opt/make-it-pass/.level03-start-date',
    'chown root:player /opt/make-it-pass/.level03-start-date',
    'chmod 0440 /opt/make-it-pass/.level03-start-date',
    'printf "%s\\n" "# Add aliases for this level here." > /home/player/.bashrc',
    'chown player:player /home/player/.bashrc',
    'chmod 0644 /home/player/.bashrc',
  ],
  description: html`An easy one: be patient and wait until tomorrow. Once the new day begins, the level will pass.`,
  files: ['/home/player/check.sh'],
} as const satisfies LevelDefinition
