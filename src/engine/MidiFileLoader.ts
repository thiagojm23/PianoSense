import { Midi } from '@tonejs/midi'
import type { ChordStep, HandTrack, SongData, SongNote, SongTrackInfo } from '../types/midi'

export const CHORD_WINDOW_SECONDS = 0.035

function inferExplicitHandFromName(name: string): HandTrack | null {
  const lower = name.toLowerCase()
  if (lower.includes('left') || lower.includes('bass') || lower.includes('esq') || lower.includes('lh')) {
    return 'left'
  }
  if (lower.includes('right') || lower.includes('melod') || lower.includes('dir') || lower.includes('rh')) {
    return 'right'
  }
  return null
}

function inferHandFromTrack(name: string, avgMidi: number, index: number, totalTracks: number): HandTrack {
  const explicit = inferExplicitHandFromName(name)
  if (explicit) return explicit
  if (totalTracks >= 2 && avgMidi < 60) return 'left'
  if (totalTracks >= 2 && avgMidi >= 60) return 'right'
  return index === 0 ? 'right' : 'left'
}

export async function parseMidiFile(file: File): Promise<SongData> {
  const buffer = await file.arrayBuffer()
  const midi = new Midi(buffer)

  const tracks: SongTrackInfo[] = []
  const notes: SongNote[] = []
  const nonEmptyTracks = midi.tracks.filter((t) => t.notes.length > 0)

  if (nonEmptyTracks.length === 1) {
    const singleTrack = nonEmptyTracks[0]!
    const leftNotes = singleTrack.notes.filter((n) => n.midi < 60)
    const rightNotes = singleTrack.notes.filter((n) => n.midi >= 60)

    let nextIdx = 0
    if (leftNotes.length > 0) {
      const idx = nextIdx++
      tracks.push({
        index: idx,
        name: 'Mão Esquerda',
        hand: 'left',
        noteCount: leftNotes.length,
        enabled: true,
      })
      leftNotes.forEach((n, noteIdx) => {
        notes.push({
          id: `${idx}-${noteIdx}-${n.midi}-${Math.round(n.time * 1000)}`,
          midi: n.midi,
          time: n.time,
          duration: Math.max(0.08, n.duration),
          velocity: Math.round(n.velocity * 127),
          trackIndex: idx,
          hand: 'left',
        })
      })
    }

    if (rightNotes.length > 0) {
      const idx = nextIdx++
      tracks.push({
        index: idx,
        name: 'Mão Direita',
        hand: 'right',
        noteCount: rightNotes.length,
        enabled: true,
      })
      rightNotes.forEach((n, noteIdx) => {
        notes.push({
          id: `${idx}-${noteIdx}-${n.midi}-${Math.round(n.time * 1000)}`,
          midi: n.midi,
          time: n.time,
          duration: Math.max(0.08, n.duration),
          velocity: Math.round(n.velocity * 127),
          trackIndex: idx,
          hand: 'right',
        })
      })
    }
  } else {
    const avgMidis = nonEmptyTracks.map((track) => {
      const sum = track.notes.reduce((acc, n) => acc + n.midi, 0)
      return track.notes.length > 0 ? sum / track.notes.length : 60
    })

    // For standard 2-track piano files without explicit hand labels, assign lower avg pitch to left and higher to right
    const twoTrackFallbackHands: [HandTrack, HandTrack] | null =
      nonEmptyTracks.length === 2 &&
      !inferExplicitHandFromName(nonEmptyTracks[0]!.name || '') &&
      !inferExplicitHandFromName(nonEmptyTracks[1]!.name || '')
        ? avgMidis[0]! <= avgMidis[1]!
          ? ['left', 'right']
          : ['right', 'left']
        : null

    nonEmptyTracks.forEach((track, idx) => {
      const hand =
        twoTrackFallbackHands?.[idx] ??
        inferHandFromTrack(track.name || '', avgMidis[idx]!, idx, nonEmptyTracks.length)

      tracks.push({
        index: idx,
        name: track.name || (hand === 'left' ? 'Mão Esquerda' : 'Mão Direita'),
        hand,
        noteCount: track.notes.length,
        enabled: true,
      })

      track.notes.forEach((n, noteIdx) => {
        notes.push({
          id: `${idx}-${noteIdx}-${n.midi}-${Math.round(n.time * 1000)}`,
          midi: n.midi,
          time: n.time,
          duration: Math.max(0.08, n.duration),
          velocity: Math.round(n.velocity * 127),
          trackIndex: idx,
          hand,
        })
      })
    })
  }

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi)

  const bpm = Math.round(midi.header.tempos[0]?.bpm ?? 120)
  const duration = Math.max(midi.duration, notes.reduce((m, n) => Math.max(m, n.time + n.duration), 0))

  return {
    name: file.name,
    bpm,
    duration,
    noteCount: notes.length,
    tracks,
    notes,
    isDemo: false,
  }
}

export function groupNotesIntoChords(notes: readonly SongNote[], windowSec = CHORD_WINDOW_SECONDS): ChordStep[] {
  if (notes.length === 0) return []

  const sorted = [...notes].sort((a, b) => a.time - b.time || a.midi - b.midi)
  const steps: ChordStep[] = []
  let currentNotes: SongNote[] = [sorted[0]!]
  let anchorTime = sorted[0]!.time

  for (let i = 1; i < sorted.length; i++) {
    const note = sorted[i]!
    if (note.time - anchorTime <= windowSec) {
      currentNotes.push(note)
    } else {
      steps.push(buildStep(steps.length, anchorTime, currentNotes))
      currentNotes = [note]
      anchorTime = note.time
    }
  }

  steps.push(buildStep(steps.length, anchorTime, currentNotes))
  return steps
}

function buildStep(index: number, time: number, notes: SongNote[]): ChordStep {
  const uniqueMidis = Array.from(new Set(notes.map((n) => n.midi))).sort((a, b) => a - b)
  return {
    index,
    time,
    notes,
    requiredMidis: uniqueMidis,
  }
}

/**
 * Rich built-in demo song inspired by Paper 0.1 layout:
 * starts with C3 + G#3 (left hand) and C4 + D#4 + G4 (right hand)
 * so both white & black key shading in Cobalt Blue and Crimson Red
 * are immediately visible without needing an external .mid file.
 */
export function createDemoSong(): SongData {
  const notes: SongNote[] = []
  let seq = 1

  const add = (midi: number, time: number, duration: number, hand: HandTrack, trackIndex: number, velocity = 84) => {
    notes.push({
      id: `demo-${seq++}`,
      midi,
      time,
      duration,
      velocity,
      trackIndex,
      hand,
    })
  }

  // Bar 1 (0.4s): opening signature chord matching Paper 0.1 (C3 + G#3 | C4 + D#4 + G4)
  const bar = 2.0
  const progression: Array<{ lh: number[]; rh: Array<{ midis: number[]; offset: number; dur: number }> }> = [
    {
      lh: [48, 56], // C3, G#3
      rh: [
        { midis: [60, 63, 67], offset: 0, dur: 1.0 }, // C4, D#4, G4
        { midis: [65], offset: 1.0, dur: 0.45 }, // F4
        { midis: [68], offset: 1.45, dur: 0.45 }, // G#4
      ],
    },
    {
      lh: [46, 53], // A#2, F3
      rh: [
        { midis: [62, 65, 70], offset: 0, dur: 0.95 }, // D4, F4, A#4
        { midis: [67], offset: 1.0, dur: 0.45 }, // G4
        { midis: [63], offset: 1.45, dur: 0.45 }, // D#4
      ],
    },
    {
      lh: [44, 51], // G#2, D#3
      rh: [
        { midis: [60, 63, 68], offset: 0, dur: 0.9 }, // C4, D#4, G#4
        { midis: [72], offset: 0.95, dur: 0.5 }, // C5
        { midis: [70], offset: 1.45, dur: 0.45 }, // A#4
      ],
    },
    {
      lh: [43, 50], // G2, D3
      rh: [
        { midis: [59, 62, 67], offset: 0, dur: 1.1 }, // B3, D4, G4
        { midis: [63], offset: 1.1, dur: 0.4 }, // D#4
        { midis: [62], offset: 1.5, dur: 0.45 }, // D4
      ],
    },
  ]

  let cursor = 0.0
  // Loop the 4-bar phrase 4 times (~34 seconds)
  for (let repeat = 0; repeat < 4; repeat++) {
    for (const p of progression) {
      for (const midi of p.lh) {
        add(midi, cursor, bar * 0.85, 'left', 0, 76)
      }
      // Subtle arpeggio tail in left hand (fifth above root, keeping C4 dedicated to MD)
      add(p.lh[0]! + 7, cursor + bar * 0.5, 0.75, 'left', 0, 68)

      for (const group of p.rh) {
        for (const midi of group.midis) {
          add(midi, cursor + group.offset, group.dur, 'right', 1, 88)
        }
      }
      cursor += bar
    }
  }

  // Final cadence chord
  add(48, cursor, 2.2, 'left', 0, 78)
  add(55, cursor, 2.2, 'left', 0, 74)
  add(60, cursor, 2.2, 'right', 1, 88)
  add(63, cursor, 2.2, 'right', 1, 84)
  add(67, cursor, 2.2, 'right', 1, 86)
  add(72, cursor, 2.2, 'right', 1, 90)
  cursor += 2.6

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi)

  const leftCount = notes.filter((n) => n.hand === 'left').length
  const rightCount = notes.filter((n) => n.hand === 'right').length

  return {
    name: 'Clair de Lune — Demo.mid',
    bpm: 72,
    duration: cursor,
    noteCount: notes.length,
    tracks: [
      { index: 0, name: 'Mão Esquerda', hand: 'left', noteCount: leftCount, enabled: true },
      { index: 1, name: 'Mão Direita', hand: 'right', noteCount: rightCount, enabled: true },
    ],
    notes,
    isDemo: true,
  }
}
