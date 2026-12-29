import {
  DEFAULT_MACRO_CONFIG,
  MACRO_ACTIONS,
  type CustomCtrlShortcut,
  type MacroActionId,
  type MacroConfig,
  type MacroWarning,
  type SongNote,
} from '../types/midi'
import { MIDI_MAX, MIDI_MIN, midiToNoteName } from './pianoLayout'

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

export function normalizeCustomCtrl(custom: CustomCtrlShortcut): CustomCtrlShortcut {
  const unique = Array.from(
    new Set(
      custom.midis.filter(
        (m) => typeof m === 'number' && Number.isInteger(m) && m >= MIDI_MIN && m <= MIDI_MAX,
      ),
    ),
  ).sort((a, b) => a - b)

  return {
    requireSustain: Boolean(custom.requireSustain),
    midis: unique,
  }
}

export function countCustomCtrlInputs(custom: CustomCtrlShortcut): number {
  const normalized = normalizeCustomCtrl(custom)
  return (normalized.requireSustain ? 1 : 0) + normalized.midis.length
}

export function isValidCustomCtrl(custom: CustomCtrlShortcut): boolean {
  return countCustomCtrlInputs(custom) >= 2
}

export function formatCustomCtrlLabel(custom: CustomCtrlShortcut, withMidiNumbers = false): string {
  const normalized = normalizeCustomCtrl(custom)
  const parts: string[] = []
  if (normalized.requireSustain) {
    parts.push(withMidiNumbers ? 'Sustain (CC 64)' : 'Sustain')
  }
  for (const midi of normalized.midis) {
    parts.push(withMidiNumbers ? `${midiToNoteName(midi)} (${midi})` : midiToNoteName(midi))
  }
  return parts.length > 0 ? parts.join(' + ') : 'Não definido'
}

export function getActiveCtrlMidis(config: MacroConfig): number[] {
  if (config.modifierMode === 'keys_a0_as0') {
    return [CTRL_KEY_A0, CTRL_KEY_AS0]
  }
  if (config.modifierMode === 'custom') {
    return normalizeCustomCtrl(config.customCtrl).midis
  }
  return []
}

export function cloneMacroConfig(config: MacroConfig): MacroConfig {
  return {
    modifierMode: config.modifierMode,
    conflictGuardEnabled: config.conflictGuardEnabled,
    doubleTapWindowMs: config.doubleTapWindowMs,
    firstTapMaxMs: config.firstTapMaxMs,
    customCtrl: normalizeCustomCtrl(config.customCtrl),
    bindings: { ...config.bindings },
  }
}

export function createDefaultMacroConfig(): MacroConfig {
  return cloneMacroConfig(DEFAULT_MACRO_CONFIG)
}

export class MacroEngine {
  private config: MacroConfig
  private heldKeys = new Set<number>()
  private sustainHeld = false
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

    // Mode 1: Preset A0 + A#0 modifier chord
    if (
      this.config.modifierMode === 'keys_a0_as0' &&
      (midi === CTRL_KEY_A0 || midi === CTRL_KEY_AS0)
    ) {
      return this.tryActivateKeyCombo([CTRL_KEY_A0, CTRL_KEY_AS0], false, songTime, songNotes, prevCtrl)
    }

    // Mode 3: User-defined Custom CTRL shortcut (2+ keys, or Sustain + 1+ key)
    if (this.config.modifierMode === 'custom') {
      const custom = this.config.customCtrl
      if (isValidCustomCtrl(custom) && custom.midis.includes(midi)) {
        return this.tryActivateKeyCombo(
          custom.midis,
          custom.requireSustain,
          songTime,
          songNotes,
          prevCtrl,
        )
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
      const stillHeld = this.heldKeys.has(CTRL_KEY_A0) && this.heldKeys.has(CTRL_KEY_AS0)
      if (!stillHeld) {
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

    if (this.config.modifierMode === 'custom' && this.config.customCtrl.midis.includes(midi)) {
      if (!this.isComboHeld(this.config.customCtrl.midis, this.config.customCtrl.requireSustain)) {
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
   * Handles Sustain Pedal (CC 64) for both:
   * - sustain_double_tap FSM: IDLE -> FIRST_DOWN -> WAIT_SECOND_DOWN -> CTRL_ACTIVE
   * - custom CTRL mode when customCtrl.requireSustain is true
   */
  public processSustain(
    pressed: boolean,
    nowMs: number,
    songTime = 0,
    songNotes: readonly SongNote[] = [],
  ): MacroProcessResult {
    const prevCtrl = this.ctrlActive
    this.sustainHeld = pressed

    if (this.config.modifierMode === 'custom') {
      const custom = this.config.customCtrl
      if (!custom.requireSustain || !isValidCustomCtrl(custom)) {
        return { consumed: false, triggeredAction: null, ctrlActiveChanged: false, conflictBlocked: false }
      }

      if (pressed) {
        return this.tryActivateKeyCombo(custom.midis, true, songTime, songNotes, prevCtrl)
      }

      if (this.ctrlActive) {
        this.ctrlActive = false
        this.conflictBlocked = false
        return {
          consumed: true,
          triggeredAction: null,
          ctrlActiveChanged: true,
          conflictBlocked: false,
        }
      }

      return { consumed: false, triggeredAction: null, ctrlActiveChanged: false, conflictBlocked: false }
    }

    if (this.config.modifierMode !== 'sustain_double_tap') {
      return { consumed: false, triggeredAction: null, ctrlActiveChanged: false, conflictBlocked: false }
    }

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
    this.sustainHeld = false
    this.ctrlActive = false
    this.conflictBlocked = false
    this.sustainFsm = 'IDLE'
  }

  private isComboHeld(requiredMidis: readonly number[], requireSustain: boolean): boolean {
    if (requireSustain && !this.sustainHeld) return false
    return requiredMidis.every((m) => this.heldKeys.has(m))
  }

  private tryActivateKeyCombo(
    requiredMidis: readonly number[],
    requireSustain: boolean,
    songTime: number,
    songNotes: readonly SongNote[],
    prevCtrl: boolean,
  ): MacroProcessResult {
    const comboHeld = this.isComboHeld(requiredMidis, requireSustain)
    if (comboHeld && !this.ctrlActive) {
      if (
        this.config.conflictGuardEnabled &&
        requiredMidis.length > 0 &&
        hasSongNoteNear(songNotes, requiredMidis, songTime)
      ) {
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
  const reservedCtrlMidis = new Set(getActiveCtrlMidis(config))

  for (const n of songNotes) {
    noteFreq.set(n.midi, (noteFreq.get(n.midi) ?? 0) + 1)
  }

  for (const action of MACRO_ACTIONS) {
    const midi = config.bindings[action.id]
    if (midi === null) continue
    const list = seen.get(midi) ?? []
    list.push(action.id)
    seen.set(midi, list)

    if (reservedCtrlMidis.has(midi)) {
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
