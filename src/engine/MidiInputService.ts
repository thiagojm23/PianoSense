import type { MidiDeviceInfo, MidiEventLog, ParsedMidiEvent } from '../types/midi'
import { midiToNoteName } from './pianoLayout'

const MAX_LOG_ENTRIES = 80
const PREFERRED_DEVICE_REGEX = /yamaha|p-?145/i

export type MidiEventListener = (event: ParsedMidiEvent, log: MidiEventLog) => void
export type MidiStateListener = () => void

export function formatHexBytes(data: ArrayLike<number>): string {
  const parts: string[] = []
  for (let i = 0; i < data.length; i++) {
    const byte = data[i] ?? 0
    parts.push(byte.toString(16).toUpperCase().padStart(2, '0'))
  }
  return parts.join(' ')
}

export function formatLogTimestamp(date = new Date()): string {
  const h = date.getHours().toString().padStart(2, '0')
  const m = date.getMinutes().toString().padStart(2, '0')
  const s = date.getSeconds().toString().padStart(2, '0')
  const ms = date.getMilliseconds().toString().padStart(3, '0')
  return `${h}:${m}:${s}.${ms}`
}

export function parseRawMidiMessage(
  data: ArrayLike<number>,
  timestampMs: number,
  source: 'hardware' | 'emulator' = 'hardware',
): ParsedMidiEvent | null {
  if (data.length < 2) return null

  const status = data[0] ?? 0
  const command = status & 0xf0
  const channel = (status & 0x0f) + 1
  const data1 = data[1] ?? 0
  const data2 = data[2] ?? 0
  const raw = Array.from({ length: data.length }, (_, i) => data[i] ?? 0)

  if (command === 0x90 && data2 > 0) {
    return { kind: 'noteon', midi: data1, velocity: data2, channel, raw, timestampMs, source }
  }

  if (command === 0x80 || (command === 0x90 && data2 === 0)) {
    return { kind: 'noteoff', midi: data1, velocity: data2, channel, raw, timestampMs, source }
  }

  if (command === 0xb0) {
    return { kind: 'cc', controller: data1, value: data2, channel, raw, timestampMs, source }
  }

  return null
}

export function pickPreferredDeviceId(devices: readonly MidiDeviceInfo[]): string | null {
  if (devices.length === 0) return null
  const preferred = devices.find((d) => PREFERRED_DEVICE_REGEX.test(d.name))
  return (preferred ?? devices[0])?.id ?? null
}

export class MidiInputService {
  private access: MIDIAccess | null = null
  private activeInput: MIDIInput | null = null
  private eventListener: MidiEventListener | null = null
  private stateListener: MidiStateListener | null = null
  private logIdSeq = 1

  public readonly isSupported: boolean
  public accessError: string | null = null
  public devices: MidiDeviceInfo[] = []
  public selectedDeviceId: string | null = null
  public sustainPressed = false
  public sustainValue = 0
  public logs: MidiEventLog[] = []

  constructor() {
    this.isSupported = typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function'
  }

  public onEvent(listener: MidiEventListener): void {
    this.eventListener = listener
  }

  public onStateChange(listener: MidiStateListener): void {
    this.stateListener = listener
  }

  public async initialize(): Promise<void> {
    if (!this.isSupported) {
      this.accessError = 'Seu navegador não suporta Web MIDI API. Use Google Chrome ou Microsoft Edge.'
      this.stateListener?.()
      return
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false })
      this.accessError = null
      this.access.onstatechange = () => {
        this.refreshDevices()
      }
      this.refreshDevices()
    } catch (err) {
      this.accessError =
        err instanceof Error ? `Permissão MIDI negada: ${err.message}` : 'Não foi possível acessar dispositivos MIDI.'
      this.stateListener?.()
    }
  }

  public refreshDevices(): void {
    if (!this.access) return
    const list: MidiDeviceInfo[] = []
    this.access.inputs.forEach((input) => {
      list.push({
        id: input.id,
        name: input.name || 'Dispositivo MIDI sem nome',
        manufacturer: input.manufacturer || '',
        state: input.state,
      })
    })
    this.devices = list

    const stillPresent = this.selectedDeviceId && list.some((d) => d.id === this.selectedDeviceId)
    const nextId = stillPresent ? this.selectedDeviceId : pickPreferredDeviceId(list)
    this.selectDevice(nextId)
  }

  public selectDevice(id: string | null): void {
    if (this.activeInput) {
      this.activeInput.onmidimessage = null
      this.activeInput = null
    }

    this.selectedDeviceId = id

    if (id && this.access) {
      const input = this.access.inputs.get(id)
      if (input) {
        input.onmidimessage = (msg) => {
          if (msg.data) {
            this.handleRawBytes(msg.data, msg.timeStamp, 'hardware')
          }
        }
        this.activeInput = input
      }
    }

    this.stateListener?.()
  }

  public injectSimulatedMessage(bytes: Uint8Array | number[]): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    this.handleRawBytes(bytes, now, 'emulator')
  }

  public clearLogs(): void {
    this.logs = []
    this.stateListener?.()
  }

  public dispose(): void {
    if (this.activeInput) {
      this.activeInput.onmidimessage = null
      this.activeInput = null
    }
    if (this.access) {
      this.access.onstatechange = null
      this.access = null
    }
  }

  public getSelectedDeviceName(): string | null {
    if (!this.selectedDeviceId) return null
    return this.devices.find((d) => d.id === this.selectedDeviceId)?.name ?? null
  }

  private handleRawBytes(
    data: ArrayLike<number>,
    timestampMs: number,
    source: 'hardware' | 'emulator',
  ): void {
    const parsed = parseRawMidiMessage(data, timestampMs, source)
    if (!parsed) return

    let typeLabel: MidiEventLog['typeLabel'] = 'CC'
    let detail = ''
    let accent: MidiEventLog['accent'] = 'muted'

    if (parsed.kind === 'noteon') {
      typeLabel = 'Note On'
      detail = `${midiToNoteName(parsed.midi)} (${parsed.midi}) · vel ${parsed.velocity}`
      accent = 'blue'
    } else if (parsed.kind === 'noteoff') {
      typeLabel = 'Note Off'
      detail = `${midiToNoteName(parsed.midi)} (${parsed.midi}) · vel ${parsed.velocity}`
      accent = 'muted'
    } else if (parsed.controller === 64) {
      this.sustainValue = parsed.value
      this.sustainPressed = parsed.value >= 64
      typeLabel = 'CC 64'
      detail = `Sustain · ${this.sustainPressed ? 'ON' : 'OFF'} (${parsed.value})`
      accent = this.sustainPressed ? 'red' : 'muted'
    } else {
      typeLabel = 'CC'
      detail = `CC ${parsed.controller} · val ${parsed.value}`
      accent = 'muted'
    }

    const log: MidiEventLog = {
      id: this.logIdSeq++,
      timestampLabel: formatLogTimestamp(),
      typeLabel,
      hex: formatHexBytes(parsed.raw),
      detail,
      accent,
      source,
    }

    this.logs.unshift(log)
    if (this.logs.length > MAX_LOG_ENTRIES) {
      this.logs.pop()
    }

    this.eventListener?.(parsed, log)
  }
}
