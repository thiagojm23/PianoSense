export type ThemeMode = 'dark' | 'light'

export type PlaybackRate = 0.5 | 0.75 | 1 | 1.5

export type HandTrack = 'left' | 'right'

export type CtrlModifierMode = 'keys_a0_as0' | 'sustain_double_tap' | 'custom'

export interface CustomCtrlShortcut {
  requireSustain: boolean
  midis: number[]
}

export type MacroActionId =
  | 'togglePlayPause'
  | 'seekBack5'
  | 'seekBack10'
  | 'seekForward5'
  | 'seekForward10'
  | 'speed_0_5'
  | 'speed_0_75'
  | 'speed_1_0'
  | 'speed_1_5'

export interface MacroActionMeta {
  id: MacroActionId
  label: string
  shortLabel: string
  icon?: 'play_pause'
}

export const MACRO_ACTIONS: readonly MacroActionMeta[] = [
  { id: 'togglePlayPause', label: 'Pausar / Retomar', shortLabel: 'Play', icon: 'play_pause' },
  { id: 'seekBack5', label: 'Retroceder -5s', shortLabel: '-5s' },
  { id: 'seekForward5', label: 'Avançar +5s', shortLabel: '+5s' },
  { id: 'seekBack10', label: 'Retroceder -10s', shortLabel: '-10s' },
  { id: 'seekForward10', label: 'Avançar +10s', shortLabel: '+10s' },
  { id: 'speed_0_5', label: 'Velocidade 0.5x', shortLabel: '0.5x' },
  { id: 'speed_0_75', label: 'Velocidade 0.75x', shortLabel: '0.75x' },
  { id: 'speed_1_0', label: 'Velocidade 1x', shortLabel: '1x' },
  { id: 'speed_1_5', label: 'Velocidade 1.5x', shortLabel: '1.5x' },
] as const

export interface MacroConfig {
  modifierMode: CtrlModifierMode
  conflictGuardEnabled: boolean
  doubleTapWindowMs: number
  firstTapMaxMs: number
  customCtrl: CustomCtrlShortcut
  bindings: Record<MacroActionId, number | null>
}

export const DEFAULT_MACRO_CONFIG: MacroConfig = {
  modifierMode: 'keys_a0_as0',
  conflictGuardEnabled: true,
  doubleTapWindowMs: 400,
  firstTapMaxMs: 300,
  customCtrl: {
    requireSustain: true,
    midis: [24], // C1 (Sustain + C1 = 2 inputs)
  },
  bindings: {
    togglePlayPause: 108, // C8
    seekBack5: 84, // C6
    seekForward5: 88, // E6
    seekBack10: 91, // G6
    seekForward10: 95, // B6
    speed_0_5: 96, // C7
    speed_0_75: 98, // D7
    speed_1_0: 101, // F7
    speed_1_5: 105, // A7
  },
}

export interface MacroWarning {
  actionId: MacroActionId
  message: string
  severity: 'warn' | 'error'
}

export interface SongNote {
  id: string
  midi: number
  time: number
  duration: number
  velocity: number
  trackIndex: number
  hand: HandTrack
}

export interface SongTrackInfo {
  index: number
  name: string
  hand: HandTrack
  noteCount: number
  enabled: boolean
}

export interface ChordStep {
  index: number
  time: number
  notes: SongNote[]
  requiredMidis: number[]
}

export interface SongData {
  name: string
  bpm: number
  duration: number
  noteCount: number
  tracks: SongTrackInfo[]
  notes: SongNote[]
  isDemo: boolean
}

export interface MidiDeviceInfo {
  id: string
  name: string
  manufacturer: string
  state: string
}

export type ParsedMidiEvent =
  | {
      kind: 'noteon'
      midi: number
      velocity: number
      channel: number
      raw: number[]
      timestampMs: number
      source: 'hardware' | 'emulator'
    }
  | {
      kind: 'noteoff'
      midi: number
      velocity: number
      channel: number
      raw: number[]
      timestampMs: number
      source: 'hardware' | 'emulator'
    }
  | {
      kind: 'cc'
      controller: number
      value: number
      channel: number
      raw: number[]
      timestampMs: number
      source: 'hardware' | 'emulator'
    }

export interface MidiEventLog {
  id: number
  timestampLabel: string
  typeLabel: 'Note On' | 'Note Off' | 'CC 64' | 'CC'
  hex: string
  detail: string
  accent: 'blue' | 'red' | 'muted'
  source: 'hardware' | 'emulator'
}

export interface PlaybackSnapshot {
  midiSupported: boolean
  midiAccessError: string | null
  devices: MidiDeviceInfo[]
  selectedDeviceId: string | null
  selectedDeviceName: string | null
  sustainPressed: boolean
  sustainValue: number
  lastMidiEvent: MidiEventLog | null
  midiLogs: MidiEventLog[]

  songName: string
  bpm: number
  duration: number
  noteCount: number
  isDemoSong: boolean
  tracks: SongTrackInfo[]
  leftHandEnabled: boolean
  rightHandEnabled: boolean

  playing: boolean
  clockEnabled: boolean
  waitModeEnabled: boolean
  waitingForInput: boolean
  expectedMidis: number[]
  matchedMidis: number[]
  songTime: number
  playbackRate: PlaybackRate
  audioPreviewEnabled: boolean

  ctrlActive: boolean
  ctrlConflictBlocked: boolean
  macroConfig: MacroConfig
  midiLearnActionId: MacroActionId | null
  ctrlLearnActive: boolean
  ctrlLearnPreview: CustomCtrlShortcut
}
