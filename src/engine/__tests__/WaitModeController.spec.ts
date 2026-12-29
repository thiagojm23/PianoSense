import { describe, expect, it } from 'vitest'
import type { SongNote } from '../../types/midi'
import { WaitModeController } from '../WaitModeController'

function makeNote(id: string, midi: number, time: number): SongNote {
  return {
    id,
    midi,
    time,
    duration: 0.5,
    velocity: 84,
    trackIndex: 0,
    hand: midi < 60 ? 'left' : 'right',
  }
}

describe('WaitModeController', () => {
  it('groups simultaneous notes within 35ms and locks until all chord notes are played', () => {
    const wait = new WaitModeController()
    wait.setNotes([
      makeNote('1', 60, 1.0),
      makeNote('2', 63, 1.02),
      makeNote('3', 67, 1.03),
      makeNote('4', 72, 2.5),
    ])

    // Before first chord
    expect(wait.evaluate(0.8)).toBeNull()
    expect(wait.waitingForInput).toBe(false)

    // Reaches first chord -> locks at 1.0
    expect(wait.evaluate(1.05)).toBe(1.0)
    expect(wait.waitingForInput).toBe(true)
    expect(wait.getExpectedMidis()).toEqual([60, 63, 67])

    // Partial chord keeps waiting
    expect(wait.onNoteOn(60)).toBe(false)
    expect(wait.onNoteOn(63)).toBe(false)
    expect(wait.waitingForInput).toBe(true)

    // Wrong note is flagged without advancing
    expect(wait.onNoteOn(61)).toBe(false)
    expect(wait.lastWrongMidi).toBe(61)

    // Completing chord unlocks progression
    expect(wait.onNoteOn(67)).toBe(true)
    expect(wait.waitingForInput).toBe(false)
    expect(wait.evaluate(1.5)).toBeNull()
  })

  it('syncs step index immediately on seekTo', () => {
    const wait = new WaitModeController()
    wait.setNotes([
      makeNote('1', 60, 1.0),
      makeNote('2', 67, 4.0),
    ])
    wait.syncToTime(3.5)
    expect(wait.getCurrentStep()?.requiredMidis).toEqual([67])
    expect(wait.evaluate(4.1)).toBe(4.0)
  })

  it('clears wrong-note indicator on Note Off and resets state when disabled', () => {
    const wait = new WaitModeController()
    wait.setNotes([makeNote('1', 60, 0.5), makeNote('2', 64, 1.5)])

    expect(wait.evaluate(0.6)).toBe(0.5)
    expect(wait.onNoteOn(61)).toBe(false)
    expect(wait.lastWrongMidi).toBe(61)

    wait.onNoteOff(61)
    expect(wait.lastWrongMidi).toBeNull()

    wait.setEnabled(false)
    expect(wait.waitingForInput).toBe(false)
    expect(wait.evaluate(0.6)).toBeNull()
  })

  it('advances smoothly if required notes are already held before reaching the chord step', () => {
    const wait = new WaitModeController()
    wait.setNotes([makeNote('1', 60, 1.0), makeNote('2', 64, 1.0)])

    wait.onNoteOn(60)
    wait.onNoteOn(64)
    expect(wait.evaluate(1.01)).toBeNull()
    expect(wait.waitingForInput).toBe(false)
    expect(wait.getCurrentStep()).toBeNull()
  })
})
