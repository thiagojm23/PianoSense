<template>
  <main
    class="stage-root"
    @dragover.prevent="isDragging = true"
    @dragleave.prevent="isDragging = false"
    @drop.prevent="onDrop"
  >
    <HudOverlay
      :ctrl-active="snapshot.ctrlActive"
      :ctrl-conflict-blocked="snapshot.ctrlConflictBlocked"
      :modifier-mode="snapshot.macroConfig.modifierMode"
      :custom-ctrl="snapshot.macroConfig.customCtrl"
      :waiting-for-input="snapshot.waitingForInput"
      :expected-midis="snapshot.expectedMidis"
      :playing="snapshot.playing"
      :song-time="snapshot.songTime"
      :last-midi-event="snapshot.lastMidiEvent"
    />

    <canvas
      ref="canvasRef"
      class="stage-canvas"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="onPointerUp"
    />

    <div v-if="isDragging" class="drop-overlay">
      <MaterialIcon name="upload_file" :size="36" />
      <p class="m-0 font-[var(--font-display)] text-lg font-bold">
        Solte o arquivo .mid para carregar
      </p>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { PlaybackSnapshot } from '../../types/midi'
import MaterialIcon from '../ui/MaterialIcon.vue'
import HudOverlay from './HudOverlay.vue'

defineProps<{
  snapshot: PlaybackSnapshot
}>()

const emit = defineEmits<{
  (e: 'canvas-ready', canvas: HTMLCanvasElement): void
  (e: 'drop-midi', file: File): void
  (e: 'pointer-note-on', midi: number): void
  (e: 'pointer-note-off', midi: number): void
  (e: 'hit-test', payload: { clientX: number; clientY: number; cb: (midi: number | null) => void }): void
  (e: 'toggle-play'): void
  (e: 'toggle-audio'): void
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const isDragging = ref(false)
let activePointerMidi: number | null = null

// Computer keyboard quick mapping for testing without physical Yamaha P-145
const KEYBOARD_MIDI_MAP: Record<string, number> = {
  z: 60, // C4
  s: 61, // C#4
  x: 62, // D4
  d: 63, // D#4
  c: 64, // E4
  v: 65, // F4
  g: 66, // F#4
  b: 67, // G4
  h: 68, // G#4
  n: 69, // A4
  j: 70, // A#4
  ',': 71, // B4 (M reserved for mute/unmute shortcut)
  q: 48, // C3
  w: 50, // D3
  e: 52, // E3
  r: 55, // G3
  t: 56, // G#3
}
const heldComputerKeys = new Set<string>()

function resolveKey(clientX: number, clientY: number): number | null {
  let result: number | null = null
  emit('hit-test', {
    clientX,
    clientY,
    cb: (midi) => {
      result = midi
    },
  })
  return result
}

function onPointerDown(event: PointerEvent): void {
  const midi = resolveKey(event.clientX, event.clientY)
  if (midi === null) return
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  activePointerMidi = midi
  emit('pointer-note-on', midi)
}

function onPointerMove(event: PointerEvent): void {
  if (activePointerMidi === null) return
  const midi = resolveKey(event.clientX, event.clientY)
  if (midi === activePointerMidi) return
  emit('pointer-note-off', activePointerMidi)
  activePointerMidi = midi
  if (midi !== null) {
    emit('pointer-note-on', midi)
  }
}

function onPointerUp(): void {
  if (activePointerMidi !== null) {
    emit('pointer-note-off', activePointerMidi)
    activePointerMidi = null
  }
}

function onDrop(event: DragEvent): void {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (!file) return
  if (file.name.toLowerCase().endsWith('.mid') || file.name.toLowerCase().endsWith('.midi')) {
    emit('drop-midi', file)
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}

function onKeyDown(event: KeyboardEvent): void {
  if (isEditableTarget(event.target) || event.repeat) return
  if (event.code === 'Space') {
    event.preventDefault()
    emit('toggle-play')
    return
  }
  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'm') {
    event.preventDefault()
    emit('toggle-audio')
    return
  }
  const midi = KEYBOARD_MIDI_MAP[event.key.toLowerCase()]
  if (midi !== undefined && !heldComputerKeys.has(event.key.toLowerCase())) {
    heldComputerKeys.add(event.key.toLowerCase())
    emit('pointer-note-on', midi)
  }
}

function onKeyUp(event: KeyboardEvent): void {
  const key = event.key.toLowerCase()
  if (!heldComputerKeys.has(key)) return
  heldComputerKeys.delete(key)
  const midi = KEYBOARD_MIDI_MAP[key]
  if (midi !== undefined) {
    emit('pointer-note-off', midi)
  }
}

onMounted(() => {
  if (canvasRef.value) {
    emit('canvas-ready', canvasRef.value)
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
})
</script>

<style scoped>
.stage-root {
  position: relative;
  flex: 1;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  background-color: var(--ps-bg);
}

.stage-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: pointer;
}

.drop-overlay {
  position: absolute;
  inset: 16px;
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-radius: 8px;
  border: 2px dashed var(--ps-blue);
  background-color: rgba(37, 99, 235, 0.14);
  color: var(--ps-text);
  pointer-events: none;
}
</style>
