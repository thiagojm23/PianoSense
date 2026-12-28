import type { ChordStep, SongNote } from '../types/midi'
import { CHORD_WINDOW_SECONDS, groupNotesIntoChords } from './MidiFileLoader'

export class WaitModeController {
  private steps: ChordStep[] = []
  private currentStepIndex = 0
  private pressedNotes = new Set<number>()
  private matchedInStep = new Set<number>()

  public enabled = true
  public waitingForInput = false
  public lastWrongMidi: number | null = null

  public setNotes(notes: readonly SongNote[], windowSec = CHORD_WINDOW_SECONDS): void {
    this.steps = groupNotesIntoChords(notes, windowSec)
    this.syncToTime(0)
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled) {
      this.waitingForInput = false
      this.matchedInStep.clear()
      this.lastWrongMidi = null
    }
  }

  public syncToTime(songTime: number): void {
    this.matchedInStep.clear()
    this.lastWrongMidi = null
    this.waitingForInput = false

    let idx = 0
    while (idx < this.steps.length && this.steps[idx]!.time < songTime - 0.015) {
      idx++
    }
    this.currentStepIndex = idx
  }

  public getCurrentStep(): ChordStep | null {
    return this.steps[this.currentStepIndex] ?? null
  }

  public getExpectedMidis(): number[] {
    if (!this.waitingForInput) return []
    return this.getCurrentStep()?.requiredMidis ?? []
  }

  public getMatchedMidis(): number[] {
    return Array.from(this.matchedInStep)
  }

  /**
   * Checks if playback should freeze at the next incomplete chord step.
   * Returns clamped songTime when locked, or null if playback can advance freely.
   */
  public evaluate(songTime: number): number | null {
    if (!this.enabled) {
      this.waitingForInput = false
      return null
    }

    const step = this.getCurrentStep()
    if (!step) {
      this.waitingForInput = false
      return null
    }

    if (songTime >= step.time) {
      // Check if all required notes are already held simultaneously
      if (this.isStepSatisfied(step)) {
        this.advanceStep()
        return null
      }
      this.waitingForInput = true
      return step.time
    }

    this.waitingForInput = false
    return null
  }

  public onNoteOn(midi: number): boolean {
    this.pressedNotes.add(midi)
    if (!this.enabled || !this.waitingForInput) return false

    const step = this.getCurrentStep()
    if (!step) return false

    if (step.requiredMidis.includes(midi)) {
      this.matchedInStep.add(midi)
      this.lastWrongMidi = null
      if (this.isStepSatisfied(step)) {
        this.advanceStep()
        return true
      }
    } else {
      this.lastWrongMidi = midi
    }

    return false
  }

  public onNoteOff(midi: number): void {
    this.pressedNotes.delete(midi)
    if (this.lastWrongMidi === midi) {
      this.lastWrongMidi = null
    }
  }

  public clearPressedNotes(): void {
    this.pressedNotes.clear()
    this.lastWrongMidi = null
  }

  private isStepSatisfied(step: ChordStep): boolean {
    return step.requiredMidis.every(
      (midi) => this.pressedNotes.has(midi) || this.matchedInStep.has(midi),
    )
  }

  private advanceStep(): void {
    this.currentStepIndex++
    this.matchedInStep.clear()
    this.lastWrongMidi = null
    this.waitingForInput = false
  }
}
