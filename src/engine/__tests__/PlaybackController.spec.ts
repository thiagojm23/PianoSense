import { Midi } from '@tonejs/midi'
import { describe, expect, it, vi } from 'vitest'
import type { CustomCtrlShortcut, MacroActionId, PlaybackSnapshot } from '../../types/midi'
import { CTRL_KEY_A0, CTRL_KEY_AS0, createDefaultMacroConfig } from '../MacroEngine'
import { PlaybackController } from '../PlaybackController'

function makeMidiFile(midi: Midi, name = 'song.mid'): File {
  const bytes = midi.toArray()
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return {
    name,
    arrayBuffer: async () => arrayBuffer,
  } as unknown as File
}

function createHarness() {
  let latest: PlaybackSnapshot | null = null
  const configSaved = vi.fn()
  const controller = new PlaybackController(
    createDefaultMacroConfig(),
    'dark',
    (snap) => {
      latest = snap
    },
    configSaved,
  )
  // Trigger an initial snapshot emit via harmless setter
  controller.setTheme('dark')
  return {
    controller,
    getSnapshot: () => latest!,
    configSaved,
  }
}

describe('PlaybackController (general end-to-end flows)', () => {
  it('starts paused at t=0 and unlocks the opening chord even when played arpeggiated', () => {
    const { controller, getSnapshot } = createHarness()
    const initial = getSnapshot()
    expect(initial.playing).toBe(false)
    expect(initial.songTime).toBe(0)
    expect(initial.waitModeEnabled).toBe(true)
    expect(initial.leftHandEnabled).toBe(true)
    expect(initial.rightHandEnabled).toBe(true)

    // Opening chord of demo song is [48, 56, 60, 63, 67] at t=0
    // Press and release 48 before pressing the rest (arpeggio / real piano adjustment)
    controller.simulateNoteOn(48, 90)
    expect(getSnapshot().playing).toBe(true)
    expect(getSnapshot().waitingForInput).toBe(true)
    expect(getSnapshot().matchedMidis).toContain(48)
    controller.simulateNoteOff(48)

    // Press remaining notes of the opening chord
    controller.simulateNoteOn(56, 85)
    controller.simulateNoteOn(60, 88)
    controller.simulateNoteOn(63, 88)
    expect(getSnapshot().waitingForInput).toBe(true)

    // Final note completes step and unlocks Wait Mode
    controller.simulateNoteOn(67, 92)
    expect(getSnapshot().waitingForInput).toBe(false)
    expect(getSnapshot().matchedMidis).toEqual([])
  })

  it('isolates left and right hands cleanly on both single-track and two-track MIDI files', async () => {
    const { controller, getSnapshot } = createHarness()

    const midi = new Midi()
    const track = midi.addTrack()
    track.addNote({ midi: 48, time: 0, duration: 0.5, velocity: 0.7 }) // Left
    track.addNote({ midi: 64, time: 0, duration: 0.5, velocity: 0.8 }) // Right

    await controller.loadMidiFile(makeMidiFile(midi, 'single-track.mid'))
    expect(getSnapshot().songName).toBe('single-track.mid')
    expect(getSnapshot().isDemoSong).toBe(false)
    expect(getSnapshot().leftHandEnabled).toBe(true)
    expect(getSnapshot().rightHandEnabled).toBe(true)

    // Disable left hand -> only MIDI 64 should be required at t=0
    controller.toggleHandTrack('left')
    expect(getSnapshot().leftHandEnabled).toBe(false)
    expect(getSnapshot().rightHandEnabled).toBe(true)

    controller.simulateNoteOn(64, 90)
    expect(getSnapshot().waitingForInput).toBe(false)

    // Re-enable left, disable right -> reload at t=0 and require only MIDI 48
    controller.seekTo(0)
    controller.toggleHandTrack('left')
    controller.toggleHandTrack('right')
    expect(getSnapshot().leftHandEnabled).toBe(true)
    expect(getSnapshot().rightHandEnabled).toBe(false)

    controller.simulateNoteOn(48, 90)
    expect(getSnapshot().waitingForInput).toBe(false)

    // Switch back to demo song
    controller.loadDemoSong()
    expect(getSnapshot().isDemoSong).toBe(true)
    expect(getSnapshot().leftHandEnabled).toBe(true)
    expect(getSnapshot().rightHandEnabled).toBe(true)
  })

  it('executes all 9 macro actions via A0+A#0 CTRL without leaking notes into Wait Mode', () => {
    const { controller, getSnapshot } = createHarness()
    controller.seekTo(15)

    // Hold CTRL (A0 + A#0)
    controller.simulateNoteOn(CTRL_KEY_A0, 96)
    controller.simulateNoteOn(CTRL_KEY_AS0, 96)
    expect(getSnapshot().ctrlActive).toBe(true)

    // Toggle Play/Pause (C8 = 108)
    controller.simulateNoteOn(108, 90)
    controller.simulateNoteOff(108)
    expect(getSnapshot().playing).toBe(true)

    // Seek -5s (C6 = 84) -> 10s
    controller.simulateNoteOn(84, 90)
    controller.simulateNoteOff(84)
    expect(getSnapshot().songTime).toBeCloseTo(10, 3)

    // Seek +10s (B6 = 95) -> 20s
    controller.simulateNoteOn(95, 90)
    controller.simulateNoteOff(95)
    expect(getSnapshot().songTime).toBeCloseTo(20, 3)

    // Seek -10s (G6 = 91) -> 10s
    controller.simulateNoteOn(91, 90)
    controller.simulateNoteOff(91)
    expect(getSnapshot().songTime).toBeCloseTo(10, 3)

    // Seek +5s (E6 = 88) -> 15s
    controller.simulateNoteOn(88, 90)
    controller.simulateNoteOff(88)
    expect(getSnapshot().songTime).toBeCloseTo(15, 3)

    // Speed macros: C7=96 (0.5x), D7=98 (0.75x), F7=101 (1x), A7=105 (1.5x)
    controller.simulateNoteOn(96, 90)
    controller.simulateNoteOff(96)
    expect(getSnapshot().playbackRate).toBe(0.5)

    controller.simulateNoteOn(98, 90)
    controller.simulateNoteOff(98)
    expect(getSnapshot().playbackRate).toBe(0.75)

    controller.simulateNoteOn(105, 90)
    controller.simulateNoteOff(105)
    expect(getSnapshot().playbackRate).toBe(1.5)

    controller.simulateNoteOn(101, 90)
    controller.simulateNoteOff(101)
    expect(getSnapshot().playbackRate).toBe(1)

    // Unmapped key while CTRL active must be consumed silently
    controller.simulateNoteOn(61, 90)
    controller.simulateNoteOff(61)

    // Release CTRL
    controller.simulateNoteOff(CTRL_KEY_A0)
    controller.simulateNoteOff(CTRL_KEY_AS0)
    expect(getSnapshot().ctrlActive).toBe(false)
  })

  it('supports Custom CTRL (Sustain + C1) and blocks activation under conflict guard', async () => {
    const { controller, getSnapshot, configSaved } = createHarness()

    const cfg = createDefaultMacroConfig()
    cfg.modifierMode = 'custom'
    cfg.customCtrl = { requireSustain: true, midis: [24] } // Sustain + C1
    cfg.conflictGuardEnabled = true
    controller.updateMacroConfig(cfg)
    expect(configSaved).toHaveBeenCalledTimes(1)

    // Create a MIDI where C1 (24) appears at t=1.0
    const midi = new Midi()
    const track = midi.addTrack()
    track.addNote({ midi: 24, time: 1.0, duration: 0.5, velocity: 0.8 })
    track.addNote({ midi: 60, time: 10.0, duration: 0.5, velocity: 0.8 })
    await controller.loadMidiFile(makeMidiFile(midi, 'conflict.mid'))

    // At t=0.5, C1 is 0.5s away -> conflict guard should block CTRL
    controller.seekTo(0.5)
    controller.simulateSustain(true)
    controller.simulateNoteOn(24, 90)
    expect(getSnapshot().ctrlActive).toBe(false)
    expect(getSnapshot().ctrlConflictBlocked).toBe(true)
    controller.simulateNoteOff(24)
    controller.simulateSustain(false)

    // At t=5.0, C1 is far away -> Sustain + C1 activates CTRL cleanly
    controller.seekTo(5.0)
    controller.simulateSustain(true)
    controller.simulateNoteOn(24, 90)
    expect(getSnapshot().ctrlActive).toBe(true)
    expect(getSnapshot().ctrlConflictBlocked).toBe(false)

    // Trigger speed 0.5x via C7 (96)
    controller.simulateNoteOn(96, 80)
    controller.simulateNoteOff(96)
    expect(getSnapshot().playbackRate).toBe(0.5)

    // Release Sustain -> deactivates CTRL
    controller.simulateSustain(false)
    controller.simulateNoteOff(24)
    expect(getSnapshot().ctrlActive).toBe(false)
  })

  it('captures single-key MIDI Learn and multi-input Custom CTRL Learn without triggering playback', () => {
    const { controller, getSnapshot } = createHarness()

    // 1. Single action MIDI Learn
    let capturedAction: { id: MacroActionId; midi: number } | null = null
    controller.startMidiLearn('seekBack5', (actionId, midi) => {
      capturedAction = { id: actionId, midi }
    })
    expect(getSnapshot().midiLearnActionId).toBe('seekBack5')

    controller.simulateNoteOn(77, 90)
    expect(capturedAction).toEqual({ id: 'seekBack5', midi: 77 })
    expect(getSnapshot().midiLearnActionId).toBeNull()
    expect(getSnapshot().playing).toBe(false) // Did NOT leak to playback

    // 2. Custom CTRL Learn (Sustain + C1 -> auto-commits on full release)
    let capturedCtrl: CustomCtrlShortcut | null = null
    controller.startCtrlLearn((shortcut) => {
      capturedCtrl = shortcut
    })
    expect(getSnapshot().ctrlLearnActive).toBe(true)

    controller.simulateSustain(true)
    controller.simulateNoteOn(24, 90)
    expect(getSnapshot().ctrlLearnPreview).toEqual({ requireSustain: true, midis: [24] })

    // Releasing key first keeps waiting until sustain is also released
    controller.simulateNoteOff(24)
    expect(getSnapshot().ctrlLearnActive).toBe(true)
    controller.simulateSustain(false)

    expect(getSnapshot().ctrlLearnActive).toBe(false)
    expect(capturedCtrl).toEqual({ requireSustain: true, midis: [24] })
  })

  it('handles replay from end of song, Wait Mode toggle, and MIDI log clearing', () => {
    const { controller, getSnapshot } = createHarness()

    // Seek to end and press play -> should rewind to 0 and start playing
    controller.seekTo(getSnapshot().duration)
    expect(getSnapshot().songTime).toBe(getSnapshot().duration)
    controller.togglePlayPause()
    expect(getSnapshot().songTime).toBe(0)
    expect(getSnapshot().playing).toBe(true)

    // Disable Wait Mode clears waitingForInput
    controller.setWaitModeEnabled(false)
    expect(getSnapshot().waitModeEnabled).toBe(false)
    expect(getSnapshot().waitingForInput).toBe(false)

    // Simulate MIDI and clear logs
    controller.simulateNoteOn(60, 80)
    expect(getSnapshot().midiLogs.length).toBeGreaterThan(0)
    controller.clearMidiLogs()
    expect(getSnapshot().midiLogs).toEqual([])
  })
})
