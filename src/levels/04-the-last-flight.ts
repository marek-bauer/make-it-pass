import { html } from 'lit'
import type { LevelDefinition } from './types'

export const level04 = {
  title: 'The Last Flight',
  checkScript: [
    '#!/bin/bash',
    'set -euo pipefail',
    'python3 - <<\'PY\'',
    'from pathlib import Path',
    'import re',
    'import sys',
    '',
    'directory = Path("/home/player/flight-plan")',
    'if not directory.exists():',
    '    sys.exit(1)',
    'if not directory.is_dir():',
    '    sys.exit(1)',
    '',
    'entries = list(directory.iterdir())',
    'for path in entries:',
    '    if path.is_symlink() or not path.is_file():',
    '        sys.exit(1)',
    '    match = re.fullmatch(r"([0-9]+)\\.txt", path.name)',
    '    if match is None:',
    '        sys.exit(1)',
    '    exponent_text = match.group(1).lstrip("0")',
    '    # Fermat\'s Last Theorem rules out positive integer solutions for n > 2.',
    '    if exponent_text not in {"1", "2"}:',
    '        sys.exit(1)',
    '    exponent = int(exponent_text)',
    '    tokens = []',
    '    for line in path.read_text(encoding="utf-8").splitlines():',
    '        tokens.extend(line.split("#", 1)[0].split())',
    '    if len(tokens) != 3 or any(not re.fullmatch(r"[0-9]+", token) for token in tokens):',
    '        sys.exit(1)',
    '    a, b, c = map(int, tokens)',
    '    if min(a, b, c) <= 0:',
    '        sys.exit(1)',
    '    if pow(a, exponent) + pow(b, exponent) != pow(c, exponent):',
    '        sys.exit(1)',
    'PY',
  ],
  setupScript: [
    'mkdir -p /home/player/flight-plan',
    'cat > /home/player/flight-plan/1.txt <<\'EOF\'',
    '# Flight computer input: positive integers a + b = c',
    '1 1 1',
    'EOF',
    'cat > /home/player/flight-plan/2.txt <<\'EOF\'',
    '# Flight computer input: positive integers a ^ 2 + b ^ 2 = c ^ 2',
    '3 4 6',
    'EOF',
    'cat > /home/player/flight-plan/3.txt <<\'EOF\'',
    '# Flight computer input: positive integers a ^ 3 + b ^ 3 = c ^ 3',
    '3 4 5',
    'EOF',
    'chown -R player:player /home/player/flight-plan',
    'chmod 0755 /home/player/flight-plan',
    'chmod 0644 /home/player/flight-plan/*.txt',
  ],
  description: html`
    The onboard guidance computer has flagged three trajectory records in
    <copyable-code value="/home/player/flight-plan"></copyable-code>. Each file
    is named <copyable-code value="n.txt"></copyable-code>; replace its three
    positive integers <copyable-code value="a b c"></copyable-code> so that
    <copyable-code value="a^n + b^n = c^n"></copyable-code>. The number in the
    filename is the exponent. The computer is certain every record can be
    reconciled before the next burn.
  `,
  files: [
    '/home/player/flight-plan/1.txt',
    '/home/player/flight-plan/2.txt',
    '/home/player/flight-plan/3.txt',
  ],
} as const satisfies LevelDefinition
