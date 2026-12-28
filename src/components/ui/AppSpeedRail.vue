<template>
  <div class="inline-flex items-center gap-0.5 h-8 shrink-0" role="group" aria-label="Velocidade">
    <button
      v-for="speed in SPEEDS"
      :key="speed"
      type="button"
      class="speed-item"
      :class="{ 'is-active': modelValue === speed }"
      @click="emit('update:modelValue', speed)"
    >
      {{ speed }}x
    </button>
  </div>
</template>

<script setup lang="ts">
import type { PlaybackRate } from '../../types/midi'

const SPEEDS: readonly PlaybackRate[] = [0.5, 0.75, 1, 1.5]

defineProps<{
  modelValue: PlaybackRate
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: PlaybackRate): void
}>()
</script>

<style scoped>
.speed-item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 9px;
  border: none;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 500;
  line-height: 14px;
  color: var(--ps-muted);
  cursor: pointer;
  transition: color 0.14s ease, box-shadow 0.14s ease;
}

.speed-item:hover {
  color: var(--ps-text);
}

.speed-item.is-active {
  color: var(--ps-text);
  font-weight: 700;
  box-shadow: inset 0 -2px 0 var(--ps-red);
}

.speed-item:focus-visible {
  outline: 2px solid var(--ps-blue);
  outline-offset: -2px;
}
</style>
