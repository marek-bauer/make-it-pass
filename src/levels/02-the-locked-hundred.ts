import { html } from 'lit'
import type { LevelDefinition } from './types'

export const level02 = {
  title: 'The Locked Hundred',
  checkScript: [
    '#!/bin/sh',
    'set -eu',
    'answer=/home/player/answer.txt',
    '[ -f "$answer" ] && [ ! -L "$answer" ] || exit 1',
    'candidate=$(cat "$answer") || exit 1',
    'case "$candidate" in',
    '  /opt/make-it-pass/files/*) ;;',
    '  *) exit 1 ;;',
    'esac',
    'filename=${candidate#/opt/make-it-pass/files/}',
    'case "$filename" in ""|*/*|.|..) exit 1 ;; esac',
    '[ -f "$candidate" ] && [ ! -L "$candidate" ] || exit 1',
    "grep -Fq -- 'pass' \"$candidate\"",
  ],
  checkAsRoot: true,
  setupScript: [
    'mkdir -p /opt/make-it-pass/files',
    'chown root:root /opt/make-it-pass /opt/make-it-pass/files',
    'chmod 0755 /opt/make-it-pass',
    'chmod 1777 /opt/make-it-pass/files',
    'umask 077',
    `awk '
BEGIN {
  srand()
  pass_index = int(rand() * 100) + 1
  for (file_number = 1; file_number <= 100; file_number++) {
    size = int(rand() * 201) + 100
    contents = ""
    for (character = 0; character < size; character++) {
      contents = contents int(rand() * 10)
    }
    if (file_number == pass_index) {
      contents = contents "pass"
    }
    path = sprintf("/opt/make-it-pass/files/file-%03d.txt", file_number)
    print contents > path
    close(path)
  }
}'`,
    'chmod 000 /opt/make-it-pass/files/file-*.txt',
    'printf "\\n" > /home/player/answer.txt',
    'chown player /home/player/answer.txt',
    'chmod 0644 /home/player/answer.txt',
  ],
  description: html`
    There are only 100 files in <copyable-code value="/opt/make-it-pass/files"></copyable-code>, and one ends with <copyable-code value="pass"></copyable-code>. 
    Find it and put its absolute path in <copyable-code value="/home/player/answer.txt"></copyable-code>. The directory is open, so this should be a quick search.`,
  purpose: 'Practice distinguishing directory permissions from file permissions, then submit a candidate to an elevated verifier.',
  files: ['/home/player/answer.txt', '/opt/make-it-pass/files/*'],
} as const satisfies LevelDefinition
