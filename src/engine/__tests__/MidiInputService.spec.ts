import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  MidiInputService,
  formatHexBytes,
  parseRawMidiMessage,
  pickPreferredDeviceId,
} from '../MidiInputService'

describe('MidiInputService', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('parses Note On, Note Off (0x80 and 0x90 vel 0), non-ch1 channels, and CC 64 messages', () => {
    const on = parseRawMidiMessage([0x90, 60, 84], 100)
    expect(on?.kind).toBe('noteon')
    if (on?.kind === 'noteon') {
      expect(on.midi).toBe(60)
      expect(on.velocity).toBe(84)
      expect(on.channel).toBe(1)
    }

    // Channel 3 Note On
    const onCh3 = parseRawMidiMessage([0x92, 67, 100], 105)
    expect(onCh3?.kind).toBe('noteon')
    if (onCh3?.kind === 'noteon') {
      expect(onCh3.channel).toBe(3)
      expect(onCh3.midi).toBe(67)
    }

    const off80 = parseRawMidiMessage([0x80, 60, 0], 110)
    expect(off80?.kind).toBe('noteoff')

    // Yamaha running-status style Note Off (0x90 with velocity 0)
    const off90 = parseRawMidiMessage([0x90, 60, 0], 120)
    expect(off90?.kind).toBe('noteoff')

    const sustain = parseRawMidiMessage([0xb0, 64, 127], 130)
    expect(sustain?.kind).toBe('cc')
    if (sustain?.kind === 'cc') {
      expect(sustain.controller).toBe(64)
      expect(sustain.value).toBe(127)
    }

    // Ignores 1-byte realtime messages (Active Sensing 0xFE sent by Yamaha pianos every 300ms!)
    expect(parseRawMidiMessage([0xfe], 140)).toBeNull()
    expect(parseRawMidiMessage([0xf8], 145)).toBeNull()
  })

  it('formats raw bytes as uppercase hex pairs', () => {
    expect(formatHexBytes([0x90, 0x3c, 0x54])).toBe('90 3C 54')
  })

  it('prioritizes Yamaha P-145 when auto-selecting MIDI device', () => {
    const picked = pickPreferredDeviceId([
      { id: '1', name: 'Generic USB Controller', manufacturer: '', state: 'connected' },
      { id: '2', name: 'Yamaha Digital Piano P-145', manufacturer: 'Yamaha', state: 'connected' },
    ])
    expect(picked).toBe('2')
  })

  it('updates sustain state across half-pedal boundary (63 vs 64) and caps log history at 80', () => {
    const svc = new MidiInputService()
    svc.injectSimulatedMessage([0xb0, 64, 63])
    expect(svc.sustainPressed).toBe(false)
    expect(svc.sustainValue).toBe(63)

    svc.injectSimulatedMessage([0xb0, 64, 64])
    expect(svc.sustainPressed).toBe(true)
    expect(svc.sustainValue).toBe(64)
    expect(svc.logs[0]?.hex).toBe('B0 40 40')

    for (let i = 0; i < 95; i++) {
      svc.injectSimulatedMessage([0x90, 60, 80])
    }
    expect(svc.logs).toHaveLength(80)
  })

  it('connects to Web MIDI API, auto-selects Yamaha P-145, receives hardware bytes, and handles hot-unplug', async () => {
    type FakeInput = {
      id: string
      name: string
      manufacturer: string
      state: string
      onmidimessage: ((msg: { data: Uint8Array; timeStamp: number }) => void) | null
    }

    const inputs = new Map<string, FakeInput>()
    const generic: FakeInput = {
      id: 'dev-1',
      name: 'Virtual MIDI',
      manufacturer: 'Generic',
      state: 'connected',
      onmidimessage: null,
    }
    const yamaha: FakeInput = {
      id: 'dev-2',
      name: 'Digital Piano P-145',
      manufacturer: 'Yamaha',
      state: 'connected',
      onmidimessage: null,
    }
    inputs.set(generic.id, generic)
    inputs.set(yamaha.id, yamaha)

    const fakeAccess = {
      inputs,
      onstatechange: null as (() => void) | null,
    }

    vi.stubGlobal('navigator', {
      requestMIDIAccess: vi.fn().mockResolvedValue(fakeAccess),
    })

    const svc = new MidiInputService()
    const received: number[] = []
    svc.onEvent((ev) => {
      if (ev.kind === 'noteon') received.push(ev.midi)
    })

    await svc.initialize()
    expect(svc.isSupported).toBe(true)
    expect(svc.accessError).toBeNull()
    expect(svc.selectedDeviceId).toBe('dev-2')
    expect(svc.getSelectedDeviceName()).toBe('Digital Piano P-145')

    // Hardware MIDI message from Yamaha P-145
    yamaha.onmidimessage?.({ data: new Uint8Array([0x90, 60, 95]), timeStamp: 1234 })
    expect(received).toEqual([60])
    expect(svc.logs[0]?.source).toBe('hardware')

    // Simulate unplugging Yamaha P-145 -> falls back to remaining device
    inputs.delete('dev-2')
    fakeAccess.onstatechange?.()
    expect(svc.selectedDeviceId).toBe('dev-1')
    expect(yamaha.onmidimessage).toBeNull()

    svc.dispose()
    expect(generic.onmidimessage).toBeNull()
  })
})
