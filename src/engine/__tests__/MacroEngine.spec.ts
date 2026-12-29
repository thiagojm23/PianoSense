import { describe, expect, it } from 'vitest'
import {
  CTRL_KEY_A0,
  CTRL_KEY_AS0,
  MacroEngine,
  createDefaultMacroConfig,
  detectBindingWarnings,
  formatCustomCtrlLabel,
  isValidCustomCtrl,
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

  it('validates custom CTRL requires at least 2 simultaneous inputs (2+ keys or Sustain + 1 key)', () => {
    expect(isValidCustomCtrl({ requireSustain: false, midis: [] })).toBe(false)
    expect(isValidCustomCtrl({ requireSustain: true, midis: [] })).toBe(false)
    expect(isValidCustomCtrl({ requireSustain: false, midis: [24] })).toBe(false)
    expect(isValidCustomCtrl({ requireSustain: false, midis: [24, 24] })).toBe(false)
    expect(isValidCustomCtrl({ requireSustain: true, midis: [24] })).toBe(true)
    expect(isValidCustomCtrl({ requireSustain: false, midis: [24, 26] })).toBe(true)
    expect(formatCustomCtrlLabel({ requireSustain: true, midis: [24] })).toBe('Sustain + C1')
  })

  it('activates custom CTRL with Sustain CC 64 + 1 piano key and fires macros', () => {
    const cfg = createDefaultMacroConfig()
    cfg.modifierMode = 'custom'
    cfg.customCtrl = { requireSustain: true, midis: [24] } // Sustain + C1
    const engine = new MacroEngine(cfg)

    // Holding Sustain alone does not activate CTRL
    engine.processSustain(true, 100, 5, [])
    expect(engine.ctrlActive).toBe(false)

    // Holding C1 while Sustain is held activates CTRL
    const act = engine.processNoteOn(24, 5, [])
    expect(act.consumed).toBe(true)
    expect(act.ctrlActiveChanged).toBe(true)
    expect(engine.ctrlActive).toBe(true)

    // Triggering C6 (84) while CTRL is active fires -5s
    const trigger = engine.processNoteOn(84, 5, [])
    expect(trigger.consumed).toBe(true)
    expect(trigger.triggeredAction).toBe('seekBack5')

    // Releasing Sustain deactivates CTRL
    const rel = engine.processSustain(false, 500, 5, [])
    expect(rel.ctrlActiveChanged).toBe(true)
    expect(engine.ctrlActive).toBe(false)
  })

  it('activates custom CTRL with 2+ piano keys and enforces conflict guard on those keys', () => {
    const cfg = createDefaultMacroConfig()
    cfg.modifierMode = 'custom'
    cfg.customCtrl = { requireSustain: false, midis: [24, 26] } // C1 + D1
    const engine = new MacroEngine(cfg)

    const upcoming: SongNote[] = [
      { id: 'c1', midi: 24, time: 11.5, duration: 0.4, velocity: 80, trackIndex: 0, hand: 'left' },
    ]
    engine.processNoteOn(24, 10, upcoming)
    const blocked = engine.processNoteOn(26, 10, upcoming)
    expect(blocked.conflictBlocked).toBe(true)
    expect(engine.ctrlActive).toBe(false)

    // Outside conflict window it activates cleanly
    engine.reset()
    engine.processNoteOn(24, 20, upcoming)
    const active = engine.processNoteOn(26, 20, upcoming)
    expect(active.consumed).toBe(true)
    expect(engine.ctrlActive).toBe(true)
  })

  it('detects duplicate mappings and collisions with preset or custom CTRL keys', () => {
    const cfg = createDefaultMacroConfig()
    cfg.bindings.seekBack5 = 84
    cfg.bindings.seekForward5 = 84
    cfg.bindings.seekBack10 = CTRL_KEY_A0

    const warnings = detectBindingWarnings(cfg, [])
    expect(warnings.some((w) => w.actionId === 'seekBack5' && w.severity === 'error')).toBe(true)
    expect(warnings.some((w) => w.actionId === 'seekBack10' && w.severity === 'error')).toBe(true)

    const customCfg = createDefaultMacroConfig()
    customCfg.modifierMode = 'custom'
    customCfg.customCtrl = { requireSustain: true, midis: [24] }
    customCfg.bindings.seekForward10 = 24
    const customWarnings = detectBindingWarnings(customCfg, [])
    expect(customWarnings.some((w) => w.actionId === 'seekForward10' && w.severity === 'error')).toBe(true)
  })
})
