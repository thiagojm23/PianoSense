import { Midi } from '@tonejs/midi'
import { describe, expect, it } from 'vitest'
import {
  CHORD_WINDOW_SECONDS,
  createDemoSong,
  groupNotesIntoChords,
  parseMidiFile,
} from '../MidiFileLoader'
import { MIDI_MAX, MIDI_MIN } from '../pianoLayout'

function makeMidiFile(midi: Midi, name = 'test.mid'): File {
  const bytes = midi.toArray()
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return {
    name,
    arrayBuffer: async () => arrayBuffer,
  } as unknown as File
}

describe('MidiFileLoader', () => {
  it('parses a two-track piano MIDI with explicit hand names', async () => {
    const midi = new Midi()
    midi.header.setTempo(90)

    const right = midi.addTrack()
    right.name = 'Right Hand'
    right.addNote({ midi: 64, time: 0.5, duration: 0.5, velocity: 0.8 })
    right.addNote({ midi: 67, time: 1.0, duration: 0.02, velocity: 0.7 }) // short duration clamped to >= 0.08

    const left = midi.addTrack()
    left.name = 'Left Hand'
    left.addNote({ midi: 48, time: 0.5, duration: 1.0, velocity: 0.6 })

    const parsed = await parseMidiFile(makeMidiFile(midi, 'song.mid'))

    expect(parsed.name).toBe('song.mid')
    expect(parsed.isDemo).toBe(false)
    expect(parsed.bpm).toBe(90)
    expect(parsed.noteCount).toBe(3)
    expect(parsed.tracks).toHaveLength(2)
    expect(parsed.tracks.find((t) => t.hand === 'right')?.noteCount).toBe(2)
    expect(parsed.tracks.find((t) => t.hand === 'left')?.noteCount).toBe(1)

    // Sorted by time then midi
    expect(parsed.notes[0]?.midi).toBe(48)
    expect(parsed.notes[1]?.midi).toBe(64)
    expect(parsed.notes[2]?.midi).toBe(67)
    expect(parsed.notes[2]?.duration).toBeGreaterThanOrEqual(0.08)
  })

  it('splits a single-track MIDI file into separate left and right hand tracks around C4 (60)', async () => {
    const midi = new Midi()
    const track = midi.addTrack()
    track.name = 'Piano'
    track.addNote({ midi: 48, time: 0, duration: 1.0, velocity: 0.7 })
    track.addNote({ midi: 55, time: 0.5, duration: 0.5, velocity: 0.7 })
    track.addNote({ midi: 60, time: 0, duration: 1.0, velocity: 0.8 })
    track.addNote({ midi: 72, time: 0.5, duration: 0.5, velocity: 0.8 })

    const parsed = await parseMidiFile(makeMidiFile(midi, 'single.mid'))

    expect(parsed.tracks).toHaveLength(2)
    const leftTrack = parsed.tracks.find((t) => t.hand === 'left')
    const rightTrack = parsed.tracks.find((t) => t.hand === 'right')
    expect(leftTrack?.noteCount).toBe(2)
    expect(rightTrack?.noteCount).toBe(2)

    const leftNotes = parsed.notes.filter((n) => n.hand === 'left')
    const rightNotes = parsed.notes.filter((n) => n.hand === 'right')
    expect(leftNotes.every((n) => n.trackIndex === leftTrack!.index)).toBe(true)
    expect(rightNotes.every((n) => n.trackIndex === rightTrack!.index)).toBe(true)
  })

  it('assigns lower pitch track to left and higher pitch track to right on unnamed two-track MIDIs', async () => {
    const midi = new Midi()
    // Even if both tracks average >= 60 (e.g. high treble arrangement)
    const highTrack = midi.addTrack()
    highTrack.name = 'Piano'
    highTrack.addNote({ midi: 76, time: 0, duration: 0.5, velocity: 0.8 })

    const lowerTrack = midi.addTrack()
    lowerTrack.name = 'Piano'
    lowerTrack.addNote({ midi: 62, time: 0, duration: 0.5, velocity: 0.7 })

    const parsed = await parseMidiFile(makeMidiFile(midi, 'treble.mid'))
    expect(parsed.tracks).toHaveLength(2)
    expect(parsed.tracks[0]?.hand).toBe('right')
    expect(parsed.tracks[1]?.hand).toBe('left')
  })

  it('groups notes into chords within window and deduplicates repeated MIDI pitches', () => {
    const steps = groupNotesIntoChords([
      { id: '1', midi: 60, time: 1.0, duration: 0.5, velocity: 80, trackIndex: 0, hand: 'right' },
      { id: '2', midi: 64, time: 1.0 + CHORD_WINDOW_SECONDS * 0.5, duration: 0.5, velocity: 80, trackIndex: 0, hand: 'right' },
      { id: '3', midi: 60, time: 1.0 + CHORD_WINDOW_SECONDS * 0.8, duration: 0.5, velocity: 80, trackIndex: 1, hand: 'left' },
      { id: '4', midi: 67, time: 1.2, duration: 0.5, velocity: 80, trackIndex: 0, hand: 'right' },
    ])

    expect(steps).toHaveLength(2)
    expect(steps[0]?.requiredMidis).toEqual([60, 64])
    expect(steps[1]?.requiredMidis).toEqual([67])
    expect(groupNotesIntoChords([])).toEqual([])
  })

  it('builds a valid 88-key demo song starting with the signature opening chord', () => {
    const demo = createDemoSong()
    expect(demo.isDemo).toBe(true)
    expect(demo.noteCount).toBe(demo.notes.length)
    expect(demo.tracks).toHaveLength(2)
    expect(demo.notes.every((n) => n.midi >= MIDI_MIN && n.midi <= MIDI_MAX)).toBe(true)

    const openingSteps = groupNotesIntoChords(demo.notes)
    expect(openingSteps[0]?.time).toBe(0)
    expect(openingSteps[0]?.requiredMidis).toEqual([48, 56, 60, 63, 67])
  })

  it('loads the recreated Justin Bieber - Purpose MIDI cleanly with exact hands and 88-key bounds', async () => {
    const fsSpecifier = 'node:fs'
    const urlSpecifier = 'node:url'
    const { readFileSync } = (await import(/* @vite-ignore */ fsSpecifier)) as {
      readFileSync: (filePath: string) => Uint8Array
    }
    const { fileURLToPath } = (await import(/* @vite-ignore */ urlSpecifier)) as {
      fileURLToPath: (url: URL) => string
    }

    const fileName = 'Justin Bieber - Purpose (Easy Piano - PlutaX).mid'
    const midiPath = fileURLToPath(new URL(`../../../midi/${fileName}`, import.meta.url))
    const raw = readFileSync(midiPath)
    const arrayBuffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
    const file = {
      name: fileName,
      arrayBuffer: async () => arrayBuffer,
    } as unknown as File

    const parsed = await parseMidiFile(file)
    expect(parsed.bpm).toBe(65)
    expect(parsed.noteCount).toBe(428)
    expect(parsed.tracks).toHaveLength(2)
    expect(parsed.tracks.find((t) => t.hand === 'right')?.noteCount).toBe(247)
    expect(parsed.tracks.find((t) => t.hand === 'left')?.noteCount).toBe(181)
    expect(parsed.notes.every((n) => n.midi >= MIDI_MIN && n.midi <= MIDI_MAX)).toBe(true)

    const steps = groupNotesIntoChords(parsed.notes)
    expect(steps[0]?.requiredMidis).toEqual([65, 81]) // F4 + A5 opening chord
    expect(steps[steps.length - 1]?.requiredMidis).toEqual([48, 55, 72]) // C3 + G3 + C5 finale
  })
})
