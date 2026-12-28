import {
  DEFAULT_MACRO_CONFIG,
  MACRO_ACTIONS,
  type MacroActionId,
  type MacroConfig,
  type MacroWarning,
  type SongNote,
} from '../types/midi'
import { midiToNoteName } from './pianoLayout'

export const CTRL_KEY_A0 = 21
export const CTRL_KEY_AS0 = 22
export const CONFLICT_GUARD_WINDOW_SEC = 2.0

type SustainFsmState = 'IDLE' | 'FIRST_DOWN' | 'WAIT_SECOND_DOWN' | 'CTRL_ACTIVE'

export interface MacroProcessResult {
  consumed: boolean
  triggeredAction: MacroActionId | null
  ctrlActiveChanged: boolean
  conflictBlocked: boolean
}

export function cloneMacroConfig(config: MacroConfig): MacroConfig {
  return {
    modifierMode: config.modifierMode,
    conflictGuardEnabled: config.conflictGuardEnabled,
    doubleTapWindowMs: config.doubleTapWindowMs,
    firstTapMaxMs: config.firstTapMaxMs,
    bindings: { ...config.bindings },
  }
}

export function createDefaultMacroConfig(): MacroConfig {
  return cloneMacroConfig(DEFAULT_MACRO_CONFIG)
}

export class MacroEngine {
  private config: MacroConfig
  private heldKeys = new Set<number>()
  private sustainFsm: SustainFsmState = 'IDLE'
  private firstDownTimestampMs = 0
  private firstUpTimestampMs = 0

  public ctrlActive = false
  public conflictBlocked = false

  constructor(initialConfig: MacroConfig = createDefaultMacroConfig()) {
    this.config = cloneMacroConfig(initialConfig)
  }

  public getConfig(): MacroConfig {
    return cloneMacroConfig(this.config)
  }

  public setConfig(config: MacroConfig): void {
    this.config = cloneMacroConfig(config)
    this.ctrlActive = false
    this.conflictBlocked = false
    this.sustainFsm = 'IDLE'
  }

  public getBindingsMap(): Map<number, MacroActionId> {
    const map = new Map<number, MacroActionId>()
    for (const action of MACRO_ACTIONS) {
      const midi = this.config.bindings[action.id]
      if (midi !== null) {
        map.set(midi, action.id)
      }
    }
    return map
  }

  public processNoteOn(
    midi: number,
    songTime: number,
    songNotes: readonly SongNote[],
  ): MacroProcessResult {
    const prevCtrl = this.ctrlActive
    this.heldKeys.add(midi)

    // Mode 1: A0 + A#0 modifier chord
    if (
      this.config.modifierMode === 'keys_a0_as0' &&
      (midi === CTRL_KEY_A0 || midi === CTRL_KEY_AS0)
    ) {
      const bothHeld = this.heldKeys.has(CTRL_KEY_A0) && this.heldKeys.has(CTRL_KEY_AS0)
      if (bothHeld && !this.ctrlActive) {
        if (this.config.conflictGuardEnabled && hasSongNoteNear(songNotes, [CTRL_KEY_A0, CTRL_KEY_AS0], songTime)) {
          this.conflictBlocked = true
          return {
            consumed: false,
            triggeredAction: null,
            ctrlActiveChanged: false,
            conflictBlocked: true,
          }
        }
        this.conflictBlocked = false
        this.ctrlActive = true
        return {
          consumed: true,
          triggeredAction: null,
          ctrlActiveChanged: prevCtrl !== this.ctrlActive,
          conflictBlocked: false,
        }
      }

      // If one of the CTRL keys is already active in CTRL mode, consume it cleanly
      if (this.ctrlActive) {
        return {
          consumed: true,
          triggeredAction: null,
          ctrlActiveChanged: false,
          conflictBlocked: false,
        }
      }
    }

    // Trigger action strictly when CTRL is active
    if (this.ctrlActive) {
      const action = this.findActionByMidi(midi)
      if (action) {
        return {
          consumed: true,
          triggeredAction: action,
          ctrlActiveChanged: false,
          conflictBlocked: false,
        }
      }
      // Consume all non-modifier notes while CTRL is held so WaitMode/errors stay clean
      return {
        consumed: true,
        triggeredAction: null,
        ctrlActiveChanged: false,
        conflictBlocked: false,
      }
    }

    return {
      consumed: false,
      triggeredAction: null,
      ctrlActiveChanged: false,
      conflictBlocked: false,
    }
  }

  public processNoteOff(midi: number): MacroProcessResult {
    const prevCtrl = this.ctrlActive
    this.heldKeys.delete(midi)

    if (
      this.config.modifierMode === 'keys_a0_as0' &&
      (midi === CTRL_KEY_A0 || midi === CTRL_KEY_AS0)
    ) {
      const stillBoth = this.heldKeys.has(CTRL_KEY_A0) && this.heldKeys.has(CTRL_KEY_AS0)
      if (!stillBoth) {
        this.ctrlActive = false
        this.conflictBlocked = false
      }
      return {
        consumed: prevCtrl,
        triggeredAction: null,
        ctrlActiveChanged: prevCtrl !== this.ctrlActive,
        conflictBlocked: false,
      }
    }

    if (this.ctrlActive) {
      return {
        consumed: true,
        triggeredAction: null,
        ctrlActiveChanged: false,
        conflictBlocked: false,
      }
    }

    return {
      consumed: false,
      triggeredAction: null,
      ctrlActiveChanged: false,
      conflictBlocked: false,
    }
  }

  /**
   * Explicit Sustain Pedal (CC 64) double-tap state machine:
   * IDLE -> FIRST_DOWN -> WAIT_SECOND_DOWN -> CTRL_ACTIVE
   */
  public processSustain(pressed: boolean, nowMs: number): MacroProcessResult {
    if (this.config.modifierMode !== 'sustain_double_tap') {
      return { consumed: false, triggeredAction: null, ctrlActiveChanged: false, conflictBlocked: false }
    }

    const prevCtrl = this.ctrlActive

    if (pressed) {
      if (this.sustainFsm === 'WAIT_SECOND_DOWN') {
        const gap = nowMs - this.firstUpTimestampMs
        if (gap <= this.config.doubleTapWindowMs) {
          this.sustainFsm = 'CTRL_ACTIVE'
          this.ctrlActive = true
        } else {
          this.sustainFsm = 'FIRST_DOWN'
          this.firstDownTimestampMs = nowMs
        }
      } else if (this.sustainFsm === 'IDLE') {
        this.sustainFsm = 'FIRST_DOWN'
        this.firstDownTimestampMs = nowMs
      }
    } else {
      if (this.sustainFsm === 'FIRST_DOWN') {
        const holdDuration = nowMs - this.firstDownTimestampMs
        if (holdDuration <= this.config.firstTapMaxMs) {
          this.sustainFsm = 'WAIT_SECOND_DOWN'
          this.firstUpTimestampMs = nowMs
        } else {
          this.sustainFsm = 'IDLE'
        }
      } else if (this.sustainFsm === 'CTRL_ACTIVE') {
        this.sustainFsm = 'IDLE'
        this.ctrlActive = false
      }
    }

    return {
      consumed: this.ctrlActive || prevCtrl,
      triggeredAction: null,
      ctrlActiveChanged: prevCtrl !== this.ctrlActive,
      conflictBlocked: false,
    }
  }

  public getSustainState(): SustainFsmState {
    return this.sustainFsm
  }

  public reset(): void {
    this.heldKeys.clear()
    this.ctrlActive = false
    this.conflictBlocked = false
    this.sustainFsm = 'IDLE'
  }

  private findActionByMidi(midi: number): MacroActionId | null {
    for (const action of MACRO_ACTIONS) {
      if (this.config.bindings[action.id] === midi) {
        return action.id
      }
    }
    return null
  }
}

export function hasSongNoteNear(
  notes: readonly SongNote[],
  targetMidis: readonly number[],
  songTime: number,
  windowSec = CONFLICT_GUARD_WINDOW_SEC,
): boolean {
  const targets = new Set(targetMidis)
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i]!
    if (!targets.has(n.midi)) continue
    if (n.time >= songTime - 0.15 && n.time <= songTime + windowSec) {
      return true
    }
  }
  return false
}

export function detectBindingWarnings(
  config: MacroConfig,
  songNotes: readonly SongNote[],
): MacroWarning[] {
  const warnings: MacroWarning[] = []
  const seen = new Map<number, MacroActionId[]>()
  const noteFreq = new Map<number, number>()

  for (const n of songNotes) {
    noteFreq.set(n.midi, (noteFreq.get(n.midi) ?? 0) + 1)
  }

  for (const action of MACRO_ACTIONS) {
    const midi = config.bindings[action.id]
    if (midi === null) continue
    const list = seen.get(midi) ?? []
    list.push(action.id)
    seen.set(midi, list)

    if (
      config.modifierMode === 'keys_a0_as0' &&
      (midi === CTRL_KEY_A0 || midi === CTRL_KEY_AS0)
    ) {
      warnings.push({
        actionId: action.id,
        severity: 'error',
        message: `${midiToNoteName(midi)} está reservada como modificador CTRL.`,
      })
    }

    const freq = noteFreq.get(midi) ?? 0
    if (freq >= 3) {
      warnings.push({
        actionId: action.id,
        severity: 'warn',
        message: `${midiToNoteName(midi)} aparece ${freq}x na música carregada.`,
      })
    }
  }

  for (const [midi, ids] of seen.entries()) {
    if (ids.length > 1) {
      for (const actionId of ids) {
        warnings.push({
          actionId,
          severity: 'error',
          message: `Conflito: ${midiToNoteName(midi)} está mapeada em ${ids.length} ações.`,
        })
      }
    }
  }

  return warnings
}
