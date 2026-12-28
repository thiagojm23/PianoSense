import { describe, expect, it } from 'vitest'
import {
  MIDI_MAX,
  MIDI_MIN,
  WHITE_KEY_COUNT,
  buildKeyboardLayout,
  findKeyAtPoint,
  isBlackKey,
  midiToNoteName,
} from '../pianoLayout'

describe('pianoLayout', () => {
  it('builds exact 88 piano keys from A0 (21) to C8 (108)', () => {
    const keys = buildKeyboardLayout(1440, 220)
    expect(keys).toHaveLength(88)
    expect(keys[0]?.midi).toBe(MIDI_MIN)
    expect(keys[0]?.noteName).toBe('A0')
    expect(keys[87]?.midi).toBe(MIDI_MAX)
    expect(keys[87]?.noteName).toBe('C8')

    const whites = keys.filter((k) => !k.isBlack)
    const blacks = keys.filter((k) => k.isBlack)
    expect(whites).toHaveLength(WHITE_KEY_COUNT)
    expect(blacks).toHaveLength(36)
  })

  it('formats MIDI note names accurately', () => {
    expect(midiToNoteName(21)).toBe('A0')
    expect(midiToNoteName(22)).toBe('A#0')
    expect(midiToNoteName(60)).toBe('C4')
    expect(midiToNoteName(63)).toBe('D#4')
    expect(midiToNoteName(108)).toBe('C8')
    expect(isBlackKey(60)).toBe(false)
    expect(isBlackKey(63)).toBe(true)
  })

  it('prioritizes black keys over white keys during pointer hit-testing', () => {
    const keys = buildKeyboardLayout(1440, 220)
    const cSharp4 = keys.find((k) => k.midi === 61)!
    const hitBlack = findKeyAtPoint(keys, cSharp4.x + cSharp4.width / 2, 40, 0)
    expect(hitBlack?.midi).toBe(61)

    // Near the bottom below black keys, white key C4 should win
    const hitWhite = findKeyAtPoint(keys, cSharp4.x - 1, 190, 0)
    expect(hitWhite?.midi).toBe(60)
  })
})
