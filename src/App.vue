<template>
  <div class="flex flex-col w-full h-screen overflow-hidden bg-[var(--ps-bg)]">
    <TopBar
      :theme="theme"
      :midi-supported="snapshot.midiSupported"
      :devices="snapshot.devices"
      :selected-device-id="snapshot.selectedDeviceId"
      :selected-device-name="snapshot.selectedDeviceName"
      :sustain-pressed="snapshot.sustainPressed"
      :sustain-value="snapshot.sustainValue"
      :song-name="snapshot.songName"
      :bpm="snapshot.bpm"
      :note-count="snapshot.noteCount"
      :is-demo-song="snapshot.isDemoSong"
      :left-hand-enabled="snapshot.leftHandEnabled"
      :right-hand-enabled="snapshot.rightHandEnabled"
      :ctrl-active="snapshot.ctrlActive"
      :macros-open="macrosOpen"
      :debug-open="debugOpen"
      :audio-enabled="snapshot.audioPreviewEnabled"
      @set-theme="setTheme"
      @select-device="engine.selectMidiDevice"
      @toggle-hand="engine.toggleHandTrack"
      @load-file="engine.loadMidiFile"
      @load-demo="engine.loadDemoSong"
      @open-macros="macrosOpen = true"
      @toggle-debug="debugOpen = !debugOpen"
      @toggle-audio="engine.setAudioPreviewEnabled(!snapshot.audioPreviewEnabled)"
    />

    <TimelineEngineBar
      :playing="snapshot.playing"
      :song-time="snapshot.songTime"
      :duration="snapshot.duration"
      :clock-enabled="snapshot.clockEnabled"
      :wait-mode-enabled="snapshot.waitModeEnabled"
      :playback-rate="snapshot.playbackRate"
      @toggle-play="engine.togglePlayPause"
      @seek-to="engine.seekTo"
      @update:clock-enabled="engine.setClockEnabled"
      @update:wait-mode-enabled="engine.setWaitModeEnabled"
      @update:playback-rate="engine.setPlaybackRate"
    />

    <PianoStage
      :snapshot="snapshot"
      @canvas-ready="engine.mountCanvas"
      @drop-midi="engine.loadMidiFile"
      @pointer-note-on="engine.simulateNoteOn"
      @pointer-note-off="engine.simulateNoteOff"
      @hit-test="handleHitTest"
      @toggle-play="engine.togglePlayPause"
      @toggle-audio="engine.setAudioPreviewEnabled(!snapshot.audioPreviewEnabled)"
    />

    <MacroSettingsModal
      :open="macrosOpen"
      :config="snapshot.macroConfig"
      :song-notes="engine.getSongNotes()"
      :midi-learn-action-id="snapshot.midiLearnActionId"
      :ctrl-learn-active="snapshot.ctrlLearnActive"
      :ctrl-learn-preview="snapshot.ctrlLearnPreview"
      @close="macrosOpen = false"
      @save="engine.updateMacroConfig"
      @start-learn="engine.startMidiLearn"
      @cancel-learn="engine.cancelMidiLearn"
      @start-ctrl-learn="engine.startCtrlLearn"
      @commit-ctrl-learn="engine.commitCtrlLearn"
      @cancel-ctrl-learn="engine.cancelCtrlLearn"
    />

    <MidiDebugDrawer
      :open="debugOpen"
      :device-name="snapshot.selectedDeviceName"
      :ctrl-active="snapshot.ctrlActive"
      :ctrl-shortcut-label="ctrlShortcutLabel"
      :sustain-pressed="snapshot.sustainPressed"
      :logs="snapshot.midiLogs"
      @close="debugOpen = false"
      @clear="engine.clearMidiLogs"
      @toggle-ctrl="engine.simulateToggleCtrlChord"
      @toggle-sustain="engine.simulateSustain(!snapshot.sustainPressed)"
      @play-expected="engine.simulateExpectedChord"
      @release-all="engine.releaseAllSimulatedNotes"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import MidiDebugDrawer from './components/debug/MidiDebugDrawer.vue'
import TimelineEngineBar from './components/layout/TimelineEngineBar.vue'
import TopBar from './components/layout/TopBar.vue'
import MacroSettingsModal from './components/modals/MacroSettingsModal.vue'
import PianoStage from './components/stage/PianoStage.vue'
import { usePianoEngine } from './composables/usePianoEngine'
import { useTheme } from './composables/useTheme'
import { formatCustomCtrlLabel } from './engine/MacroEngine'

const { theme, setTheme } = useTheme()
const engine = usePianoEngine(theme)
const { snapshot } = engine

const macrosOpen = ref(false)
const debugOpen = ref(false)

const ctrlShortcutLabel = computed(() => {
  const cfg = snapshot.value.macroConfig
  if (cfg.modifierMode === 'custom') return formatCustomCtrlLabel(cfg.customCtrl)
  if (cfg.modifierMode === 'sustain_double_tap') return 'Sustain 2x'
  return 'A0+A#0'
})

function handleHitTest(payload: {
  clientX: number
  clientY: number
  cb: (midi: number | null) => void
}): void {
  payload.cb(engine.hitTestKey(payload.clientX, payload.clientY))
}
</script>
