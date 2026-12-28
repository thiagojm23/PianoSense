import { describe, expect, it } from 'vitest'
import {
  CTRL_KEY_A0,
  CTRL_KEY_AS0,
  MacroEngine,
  createDefaultMacroConfig,
  detectBindingWarnings,
} from '../MacroEngine'
import type { SongNote } from '../../types/midi'

describe('MacroEngine', () => {
  it('activates CTRL when both A0 and A#0 are held and strictly consumes trigger actions', () => {
    const engine = new MacroEngine()
    expect(engine.ctrlActive).toBe(false)

    engine.processNoteOn(CTRL_KEY_A0, 10, [])
    expect(engine.ctrlActive).toBe(false)

    const activated = engine.processNoteOn(CTRL_KEY_AS0, 10, [])
    expect(activated.consumed).toBe(true)
    expect(engine.ctrlActive).toBe(true)

    // Repeatable -5s action mapped to C6 (84)
    const first = engine.processNoteOn(84, 10, [])
    expect(first.consumed).toBe(true)
    expect(first.triggeredAction).toBe('seekBack5')
    engine.processNoteOff(84)

    const second = engine.processNoteOn(84, 10, [])
    expect(second.triggeredAction).toBe('seekBack5')

    // Releasing one modifier deactivates CTRL
    const released = engine.processNoteOff(CTRL_KEY_A0)
    expect(released.ctrlActiveChanged).toBe(true)
    expect(engine.ctrlActive).toBe(false)
  })

  it('blocks CTRL activation when conflict guard sees A0 or A#0 in the next 2s, but ignores past notes', () => {
    const engine = new MacroEngine()
    const pastNotes: SongNote[] = [
      { id: 'past', midi: CTRL_KEY_A0, time: 9.2, duration: 0.5, velocity: 80, trackIndex: 0, hand: 'left' },
    ]
    engine.processNoteOn(CTRL_KEY_A0, 10, pastNotes)
    const pastRes = engine.processNoteOn(CTRL_KEY_AS0, 10, pastNotes)
    expect(pastRes.conflictBlocked).toBe(false)
    expect(engine.ctrlActive).toBe(true)

    engine.reset()
    const upcomingNotes: SongNote[] = [
      { id: '1', midi: CTRL_KEY_A0, time: 11.2, duration: 0.5, velocity: 80, trackIndex: 0, hand: 'left' },
    ]
    engine.processNoteOn(CTRL_KEY_A0, 10, upcomingNotes)
    const res = engine.processNoteOn(CTRL_KEY_AS0, 10, upcomingNotes)
    expect(res.conflictBlocked).toBe(true)
    expect(engine.ctrlActive).toBe(false)
  })

  it('runs sustain CC 64 double-tap finite state machine accurately', () => {
    const cfg = createDefaultMacroConfig()
    cfg.modifierMode = 'sustain_double_tap'
    const engine = new MacroEngine(cfg)

    // Slow first hold (> 300ms) should NOT arm double-tap
    engine.processSustain(true, 1000)
    engine.processSustain(false, 1400)
    expect(engine.getSustainState()).toBe('IDLE')

    // Quick first tap (<= 300ms) + second press inside window (<= 400ms) activates CTRL
    engine.processSustain(true, 2000)
    engine.processSustain(false, 2150)
    expect(engine.getSustainState()).toBe('WAIT_SECOND_DOWN')

    const active = engine.processSustain(true, 2400)
    expect(active.ctrlActiveChanged).toBe(true)
    expect(engine.ctrlActive).toBe(true)

    const off = engine.processSustain(false, 3200)
    expect(off.ctrlActiveChanged).toBe(true)
    expect(engine.ctrlActive).toBe(false)
  })

  it('detects duplicate mappings and modifier key collisions', () => {
    const cfg = createDefaultMacroConfig()
    cfg.bindings.seekBack5 = 84
    cfg.bindings.seekForward5 = 84
    cfg.bindings.seekBack10 = CTRL_KEY_A0

    const warnings = detectBindingWarnings(cfg, [])
    expect(warnings.some((w) => w.actionId === 'seekBack5' && w.severity === 'error')).toBe(true)
    expect(warnings.some((w) => w.actionId === 'seekBack10' && w.severity === 'error')).toBe(true)
  })
})
