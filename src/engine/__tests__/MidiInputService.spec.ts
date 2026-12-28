import { describe, expect, it } from 'vitest'
import {
  MidiInputService,
  formatHexBytes,
  parseRawMidiMessage,
  pickPreferredDeviceId,
} from '../MidiInputService'

describe('MidiInputService', () => {
  it('parses Note On, Note Off (0x80 and 0x90 vel 0), and CC 64 messages', () => {
    const on = parseRawMidiMessage([0x90, 60, 84], 100)
    expect(on?.kind).toBe('noteon')
    if (on?.kind === 'noteon') {
      expect(on.midi).toBe(60)
      expect(on.velocity).toBe(84)
      expect(on.channel).toBe(1)
    }

    const off80 = parseRawMidiMessage([0x80, 60, 0], 110)
    expect(off80?.kind).toBe('noteoff')

    const off90 = parseRawMidiMessage([0x90, 60, 0], 120)
    expect(off90?.kind).toBe('noteoff')

    const sustain = parseRawMidiMessage([0xb0, 64, 127], 130)
    expect(sustain?.kind).toBe('cc')
    if (sustain?.kind === 'cc') {
      expect(sustain.controller).toBe(64)
      expect(sustain.value).toBe(127)
    }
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

  it('updates sustain state and logs when receiving simulated messages', () => {
    const svc = new MidiInputService()
    svc.injectSimulatedMessage([0xb0, 64, 100])
    expect(svc.sustainPressed).toBe(true)
    expect(svc.sustainValue).toBe(100)
    expect(svc.logs[0]?.hex).toBe('B0 40 64')

    svc.injectSimulatedMessage([0xb0, 64, 20])
    expect(svc.sustainPressed).toBe(false)
  })
})
