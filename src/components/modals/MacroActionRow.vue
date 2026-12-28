<template>
  <div class="macro-row" :class="{ 'is-striped': striped, 'is-listening': listening }">
    <div class="flex flex-col gap-0.5 w-[196px] shrink-0">
      <span class="text-[13px] font-medium text-[var(--ps-text)]">{{ label }}</span>
      <span
        v-if="warning"
        class="text-[11px] leading-[14px]"
        :class="warning.severity === 'error' ? 'text-[var(--ps-red-text)]' : 'text-amber-400'"
      >
        {{ warning.message }}
      </span>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <select
        v-if="!listening"
        class="note-select"
        :value="assignedMidi ?? ''"
        :aria-label="`Tecla para ${label}`"
        @change="onSelectChange"
      >
        <option value="">Não mapeada</option>
        <option v-for="opt in noteOptions" :key="opt.midi" :value="opt.midi">
          {{ opt.label }}
        </option>
      </select>
      <div v-else class="listening-pill">
        Toque uma tecla...
      </div>
    </div>

    <div class="flex items-center justify-end gap-1.5 w-[148px] shrink-0">
      <AppButton
        :label="listening ? 'Ouvindo...' : 'Mapear'"
        :variant="listening ? 'primary' : 'console'"
        size="sm"
        :active="listening"
        @click="listening ? emit('cancel-learn') : emit('start-learn')"
      />
      <AppButton
        label="Limpar"
        variant="ghost"
        size="sm"
        :disabled="assignedMidi === null && !listening"
        @click="emit('clear')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MacroWarning } from '../../types/midi'
import AppButton from '../ui/AppButton.vue'

defineProps<{
  label: string
  assignedMidi: number | null
  noteOptions: { midi: number; label: string }[]
  listening: boolean
  striped?: boolean
  warning?: MacroWarning | null
}>()

const emit = defineEmits<{
  (e: 'start-learn'): void
  (e: 'cancel-learn'): void
  (e: 'clear'): void
  (e: 'change-midi', midi: number | null): void
}>()

function onSelectChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  emit('change-midi', value === '' ? null : Number(value))
}
</script>

<style scoped>
.macro-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 46px;
  padding: 6px 16px;
  border-bottom: 1px solid var(--ps-border-subtle);
}

.macro-row:last-child {
  border-bottom: none;
}

.macro-row.is-striped {
  background-color: var(--ps-row-stripe);
}

.macro-row.is-listening {
  background-color: var(--ps-red-tint);
}

.note-select {
  width: 148px;
  height: 28px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid var(--ps-border);
  background-color: var(--ps-bg);
  color: var(--ps-blue-text);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
}

.listening-pill {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 148px;
  height: 28px;
  border-radius: 4px;
  background-color: var(--ps-red-tint);
  color: var(--ps-red-text);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
}
</style>
