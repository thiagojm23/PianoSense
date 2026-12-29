import { onBeforeUnmount, shallowRef, watch, type Ref } from 'vue'
import { createDefaultMacroConfig, normalizeCustomCtrl } from '../engine/MacroEngine'
import { PlaybackController } from '../engine/PlaybackController'
import type {
  CustomCtrlShortcut,
  HandTrack,
  MacroActionId,
  MacroConfig,
  PlaybackRate,
  PlaybackSnapshot,
  SongNote,
  ThemeMode,
} from '../types/midi'
import { readStorage, writeStorage } from './useStorage'

const MACROS_KEY = 'pianosense:macros:v1'

function loadSavedMacroConfig(): MacroConfig {
  const defaults = createDefaultMacroConfig()
  const saved = readStorage<Partial<MacroConfig> | null>(MACROS_KEY, null)
  if (!saved) return defaults
  return {
    modifierMode:
      saved.modifierMode === 'sustain_double_tap' || saved.modifierMode === 'custom'
        ? saved.modifierMode
        : 'keys_a0_as0',
    conflictGuardEnabled:
      typeof saved.conflictGuardEnabled === 'boolean'
        ? saved.conflictGuardEnabled
        : defaults.conflictGuardEnabled,
    doubleTapWindowMs:
      typeof saved.doubleTapWindowMs === 'number'
        ? Math.max(150, Math.min(1000, saved.doubleTapWindowMs))
        : defaults.doubleTapWindowMs,
    firstTapMaxMs:
      typeof saved.firstTapMaxMs === 'number'
        ? Math.max(100, Math.min(800, saved.firstTapMaxMs))
        : defaults.firstTapMaxMs,
    customCtrl: saved.customCtrl
      ? normalizeCustomCtrl(saved.customCtrl)
      : defaults.customCtrl,
    bindings: {
      ...defaults.bindings,
      ...(saved.bindings ?? {}),
    },
  }
}

export function usePianoEngine(theme: Ref<ThemeMode>) {
  const initialConfig = loadSavedMacroConfig()

  const snapshot = shallowRef<PlaybackSnapshot>({
    midiSupported: true,
    midiAccessError: null,
    devices: [],
    selectedDeviceId: null,
    selectedDeviceName: null,
    sustainPressed: false,
    sustainValue: 0,
    lastMidiEvent: null,
    midiLogs: [],
    songName: 'Clair de Lune — Demo.mid',
    bpm: 72,
    duration: 34.6,
    noteCount: 0,
    isDemoSong: true,
    tracks: [],
    leftHandEnabled: true,
    rightHandEnabled: true,
    playing: false,
    clockEnabled: true,
    waitModeEnabled: true,
    waitingForInput: false,
    expectedMidis: [],
    matchedMidis: [],
    songTime: 0,
    playbackRate: 1,
    audioPreviewEnabled: false,
    ctrlActive: false,
    ctrlConflictBlocked: false,
    macroConfig: initialConfig,
    midiLearnActionId: null,
    ctrlLearnActive: false,
    ctrlLearnPreview: { requireSustain: false, midis: [] },
  })

  const controller = new PlaybackController(
    initialConfig,
    theme.value,
    (next) => {
      snapshot.value = next
    },
    (config) => {
      writeStorage(MACROS_KEY, config)
    },
  )

  watch(theme, (nextTheme) => {
    controller.setTheme(nextTheme)
  })

  onBeforeUnmount(() => {
    controller.dispose()
  })

  return {
    snapshot,
    mountCanvas: (canvas: HTMLCanvasElement) => controller.mountCanvas(canvas),
    togglePlayPause: () => controller.togglePlayPause(),
    setClockEnabled: (enabled: boolean) => controller.setClockEnabled(enabled),
    setWaitModeEnabled: (enabled: boolean) => controller.setWaitModeEnabled(enabled),
    setPlaybackRate: (rate: PlaybackRate) => controller.setPlaybackRate(rate),
    setAudioPreviewEnabled: (enabled: boolean) => controller.setAudioPreviewEnabled(enabled),
    seekTo: (seconds: number) => controller.seekTo(seconds),
    seekBy: (delta: number) => controller.seekBy(delta),
    toggleHandTrack: (hand: HandTrack) => controller.toggleHandTrack(hand),
    loadMidiFile: (file: File) => controller.loadMidiFile(file),
    loadDemoSong: () => controller.loadDemoSong(),
    getSongNotes: (): readonly SongNote[] => controller.getSongNotes(),
    selectMidiDevice: (id: string | null) => controller.selectMidiDevice(id),
    clearMidiLogs: () => controller.clearMidiLogs(),
    updateMacroConfig: (config: MacroConfig) => controller.updateMacroConfig(config),
    startMidiLearn: (
      actionId: MacroActionId,
      cb: (actionId: MacroActionId, midi: number) => void,
    ) => controller.startMidiLearn(actionId, cb),
    cancelMidiLearn: () => controller.cancelMidiLearn(),
    startCtrlLearn: (cb: (shortcut: CustomCtrlShortcut) => void) => controller.startCtrlLearn(cb),
    commitCtrlLearn: () => controller.commitCtrlLearn(),
    cancelCtrlLearn: () => controller.cancelCtrlLearn(),
    hitTestKey: (clientX: number, clientY: number) => controller.hitTestKey(clientX, clientY),
    simulateNoteOn: (midi: number, velocity?: number) => controller.simulateNoteOn(midi, velocity),
    simulateNoteOff: (midi: number) => controller.simulateNoteOff(midi),
    simulateSustain: (pressed: boolean) => controller.simulateSustain(pressed),
    simulateToggleCtrlChord: () => controller.simulateToggleCtrlChord(),
    simulateExpectedChord: () => controller.simulateExpectedChord(),
    releaseAllSimulatedNotes: () => controller.releaseAllSimulatedNotes(),
  }
}
