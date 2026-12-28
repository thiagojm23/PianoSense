<template>
  <section class="engine-bar" aria-label="Linha do tempo e controles do motor">
    <div class="flex items-center gap-3.5 flex-1 max-w-[780px] pr-8">
      <button
        type="button"
        class="play-mini-btn"
        :title="playing ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'"
        :aria-label="playing ? 'Pausar' : 'Reproduzir'"
        @click="emit('toggle-play')"
      >
        <MaterialIcon :name="playing ? 'pause' : 'play_arrow'" :size="16" />
      </button>

      <span class="font-[var(--font-mono)] text-[12px] font-semibold text-[var(--ps-text)] w-[42px] tabular-nums shrink-0">
        {{ formatTime(songTime) }}
      </span>

      <div
        ref="trackRef"
        class="scrubber"
        role="slider"
        tabindex="0"
        aria-label="Posição da música"
        :aria-valuemin="0"
        :aria-valuemax="Math.round(duration)"
        :aria-valuenow="Math.round(songTime)"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @keydown.left.prevent="emit('seek-to', Math.max(0, songTime - 5))"
        @keydown.right.prevent="emit('seek-to', Math.min(duration, songTime + 5))"
      >
        <div class="scrubber__fill" :style="{ width: `${progressPercent}%` }" />
        <div class="scrubber__thumb" :style="{ left: `${progressPercent}%` }" />
      </div>

      <span class="font-[var(--font-mono)] text-[12px] font-medium text-[var(--ps-muted)] w-[42px] tabular-nums shrink-0 text-right">
        {{ formatTime(duration) }}
      </span>
    </div>

    <div class="flex items-center gap-2.5 shrink-0">
      <AppSwitch
        label="CLOCK"
        :model-value="clockEnabled"
        accent="blue"
        @update:model-value="emit('update:clockEnabled', $event)"
      />
      <AppSwitch
        label="ESPERA"
        :model-value="waitModeEnabled"
        accent="blue"
        @update:model-value="emit('update:waitModeEnabled', $event)"
      />
      <span class="block w-px h-5 bg-[var(--ps-border)]" />
      <AppSpeedRail
        :model-value="playbackRate"
        @update:model-value="emit('update:playbackRate', $event)"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PlaybackRate } from '../../types/midi'
import AppSpeedRail from '../ui/AppSpeedRail.vue'
import AppSwitch from '../ui/AppSwitch.vue'
import MaterialIcon from '../ui/MaterialIcon.vue'

const props = defineProps<{
  playing: boolean
  songTime: number
  duration: number
  clockEnabled: boolean
  waitModeEnabled: boolean
  playbackRate: PlaybackRate
}>()

const emit = defineEmits<{
  (e: 'toggle-play'): void
  (e: 'seek-to', seconds: number): void
  (e: 'update:clockEnabled', value: boolean): void
  (e: 'update:waitModeEnabled', value: boolean): void
  (e: 'update:playbackRate', value: PlaybackRate): void
}>()

const trackRef = ref<HTMLDivElement | null>(null)
const dragging = ref(false)

const progressPercent = computed(() => {
  if (props.duration <= 0) return 0
  return Math.max(0, Math.min(100, (props.songTime / props.duration) * 100))
})

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

function seekFromClientX(clientX: number): void {
  const el = trackRef.value
  if (!el || props.duration <= 0) return
  const rect = el.getBoundingClientRect()
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  emit('seek-to', ratio * props.duration)
}

function onPointerDown(event: PointerEvent): void {
  dragging.value = true
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  seekFromClientX(event.clientX)
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging.value) return
  seekFromClientX(event.clientX)
}

function onPointerUp(): void {
  dragging.value = false
}
</script>

<style scoped>
.engine-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 50px;
  padding: 0 20px;
  background-color: var(--ps-surface-sub);
  border-bottom: 1px solid var(--ps-border);
  flex-shrink: 0;
}

.play-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 4px;
  border: none;
  background-color: var(--ps-red);
  color: #ffffff;
  cursor: pointer;
  flex-shrink: 0;
  box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.28);
  transition: filter 0.14s ease;
}

.play-mini-btn:hover {
  filter: brightness(1.08);
}

.scrubber {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  height: 20px;
  cursor: pointer;
}

.scrubber::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  height: 4px;
  border-radius: 2px;
  background-color: var(--ps-track-bg);
}

.scrubber__fill {
  position: absolute;
  left: 0;
  height: 4px;
  border-radius: 2px;
  background-color: var(--ps-red);
}

.scrubber__thumb {
  position: absolute;
  width: 10px;
  height: 14px;
  border-radius: 2px;
  background-color: #ffffff;
  border: 2px solid var(--ps-red);
  transform: translateX(-50%);
}
</style>
