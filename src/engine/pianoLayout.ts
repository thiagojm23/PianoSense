export const MIDI_MIN = 21 // A0
export const MIDI_MAX = 108 // C8
export const WHITE_KEY_COUNT = 52
export const KEYBOARD_HEIGHT = 220

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
const BLACK_SEMITONES = new Set([1, 3, 6, 8, 10])

export interface KeyGeometry {
  midi: number
  noteName: string
  isBlack: boolean
  whiteIndex: number // for white keys: 0..51; for black keys: left white key index
  x: number
  y: number
  width: number
  height: number
}

export function isBlackKey(midi: number): boolean {
  return BLACK_SEMITONES.has(((midi % 12) + 12) % 12)
}

export function midiToNoteName(midi: number): string {
  const normalized = Math.round(midi)
  const note = NOTE_NAMES[((normalized % 12) + 12) % 12]
  const octave = Math.floor(normalized / 12) - 1
  return `${note}${octave}`
}

export function buildKeyboardLayout(canvasWidth: number, keyboardHeight = KEYBOARD_HEIGHT): KeyGeometry[] {
  const whiteWidth = canvasWidth / WHITE_KEY_COUNT
  const blackWidth = whiteWidth * 0.614
  const blackHeight = keyboardHeight * 0.61

  const keys: KeyGeometry[] = []
  let whiteIdx = 0

  for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
    if (isBlackKey(midi)) {
      const leftWhiteIdx = whiteIdx - 1
      keys.push({
        midi,
        noteName: midiToNoteName(midi),
        isBlack: true,
        whiteIndex: leftWhiteIdx,
        x: (leftWhiteIdx + 1) * whiteWidth - blackWidth / 2,
        y: 0,
        width: blackWidth,
        height: blackHeight,
      })
    } else {
      keys.push({
        midi,
        noteName: midiToNoteName(midi),
        isBlack: false,
        whiteIndex: whiteIdx,
        x: whiteIdx * whiteWidth,
        y: 0,
        width: whiteWidth,
        height: keyboardHeight,
      })
      whiteIdx++
    }
  }

  return keys
}

export function findKeyAtPoint(
  keys: readonly KeyGeometry[],
  x: number,
  y: number,
  keyboardTopY = 0,
): KeyGeometry | null {
  const localY = y - keyboardTopY
  if (localY < 0) return null

  // Hit-test black keys first because they overlap white keys
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]!
    if (!k.isBlack) continue
    if (x >= k.x && x <= k.x + k.width && localY >= k.y && localY <= k.y + k.height) {
      return k
    }
  }

  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]!
    if (k.isBlack) continue
    if (x >= k.x && x <= k.x + k.width && localY >= k.y && localY <= k.y + k.height) {
      return k
    }
  }

  return null
}

export function getAllMidiNotes(): { midi: number; label: string }[] {
  const list: { midi: number; label: string }[] = []
  for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
    list.push({ midi, label: `${midiToNoteName(midi)} (${midi})` })
  }
  return list
}
