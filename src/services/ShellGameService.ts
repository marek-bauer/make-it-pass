import type { ReactiveController, ReactiveControllerHost } from 'lit'
import { V86, type Event as V86Event } from 'v86'
import wasmUrl from 'v86/build/v86.wasm?url'
import type { ShellTerminal } from '../helpers/ShellTerminal'

const ROOT_PASSWORD = 'I-am-a-cheater'
const INITIAL_DIRECTORY_CHECK_DELAY_MS = 100
const DIRECTORY_CHECK_INTERVAL_MS = 3000

export enum VmStatus {
  Stopped = 'stopped',
  Starting = 'starting',
  Booting = 'booting',
  Connecting = 'connecting',
  Preparing = 'preparing',
  Ready = 'ready',
  Error = 'error',
}

export type VmState =
  | { status: VmStatus.Error; message: string }
  | { status: Exclude<VmStatus, VmStatus.Error> }

export type CheckResult =
  | { success: true }
  | { success: false; exitCode: number }

interface PendingReset {
  generation: number
  resolve: () => void
  reject: (error: Error) => void
}

interface PendingCheck {
  marker: string
  resolve: (result: CheckResult) => void
  reject: (error: Error) => void
}

/** Converts an unknown thrown value to a readable message. */
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Coordinates the VM, level setup, and serial I/O for a Lit host. */
export class ShellGameService implements ReactiveController {
  private readonly host: ReactiveControllerHost
  private terminal: ShellTerminal | undefined
  private terminalInputSubscription: { dispose(): void } | undefined
  private emulator: V86 | undefined
  private checkScript: readonly string[] = []
  private checkAsRoot: boolean = false
  private preparationScript: readonly string[] = []
  private stateValue: VmState = { status: VmStatus.Stopped }
  private restartEnabled: boolean = false
  private checking: boolean = false
  private shellReady: boolean = false
  private controllerReady: boolean = false
  private controllerLoginState: 'username' | 'password' | 'shell' = 'username'
  private outputTail: string = ''
  private controllerOutputTail: string = ''
  private directoryOutputTail: string = ''
  private setupMarker: string | undefined
  private activeCheck: PendingCheck | undefined
  private pendingReset: PendingReset | undefined
  private generation: number = 0
  private currentDirectoryHandler: ((path: string) => void) | undefined
  private directoryCheckTimer: ReturnType<typeof setTimeout> | undefined

  /** Registers this service as a reactive controller of the supplied Lit host. */
  constructor(host: ReactiveControllerHost) {
    this.host = host
    host.addController(this)
  }

  /** Returns the current v86 instance, if one has been created. */
  get instance(): V86 | undefined {
    return this.emulator
  }

  /** Returns the current VM status. */
  get status(): VmStatus {
    return this.stateValue.status
  }

  /** Returns the current status and any dynamic error message. */
  get state(): VmState {
    return this.stateValue
  }

  /** Indicates whether the user can restart the VM. */
  get canRestart(): boolean {
    return this.restartEnabled
  }

  /** Indicates whether the VM has completed setup and can accept player input. */
  get isReady(): boolean {
    return this.stateValue.status === VmStatus.Ready
  }

  /** Indicates whether a check script is currently running. */
  get isChecking(): boolean {
    return this.checking
  }

  /** Connects terminal input to the guest's player serial port. */
  attachTerminal(terminal: ShellTerminal): void {
    if (this.terminal === terminal) return

    this.terminalInputSubscription?.dispose()
    this.terminal = terminal
    this.terminalInputSubscription = terminal.onData((data: string): void => {
      if (!this.emulator || !this.isReady) return
      this.emulator.serial_send_bytes(0, new TextEncoder().encode(data))
      if (data.includes('\r') || data.includes('\n')) {
        this.scheduleDirectoryCheck(INITIAL_DIRECTORY_CHECK_DELAY_MS)
      }
    })
  }

  /** Receives the player shell's current directory from the guest monitor. */
  setCurrentDirectoryHandler(handler: (path: string) => void): void {
    this.currentDirectoryHandler = handler
  }

  /** Disconnects the terminal input listener, optionally only for a matching terminal. */
  detachTerminal(terminal?: ShellTerminal): void {
    if (terminal && terminal !== this.terminal) return

    this.terminalInputSubscription?.dispose()
    this.terminalInputSubscription = undefined
    this.terminal = undefined
  }

  /** Stops the VM and rejects pending operations when the Lit host disconnects. */
  hostDisconnected(): void {
    this.generation += 1
    this.clearDirectoryCheck()
    this.rejectPending(new Error('The game component was disconnected.'))
    this.detachTerminal()

    const previous = this.emulator
    this.emulator = undefined
    this.shellReady = false
    this.controllerReady = false
    this.restartEnabled = false
    this.setState({ status: VmStatus.Stopped })

    if (previous) {
      void previous.destroy().catch((error: unknown) => {
        console.error(`Could not stop the emulator: ${getErrorMessage(error)}`)
      })
    }
  }

  /** Restarts the VM, provisions check.sh, and resolves when level setup succeeds. */
  reset(checkScript: readonly string[], preparationScript: readonly string[], checkAsRoot: boolean = false): Promise<void> {
    this.generation += 1
    this.clearDirectoryCheck()
    const generation = this.generation
    this.rejectPending(new Error('The VM was reset.'))
    this.checkScript = [...checkScript]
    this.checkAsRoot = checkAsRoot
    this.preparationScript = [...preparationScript]
    this.shellReady = false
    this.controllerReady = false
    this.controllerLoginState = 'username'
    this.restartEnabled = false
    this.checking = false
    this.setupMarker = undefined
    this.outputTail = ''
    this.controllerOutputTail = ''
    this.directoryOutputTail = ''
    this.setState({ status: VmStatus.Starting })

    const ready: Promise<void> = new Promise<void>((resolve, reject): void => {
      this.pendingReset = { generation, resolve, reject }
    })

    const previous = this.emulator
    this.emulator = undefined
    void this.startMachine(generation, previous)
    return ready
  }

  /** Runs check.sh with the level's configured permissions and resolves with its result. */
  check(): Promise<CheckResult> {
    if (!this.emulator || !this.isReady) {
      return Promise.reject(new Error('The VM is not ready to run check.sh.'))
    }
    if (this.activeCheck) {
      return Promise.reject(new Error('A check is already running.'))
    }

    const marker = `__CHECK_EXIT_${crypto.randomUUID().replaceAll('-', '')}__`
    let currentCheck: PendingCheck | undefined
    const result: Promise<CheckResult> = new Promise<CheckResult>((resolve, reject): void => {
      currentCheck = { marker, resolve, reject }
      this.activeCheck = currentCheck
    })
    this.checking = true
    this.controllerOutputTail = ''
    this.host.requestUpdate()

    try {
      const checkCommand = this.checkAsRoot
        ? '/bin/sh /home/player/check.sh'
        : `/bin/su - player -c './check.sh'`
      this.sendControllerInput(`${checkCommand}; result=$?; printf '\\n${marker}%s\\n' "$result"\n`)
    } catch (error: unknown) {
      const activeCheck = this.activeCheck
      this.activeCheck = undefined
      this.checking = false
      this.host.requestUpdate()
      currentCheck?.reject(new Error(`Could not start check.sh: ${getErrorMessage(error)}`))
    }

    return result
  }

  /** Destroys the previous instance and starts a VM for the current reset generation. */
  private async startMachine(generation: number, previous: V86 | undefined): Promise<void> {
    try {
      if (previous) await previous.destroy()
      if (generation !== this.generation) return
      if (!this.terminal) {
        throw new Error('Attach the terminal before starting the VM.')
      }

      const instance = new V86({
        wasm_path: wasmUrl,
        memory_size: 256 * 1024 * 1024,
        bios: { url: `${import.meta.env.BASE_URL}v86/seabios.bin` },
        vga_bios: { url: `${import.meta.env.BASE_URL}v86/vgabios.bin` },
        bzimage: { url: `${import.meta.env.BASE_URL}v86/shellgame-bzImage` },
        initrd: { url: `${import.meta.env.BASE_URL}v86/shellgame-rootfs.cpio.gz` },
        cmdline: 'console=ttyS0,115200',
        uart1: true,
        uart2: true,
        disable_mouse: true,
        serial_console: { type: 'none' },
        autostart: true,
      })
      this.emulator = instance

      instance.add_listener('emulator-ready', (): void => {
        if (this.emulator === instance) {
          this.setState({ status: VmStatus.Booting })
        }
      })
      instance.add_listener('serial0-output-byte', (byte: number): void => this.handleSerialByte(byte, instance))
      instance.add_listener('serial1-output-byte', (byte: number): void => this.handleControllerByte(byte, instance))
      instance.add_listener('serial2-output-byte', (byte: number): void => this.handleDirectoryByte(byte, instance))
      instance.add_listener('download-error', (event: V86Event['download-error']): void => {
        if (this.emulator === instance) this.fail(new Error(`Could not load ${event.file_name}.`))
      })
    } catch (error: unknown) {
      if (generation === this.generation) {
        this.fail(new Error(`Could not start emulator: ${getErrorMessage(error)}`))
      }
    }
  }

  /** Displays UART0 output and detects when the player shell is ready. */
  private handleSerialByte(byte: number, instance: V86): void {
    if (this.emulator !== instance) return

    this.terminal?.write(Uint8Array.of(byte))
    const character = String.fromCharCode(byte)
    if (character !== '\r') {
      this.outputTail = (this.outputTail + character).slice(-512)
    }

    if (!this.shellReady && /(?:~%|#|\$) $/.test(this.outputTail)) {
      this.shellReady = true
      this.restartEnabled = true
      this.updateReadyStatus()
    }
  }

  /** Decodes cwd updates emitted by the root monitor on UART2. */
  private handleDirectoryByte(byte: number, instance: V86): void {
    if (this.emulator !== instance) return

    const character = String.fromCharCode(byte)
    if (character !== '\n') {
      if (character !== '\r') {
        this.directoryOutputTail = (this.directoryOutputTail + character).slice(-8192)
      }
      return
    }

    const line = this.directoryOutputTail
    this.directoryOutputTail = ''
    if (line === '?') return
    if (!line.startsWith('__CWD__')) {
      if (line) console.error(`Unexpected cwd monitor output: ${line}`)
      return
    }

    try {
      const binary = atob(line.slice('__CWD__'.length))
      const bytes = Uint8Array.from(binary, (value) => value.charCodeAt(0))
      const path = new TextDecoder().decode(bytes)
      if (!path.startsWith('/')) {
        console.error('The cwd monitor reported a non-absolute path.')
        return
      }
      this.currentDirectoryHandler?.(path)
    } catch (error: unknown) {
      console.error(`Could not decode cwd monitor output: ${getErrorMessage(error)}`)
    }
  }

  /** Processes root-controller login output and setup/check completion markers. */
  private handleControllerByte(byte: number, instance: V86): void {
    if (this.emulator !== instance) return

    const character = String.fromCharCode(byte)
    if (character !== '\r') {
      this.controllerOutputTail = (this.controllerOutputTail + character).slice(-512)
    }

    if (!this.controllerReady) {
      if (this.controllerLoginState === 'username' && /login:\s*$/i.test(this.controllerOutputTail)) {
        this.controllerLoginState = 'password'
        this.sendControllerInput('root\n')
      } else if (this.controllerLoginState === 'password' && /password:\s*$/i.test(this.controllerOutputTail)) {
        this.controllerLoginState = 'shell'
        this.sendControllerInput(`${ROOT_PASSWORD}\n`)
      } else if (this.controllerLoginState === 'shell' && /# $/.test(this.controllerOutputTail)) {
        this.controllerReady = true
        this.updateReadyStatus()
      }
    }

    this.handleSetupOutput()
    this.handleCheckOutput()
  }

  /** Resolves the pending reset after the setup script reports its exit code. */
  private handleSetupOutput(): void {
    if (!this.setupMarker) return

    const markerIndex = this.controllerOutputTail.lastIndexOf(this.setupMarker)
    if (markerIndex === -1) return

    const exitCode = this.controllerOutputTail.slice(markerIndex + this.setupMarker.length).match(/^(\d+)/)?.[1]
    if (exitCode === undefined) return

    this.setupMarker = undefined
    if (exitCode !== '0') {
      this.fail(new Error(`Could not prepare level (exit code ${exitCode}).`))
      return
    }

    this.setState({ status: VmStatus.Ready })
    this.scheduleDirectoryCheck(INITIAL_DIRECTORY_CHECK_DELAY_MS)
    const pendingReset = this.pendingReset
    this.pendingReset = undefined
    pendingReset?.resolve()
  }

  /** Resolves the pending check with its exit code result. */
  private handleCheckOutput(): void {
    const activeCheck = this.activeCheck
    if (!activeCheck) return

    const markerIndex = this.controllerOutputTail.lastIndexOf(activeCheck.marker)
    if (markerIndex === -1) return

    const exitCode = this.controllerOutputTail.slice(markerIndex + activeCheck.marker.length).match(/^(\d+)/)?.[1]
    if (exitCode === undefined) return

    this.activeCheck = undefined
    this.checking = false
    this.host.requestUpdate()
    activeCheck.resolve(exitCode === '0'
      ? { success: true }
      : { success: false, exitCode: Number(exitCode) })
  }

  /** Advances setup when both serial sessions have reached their shells. */
  private updateReadyStatus(): void {
    if (this.shellReady && this.controllerReady) {
      this.prepareLevel()
    } else if (this.shellReady || this.controllerReady) {
      this.setState({ status: VmStatus.Connecting })
    }
  }

  /** Creates check.sh as root, sets its default permissions, and runs preparation. */
  private prepareLevel(): void {
    if (!this.emulator || !this.shellReady || !this.controllerReady || this.setupMarker) return

    const marker = `__LEVEL_SETUP_${crypto.randomUUID().replaceAll('-', '')}__`
    const delimiter = `__LEVEL_CHECK_${crypto.randomUUID().replaceAll('-', '')}__`
    this.setupMarker = marker
    this.setState({ status: VmStatus.Preparing })

    const setupCommands = this.preparationScript.length > 0 ? this.preparationScript.join('\n') : ':'
    const command = [
      '{',
      `cat > /home/player/check.sh <<'${delimiter}'`,
      ...this.checkScript,
      delimiter,
      '_level_setup_status=$?',
      'if [ "$_level_setup_status" -eq 0 ]; then',
      '  chown root:player /home/player/check.sh && chmod 0550 /home/player/check.sh',
      '  _level_setup_status=$?',
      'fi',
      'if [ "$_level_setup_status" -eq 0 ]; then',
      '(',
      setupCommands,
      ')',
      '  _level_setup_status=$?',
      'fi',
      `printf '\\n${marker}%s\\n' "$_level_setup_status"`,
      '}',
      '',
    ].join('\n')
    try {
      this.sendControllerInput(command)
    } catch (error: unknown) {
      this.fail(new Error(`Could not prepare level: ${getErrorMessage(error)}`))
    }
  }

  /** Sends input to the hidden root-controller serial port. */
  private sendControllerInput(input: string): void {
    if (!this.emulator) throw new Error('The VM is not running.')
    this.emulator.serial_send_bytes(1, new TextEncoder().encode(input))
  }

  /** Checks 100 ms after Enter, then repeats every three seconds. */
  private scheduleDirectoryCheck(delay: number): void {
    this.clearDirectoryCheck()
    this.directoryCheckTimer = setTimeout((): void => {
      this.directoryCheckTimer = undefined
      if (!this.emulator || !this.isReady) return

      this.emulator.serial_send_bytes(2, new TextEncoder().encode('?\n'))
      this.scheduleDirectoryCheck(DIRECTORY_CHECK_INTERVAL_MS)
    }, delay)
  }

  private clearDirectoryCheck(): void {
    if (this.directoryCheckTimer === undefined) return
    clearTimeout(this.directoryCheckTimer)
    this.directoryCheckTimer = undefined
  }

  /** Updates the VM state and requests a Lit host render. */
  private setState(state: VmState): void {
    this.stateValue = state
    this.host.requestUpdate()
  }

  /** Sets an error state and rejects any active reset or check operation. */
  private fail(error: unknown): void {
    const message = getErrorMessage(error)
    this.restartEnabled = true
    this.checking = false
    this.setState({ status: VmStatus.Error, message })

    const pendingReset = this.pendingReset
    this.pendingReset = undefined
    pendingReset?.reject(error instanceof Error ? error : new Error(message))

    const activeCheck = this.activeCheck
    this.activeCheck = undefined
    activeCheck?.reject(error instanceof Error ? error : new Error(message))
  }

  /** Rejects pending operations, typically because a reset superseded them. */
  private rejectPending(error: Error): void {
    const pendingReset = this.pendingReset
    this.pendingReset = undefined
    pendingReset?.reject(error)

    const activeCheck = this.activeCheck
    this.activeCheck = undefined
    activeCheck?.reject(error)
    this.checking = false
  }
}
