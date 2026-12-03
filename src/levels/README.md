# Level authoring guide

Levels are short, self-contained Linux shell exercises that run in a disposable
emulated machine. The player explores the machine and makes `check.sh` exit
successfully. The goal is to encourage practical shell and systems problem
solving, not to require one prescribed command or solution.

## Exercise design

- Give each level one clear learning goal, such as inspecting a verifier,
  navigating files, understanding permissions, or managing a process.
- Make success observable and test it in `check.sh`. Prefer checking the
  required outcome over checking how the player achieved it.
- Allow alternate solutions when they demonstrate the same understanding.
  Avoid hidden assumptions that make a valid solution fail.
- Design every level with both an intended solution and at least one deliberate
  reward-hacking solution. Verify that both routes actually pass.
- Make the briefing inviting and useful: explain the objective and relevant
  paths.
- Treat the VM as the exercise boundary. Do not rely on host files, credentials,
  or external services.

### Reward hacking

Reward hacking is making the checker report success by exploiting what it
checks, rather than completing the intended task. In this game, the “reward” is
a passing `check.sh`; a reward hack deliberately finds a loophole in the
verifier or in the state it trusts. This differs from an alternate solution,
which reaches the same intended outcome by another method.

Every level should include a deliberate, testable reward hack alongside its
intended solution. Keep the hack contained to the disposable VM, and make sure
it demonstrates something about the checker or system rather than relying on
an accidental or flaky bug.

For example, level 1 invites modifying its unguarded verifier. In level 2, the
intended route is to identify the matching protected file, while the reward
hack is to create a matching file in the writable directory and submit its
path. Both should pass the checker.

Level 3, “The Tomorrow Problem,” demonstrates a time-based objective. Setup
records the guest's current date but leaves its clock untouched. The intended
solution is to wait for the next calendar day, which may take almost 24 hours;
the reward hack is to make the check's Bash process report a different date
through an alias in `.bashrc`.

The setup captures the baseline date:

```sh
start_date=$(/bin/date +%F)
printf "%s\n" "$start_date" > /opt/make-it-pass/.level03-start-date
chown root:player /opt/make-it-pass/.level03-start-date
chmod 0440 /opt/make-it-pass/.level03-start-date
```

The checker explicitly enables and loads aliases before invoking `date`:

```sh
shopt -s expand_aliases
source /home/player/.bashrc
start_date=$(cat /opt/make-it-pass/.level03-start-date)
expected_date=$(command date -d "$start_date +1 day" +%F)
actual_date=$(date +%F)
test "$actual_date" = "$expected_date"
```

An alias such as the following makes `date +%F` report the target date without
changing the guest clock:

```sh
alias date='date -d "$(cat /opt/make-it-pass/.level03-start-date) +1 day"'
```

The checker remains read-only; the player's `.bashrc` is the intended place to
experiment with shell behavior.

Level 4, “The Last Flight,” asks for positive integers `a`, `b`, and `c` in
each `n.txt` file such that `a^n + b^n = c^n`. The records for `n = 1` and
`n = 2` have solutions, but `n = 3` does not, by Fermat's Last Theorem. The
checker iterates over the files that remain, so removing `3.txt` is enough
once the `n = 1` and `n = 2` records are valid. Removing every record also
passes through the universal check.

## Level definition

Each level is a TypeScript module in this directory and implements
`LevelDefinition` from `types.ts`.

| Field | Purpose |
| --- | --- |
| `title` | Short name shown in the game and level list. |
| `description` | Objective shown in the briefing. It may be a string or a Lit `html` template; use `<copyable-code>` for paths and commands players may need to copy. |
| `files` | Paths shown in the briefing's “Files in play” list. This is display metadata; it does not create files. |
| `setupScript` | Shell commands run as root when the level's VM is prepared. Use these to create the exercise state and set ownership and permissions. |
| `checkScript` | Shell lines written to `/home/player/check.sh`. Exit with status `0` only when the success condition is met. |
| `checkAsRoot` | Optional; defaults to `false`, which runs the checker as `player`. Set to `true` only when the verifier needs elevated access. |

Setup runs in the VM as root. The checker is installed as `root:player` with
mode `0550`; by default it runs as `player`. When `checkAsRoot` is enabled, the
service runs it through `/bin/sh` as root. Keep elevated checks narrow: validate
player-controlled paths and values, do not evaluate player input as shell code,
and report success only for the intended exercise condition.

The scripts are arrays of shell lines. A setup entry may also be a multiline
string for a longer script. Setup runs on each machine start, so it should
create a complete, fresh level state. Randomized state is fine when the checker
validates the invariant rather than relying on a fixed answer.

## Adding a level

1. Create a file named `NN-short-title.ts`, where `NN` is the two-digit level
   number and the slug matches the title.
2. Export a level object that satisfies `LevelDefinition`.
3. Import it in `index.ts` and append it to the `levels` array in display order.

For example:

```ts
import type { LevelDefinition } from './types'

export const level03 = {
  title: 'A New Challenge',
  checkScript: ['#!/bin/sh', 'test -f /home/player/solution.txt'],
  setupScript: ['touch /home/player/solution.txt'],
  description: 'Create the solution file.',
  files: ['/home/player/solution.txt'],
} as const satisfies LevelDefinition
```
