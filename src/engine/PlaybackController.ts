import type {
  CustomCtrlShortcut,
  HandTrack,
  MacroActionId,
  MacroConfig,
  MidiEventLog,
  ParsedMidiEvent,
  PlaybackRate,
  PlaybackSnapshot,
  SongData,
  SongNote,
  ThemeMode,
} from '../types/midi'
import { AudioPreviewEngine } from './AudioPreviewEngine'
import { Clock } from './Clock'
import {
  MacroEngine,
  cloneMacroConfig,
  countCustomCtrlInputs,
  isValidCustomCtrl,
  normalizeCustomCtrl,
} from './MacroEngine'
import { createDemoSong, parseMidiFile } from './MidiFileLoader'
import { MidiInputService } from './MidiInputService'
import { PianoCanvasRenderer } from './PianoCanvasRenderer'
import { WaitModeController } from './WaitModeController'

export type SnapshotListener = (snapshot: PlaybackSnapshot) => void

const SNAPSHOT_THROTTLE_MS = 50 // ~20Hz to keep Vue reactivity lightweight

export class PlaybackController {
  private clock = new Clock()
  private midiService = new MidiInputService()
  private macroEngine: MacroEngine
  private waitMode = new WaitModeController()
  private audio = new AudioPreviewEngine()
  private renderer: PianoCanvasRenderer | null = null

  private song: SongData
  private activeNotes: SongNote[] = []
  private pressedNotes = new Map<number, HandTrack>()
  private theme: ThemeMode = 'dark'
  private rafId: number | null = null
  private lastEmitMs = 0
  private midiLearnActionId: MacroActionId | null = null
  private midiLearnCallback: ((actionId: MacroActionId, midi: number) => void) | null = null
  private ctrlLearnActive = false
  private ctrlLearnHeldMidis = new Set<number>()
  private ctrlLearnSustainHeld = false
  private ctrlLearnPeak: CustomCtrlShortcut = { requireSustain: false, midis: [] }
  private ctrlLearnCallback: ((shortcut: CustomCtrlShortcut) => void) | null = null
  private onSnapshot: SnapshotListener
  private onConfigChange?: (config: MacroConfig) => void

  constructor(
    initialMacroConfig: MacroConfig,
    initialTheme: ThemeMode,
    onSnapshot: SnapshotListener,
    onConfigChange?: (config: MacroConfig) => void,
  ) {
    this.macroEngine = new MacroEngine(initialMacroConfig)
    this.theme = initialTheme
    this.onSnapshot = onSnapshot
    this.onConfigChange = onConfigChange
    this.song = createDemoSong()
    this.rebuildActiveNotes()
    this.clock.setDuration(this.song.duration)
    // Start paused at opening chord (t = 0) so Wait Mode & falling bars match Paper 0.1
    this.clock.playing = false

    this.midiService.onEvent((event, log) => {
      this.handleMidiEvent(event, log)
    })
    this.midiService.onStateChange(() => {
      this.emitSnapshot(true)
    })
  }

  public mountCanvas(canvas: HTMLCanvasElement): void {
    this.renderer?.dispose()
    this.renderer = new PianoCanvasRenderer(canvas)
    void this.midiService.initialize()

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange)
    }

    this.startLoop()
    this.emitSnapshot(true)
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    }
    this.audio.stopAll()
    this.midiService.dispose()
    this.renderer?.dispose()
    this.renderer = null
  }

  public setTheme(theme: ThemeMode): void {
    this.theme = theme
    this.emitSnapshot(true)
  }

  public togglePlayPause(): void {
    this.ensureAudioAnchored()
    if (this.clock.songTime >= this.clock.duration && this.clock.duration > 0) {
      this.clock.seekTo(0)
      this.waitMode.syncToTime(0)
    }
    this.clock.setPlaying(!this.clock.playing)
    this.emitSnapshot(true)
  }

  public setClockEnabled(enabled: boolean): void {
    this.ensureAudioAnchored()
    this.clock.setEnabled(enabled)
    this.emitSnapshot(true)
  }

  public setWaitModeEnabled(enabled: boolean): void {
    this.waitMode.setEnabled(enabled)
    if (enabled) {
      this.waitMode.syncToTime(this.clock.songTime)
    }
    this.emitSnapshot(true)
  }

  public setPlaybackRate(rate: PlaybackRate): void {
    this.clock.setPlaybackRate(rate)
    this.emitSnapshot(true)
  }

  public setAudioPreviewEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled)
    if (enabled) {
      const ctx = this.audio.ensureContext()
      if (ctx) this.clock.attachAudioContext(ctx)
    }
    this.emitSnapshot(true)
  }

  public seekTo(seconds: number): void {
    const target = this.clock.seekTo(seconds)
    this.waitMode.syncToTime(target)
    this.emitSnapshot(true)
  }

  public seekBy(deltaSeconds: number): void {
    const target = this.clock.seekBy(deltaSeconds)
    this.waitMode.syncToTime(target)
    this.emitSnapshot(true)
  }

  public toggleHandTrack(hand: HandTrack): void {
    const tracksForHand = this.song.tracks.filter((t) => t.hand === hand)
    const anyEnabled = tracksForHand.some((t) => t.enabled)
    for (const track of tracksForHand) {
      track.enabled = !anyEnabled
    }
    this.rebuildActiveNotes()
    this.waitMode.syncToTime(this.clock.songTime)
    this.emitSnapshot(true)
  }

  public async loadMidiFile(file: File): Promise<void> {
    const parsed = await parseMidiFile(file)
    this.song = parsed
    this.rebuildActiveNotes()
    this.clock.setDuration(parsed.duration)
    this.clock.seekTo(0)
    this.clock.setPlaying(false)
    this.waitMode.syncToTime(0)
    this.emitSnapshot(true)
  }

  public loadDemoSong(): void {
    this.song = createDemoSong()
    this.rebuildActiveNotes()
    this.clock.setDuration(this.song.duration)
    this.clock.seekTo(0)
    this.clock.setPlaying(false)
    this.waitMode.syncToTime(0)
    this.emitSnapshot(true)
  }

  public getSongNotes(): readonly SongNote[] {
    return this.song.notes
  }

  public selectMidiDevice(id: string | null): void {
    this.midiService.selectDevice(id)
  }

  public clearMidiLogs(): void {
    this.midiService.clearLogs()
  }

  public updateMacroConfig(config: MacroConfig): void {
    const clean = cloneMacroConfig(config)
    this.macroEngine.setConfig(clean)
    this.onConfigChange?.(clean)
    this.emitSnapshot(true)
  }

  public startMidiLearn(
    actionId: MacroActionId,
    onCaptured: (actionId: MacroActionId, midi: number) => void,
  ): void {
    this.cancelCtrlLearn()
    this.midiLearnActionId = actionId
    this.midiLearnCallback = onCaptured
    this.emitSnapshot(true)
  }

  public cancelMidiLearn(): void {
    this.midiLearnActionId = null
    this.midiLearnCallback = null
    this.emitSnapshot(true)
  }

  public startCtrlLearn(onCaptured: (shortcut: CustomCtrlShortcut) => void): void {
    this.cancelMidiLearn()
    this.ctrlLearnActive = true
    this.ctrlLearnHeldMidis.clear()
    this.ctrlLearnSustainHeld = this.midiService.sustainPressed
    this.ctrlLearnPeak = { requireSustain: this.ctrlLearnSustainHeld, midis: [] }
    this.ctrlLearnCallback = onCaptured
    this.emitSnapshot(true)
  }

  public commitCtrlLearn(): void {
    if (!this.ctrlLearnActive) return
    const candidate = normalizeCustomCtrl(this.ctrlLearnPeak)
    if (!isValidCustomCtrl(candidate)) return
    const cb = this.ctrlLearnCallback
    this.resetCtrlLearnState()
    cb?.(candidate)
    this.emitSnapshot(true)
  }

  public cancelCtrlLearn(): void {
    if (!this.ctrlLearnActive) return
    this.resetCtrlLearnState()
    this.emitSnapshot(true)
  }

  private resetCtrlLearnState(): void {
    this.ctrlLearnActive = false
    this.ctrlLearnHeldMidis.clear()
    this.ctrlLearnSustainHeld = false
    this.ctrlLearnPeak = { requireSustain: false, midis: [] }
    this.ctrlLearnCallback = null
  }

  public hitTestKey(clientX: number, clientY: number): number | null {
    return this.renderer?.hitTestKey(clientX, clientY) ?? null
  }

  public simulateNoteOn(midi: number, velocity = 86): void {
    this.ensureAudioAnchored()
    this.midiService.injectSimulatedMessage([0x90, midi & 0x7f, velocity & 0x7f])
  }

  public simulateNoteOff(midi: number): void {
    this.midiService.injectSimulatedMessage([0x80, midi & 0x7f, 0])
  }

  public simulateSustain(pressed: boolean): void {
    this.midiService.injectSimulatedMessage([0xb0, 64, pressed ? 127 : 0])
  }

  public simulateToggleCtrlChord(): void {
    const cfg = this.macroEngine.getConfig()
    const active = this.macroEngine.ctrlActive
    if (cfg.modifierMode === 'custom' && isValidCustomCtrl(cfg.customCtrl)) {
      if (active) {
        for (const midi of cfg.customCtrl.midis) {
          this.simulateNoteOff(midi)
        }
        if (cfg.customCtrl.requireSustain) {
          this.simulateSustain(false)
        }
      } else {
        if (cfg.customCtrl.requireSustain) {
          this.simulateSustain(true)
        }
        for (const midi of cfg.customCtrl.midis) {
          this.simulateNoteOn(midi, 96)
        }
      }
      return
    }

    if (active) {
      this.simulateNoteOff(21)
      this.simulateNoteOff(22)
    } else {
      this.simulateNoteOn(21, 96)
      this.simulateNoteOn(22, 96)
    }
  }

  public simulateExpectedChord(): void {
    const expected =
      this.waitMode.getExpectedMidis().length > 0
        ? this.waitMode.getExpectedMidis()
        : (this.waitMode.getCurrentStep()?.requiredMidis ?? [])
    if (expected.length === 0) return
    for (const midi of expected) {
      this.simulateNoteOn(midi, 88)
    }
    this.clock.setPlaying(true)
    this.emitSnapshot(true)
    // Release emulated notes cleanly on next animation step via timestamped state? No setTimeout for clock;
    // keep manual release or release on next tap button in emulator.
  }

  public releaseAllSimulatedNotes(): void {
    for (const midi of Array.from(this.pressedNotes.keys())) {
      this.simulateNoteOff(midi)
    }
  }

  private ensureAudioAnchored(): void {
    if (this.audio.enabled) {
      const ctx = this.audio.ensureContext()
      if (ctx) this.clock.attachAudioContext(ctx)
    }
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clock.onVisibilityHidden()
    } else {
      this.clock.resetAnchor()
    }
  }

  private rebuildActiveNotes(): void {
    const enabledTracks = new Set(this.song.tracks.filter((t) => t.enabled).map((t) => t.index))
    this.activeNotes = this.song.notes.filter((n) => enabledTracks.has(n.trackIndex))
    this.waitMode.setNotes(this.activeNotes)
  }

  private handleMidiEvent(event: ParsedMidiEvent, _log: MidiEventLog): void {
    // Custom CTRL multi-input MIDI Learn capture (2+ keys, or Sustain + 1+ key)
    if (this.ctrlLearnActive) {
      if (event.kind === 'noteon') {
        this.ctrlLearnHeldMidis.add(event.midi)
        this.updateCtrlLearnPeak()
        this.emitSnapshot(true)
        return
      }
      if (event.kind === 'noteoff') {
        this.ctrlLearnHeldMidis.delete(event.midi)
        if (
          this.ctrlLearnHeldMidis.size === 0 &&
          !this.ctrlLearnSustainHeld &&
          isValidCustomCtrl(this.ctrlLearnPeak)
        ) {
          this.commitCtrlLearn()
          return
        }
        this.emitSnapshot(true)
        return
      }
      if (event.kind === 'cc' && event.controller === 64) {
        this.ctrlLearnSustainHeld = event.value >= 64
        if (this.ctrlLearnSustainHeld) {
          this.updateCtrlLearnPeak()
        } else if (
          this.ctrlLearnHeldMidis.size === 0 &&
          isValidCustomCtrl(this.ctrlLearnPeak)
        ) {
          this.commitCtrlLearn()
          return
        }
        this.emitSnapshot(true)
        return
      }
      return
    }

    if (event.kind === 'noteon') {
      // Intercept during MIDI Learn capture
      if (this.midiLearnActionId) {
        const actionId = this.midiLearnActionId
        const cb = this.midiLearnCallback
        this.midiLearnActionId = null
        this.midiLearnCallback = null
        cb?.(actionId, event.midi)
        this.emitSnapshot(true)
        return
      }

      const macroRes = this.macroEngine.processNoteOn(
        event.midi,
        this.clock.songTime,
        this.activeNotes,
      )

      if (macroRes.triggeredAction) {
        this.executeMacroAction(macroRes.triggeredAction)
      }

      if (macroRes.consumed) {
        this.emitSnapshot(true)
        return
      }

      if (!this.clock.playing && this.clock.songTime === 0 && this.clock.enabled) {
        this.clock.setPlaying(true)
        this.waitMode.evaluate(this.clock.songTime)
      }

      const hand: HandTrack = event.midi < 60 ? 'left' : 'right'
      this.pressedNotes.set(event.midi, hand)
      this.waitMode.onNoteOn(event.midi)
      this.audio.noteOn(event.midi, event.velocity)
      this.emitSnapshot(true)
      return
    }

    if (event.kind === 'noteoff') {
      const macroRes = this.macroEngine.processNoteOff(event.midi)
      this.pressedNotes.delete(event.midi)
      this.waitMode.onNoteOff(event.midi)
      this.audio.noteOff(event.midi)
      if (macroRes.consumed || macroRes.ctrlActiveChanged) {
        this.emitSnapshot(true)
        return
      }
      this.emitSnapshot(true)
      return
    }

    if (event.kind === 'cc' && event.controller === 64) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
      this.macroEngine.processSustain(
        event.value >= 64,
        nowMs,
        this.clock.songTime,
        this.activeNotes,
      )
      this.emitSnapshot(true)
    }
  }

  private updateCtrlLearnPeak(): void {
    const current: CustomCtrlShortcut = normalizeCustomCtrl({
      requireSustain: this.ctrlLearnSustainHeld,
      midis: Array.from(this.ctrlLearnHeldMidis),
    })
    if (countCustomCtrlInputs(current) >= countCustomCtrlInputs(this.ctrlLearnPeak)) {
      this.ctrlLearnPeak = current
    }
  }

  private executeMacroAction(action: MacroActionId): void {
    switch (action) {
      case 'togglePlayPause':
        this.togglePlayPause()
        break
      case 'seekBack5':
        this.seekBy(-5)
        break
      case 'seekBack10':
        this.seekBy(-10)
        break
      case 'seekForward5':
        this.seekBy(5)
        break
      case 'seekForward10':
        this.seekBy(10)
        break
      case 'speed_0_5':
        this.setPlaybackRate(0.5)
        break
      case 'speed_0_75':
        this.setPlaybackRate(0.75)
        break
      case 'speed_1_0':
        this.setPlaybackRate(1)
        break
      case 'speed_1_5':
        this.setPlaybackRate(1.5)
        break
    }
  }

  private startLoop(): void {
    const frame = () => {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()

      const lockedTime = this.clock.playing ? this.waitMode.evaluate(this.clock.songTime) : null
      if (lockedTime !== null) {
        this.clock.songTime = lockedTime
      }
      this.clock.tick(undefined, lockedTime !== null)

      this.renderer?.render({
        theme: this.theme,
        songTime: this.clock.songTime,
        notes: this.activeNotes,
        pressedNotes: this.pressedNotes,
        expectedMidis: this.waitMode.getExpectedMidis(),
        matchedMidis: new Set(this.waitMode.getMatchedMidis()),
        lastWrongMidi: this.waitMode.lastWrongMidi,
        ctrlActive: this.macroEngine.ctrlActive,
        macroConfig: this.macroEngine.getConfig(),
      })

      if (nowMs - this.lastEmitMs >= SNAPSHOT_THROTTLE_MS) {
        this.emitSnapshot(false)
      }

      this.rafId = requestAnimationFrame(frame)
    }

    this.rafId = requestAnimationFrame(frame)
  }

  private emitSnapshot(force: boolean): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (!force && nowMs - this.lastEmitMs < SNAPSHOT_THROTTLE_MS) return
    this.lastEmitMs = nowMs

    const leftEnabled = this.song.tracks.some((t) => t.hand === 'left' && t.enabled)
    const rightEnabled = this.song.tracks.some((t) => t.hand === 'right' && t.enabled)

    this.onSnapshot({
      midiSupported: this.midiService.isSupported,
      midiAccessError: this.midiService.accessError,
      devices: [...this.midiService.devices],
      selectedDeviceId: this.midiService.selectedDeviceId,
      selectedDeviceName: this.midiService.getSelectedDeviceName(),
      sustainPressed: this.midiService.sustainPressed,
      sustainValue: this.midiService.sustainValue,
      lastMidiEvent: this.midiService.logs[0] ?? null,
      midiLogs: [...this.midiService.logs],

      songName: this.song.name,
      bpm: this.song.bpm,
      duration: this.song.duration,
      noteCount: this.song.noteCount,
      isDemoSong: this.song.isDemo,
      tracks: this.song.tracks.map((t) => ({ ...t })),
      leftHandEnabled: leftEnabled,
      rightHandEnabled: rightEnabled,

      playing: this.clock.playing,
      clockEnabled: this.clock.enabled,
      waitModeEnabled: this.waitMode.enabled,
      waitingForInput: this.waitMode.waitingForInput,
      expectedMidis: this.waitMode.getExpectedMidis(),
      matchedMidis: this.waitMode.getMatchedMidis(),
      songTime: this.clock.songTime,
      playbackRate: this.clock.playbackRate,
      audioPreviewEnabled: this.audio.enabled,

      ctrlActive: this.macroEngine.ctrlActive,
      ctrlConflictBlocked: this.macroEngine.conflictBlocked,
      macroConfig: this.macroEngine.getConfig(),
      midiLearnActionId: this.midiLearnActionId,
      ctrlLearnActive: this.ctrlLearnActive,
      ctrlLearnPreview: normalizeCustomCtrl(this.ctrlLearnPeak),
    })
  }
}
