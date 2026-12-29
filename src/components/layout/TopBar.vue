<template>
  <header class="topbar">
    <div class="flex items-center gap-2.5 shrink-0">
      <div class="flex items-center gap-2 shrink-0">
        <svg width="24" height="24" viewBox="0 0 26 26" fill="none" aria-hidden="true">
          <rect
            x="1"
            y="1"
            width="24"
            height="24"
            rx="4"
            fill="var(--ps-bg)"
            stroke="var(--ps-border)"
            stroke-width="1.2"
          />
          <rect x="5" y="7" width="3.5" height="12" rx="0.8" fill="var(--ps-text)" />
          <rect x="10" y="7" width="3.5" height="12" rx="0.8" fill="var(--ps-text)" />
          <rect x="15" y="7" width="3.5" height="12" rx="0.8" fill="var(--ps-text)" />
          <rect x="7.5" y="7" width="2.8" height="7" rx="0.6" fill="var(--ps-red)" />
          <rect x="12.5" y="7" width="2.8" height="7" rx="0.6" fill="var(--ps-blue)" />
        </svg>
        <span class="font-[var(--font-display)] text-[16px] font-bold tracking-[-0.02em] text-[var(--ps-text)]">
          PianoSense
        </span>
      </div>

      <span class="divider" />

      <div v-if="devices.length > 0" class="flex items-center gap-2 shrink-0">
        <AppStatusLed
          :label="selectedDeviceName || 'MIDI'"
          meta="USB"
          accent="blue"
        />
        <select
          v-if="devices.length > 1"
          class="midi-select"
          :value="selectedDeviceId ?? ''"
          aria-label="Selecionar dispositivo MIDI"
          @change="onSelectDevice"
        >
          <option v-for="device in devices" :key="device.id" :value="device.id">
            {{ device.name }}
          </option>
        </select>
      </div>
      <AppStatusLed
        v-else
        :label="midiSupported ? 'Sem MIDI' : 'Sem Web MIDI'"
        :meta="midiSupported ? 'Emulador' : 'Chrome/Edge'"
        :accent="midiSupported ? 'neutral' : 'red'"
      />

      <AppStatusLed
        label="CC 64"
        :meta="sustainPressed ? `ON (${sustainValue})` : 'Sustain'"
        :accent="sustainPressed ? 'blue' : 'neutral'"
      />
    </div>

    <div class="flex items-center gap-2.5 min-w-0 justify-center overflow-hidden">
      <div class="flex items-center gap-2 min-w-0">
        <span class="truncate max-w-[180px] text-[13px] font-semibold text-[var(--ps-text)]">
          {{ songName }}
        </span>
        <span class="font-[var(--font-mono)] text-[11px] font-medium text-[var(--ps-muted)] whitespace-nowrap shrink-0">
          {{ bpm }} BPM · {{ noteCount }} notas
        </span>
      </div>

      <span class="divider h-[18px]" />

      <div class="flex items-center gap-0.5 shrink-0" role="group" aria-label="Trilhas de mãos">
        <AppButton
          label="ME"
          variant="console"
          size="sm"
          :active="leftHandEnabled"
          active-tone="blue"
          title="Alternar Mão Esquerda (ME)"
          @click="emit('toggle-hand', 'left')"
        />
        <AppButton
          label="MD"
          variant="console"
          size="sm"
          :active="rightHandEnabled"
          active-tone="red"
          title="Alternar Mão Direita (MD)"
          @click="emit('toggle-hand', 'right')"
        />
      </div>

      <span class="divider h-[18px]" />

      <input
        ref="fileInputRef"
        type="file"
        accept=".mid,.midi,audio/midi"
        class="hidden"
        @change="onFilePicked"
      />
      <AppButton
        label="Abrir .mid"
        variant="secondary"
        size="sm"
        icon="upload_file"
        @click="openFilePicker"
      />
      <AppButton
        v-if="!isDemoSong"
        label="Demo"
        variant="ghost"
        size="sm"
        @click="emit('load-demo')"
      />
    </div>

    <div class="flex items-center gap-1 shrink-0">
      <AppButton
        label="Macros & CTRL"
        variant="console"
        size="sm"
        icon="keyboard"
        :active="ctrlActive || macrosOpen"
        active-tone="red"
        @click="emit('open-macros')"
      />
      <AppButton
        label="Debug"
        variant="ghost"
        size="sm"
        icon="terminal"
        :active="debugOpen"
        @click="emit('toggle-debug')"
      />
      <AppButton
        :label="audioEnabled ? 'Som: On' : 'Som: Off'"
        variant="ghost"
        size="sm"
        :icon="audioEnabled ? 'volume_up' : 'volume_off'"
        title="Mutar / Desmutar som (M)"
        @click="emit('toggle-audio')"
      />

      <span class="divider" />

      <div class="theme-switch" role="group" aria-label="Tema da interface">
        <button
          type="button"
          class="theme-btn"
          :class="{ 'is-active': theme === 'dark' }"
          title="Tema escuro"
          aria-label="Tema escuro"
          @click="emit('set-theme', 'dark')"
        >
          <MaterialIcon name="dark_mode" :size="14" />
        </button>
        <button
          type="button"
          class="theme-btn"
          :class="{ 'is-active': theme === 'light' }"
          title="Tema claro"
          aria-label="Tema claro"
          @click="emit('set-theme', 'light')"
        >
          <MaterialIcon name="light_mode" :size="14" />
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { HandTrack, MidiDeviceInfo, ThemeMode } from '../../types/midi'
import AppButton from '../ui/AppButton.vue'
import AppStatusLed from '../ui/AppStatusLed.vue'
import MaterialIcon from '../ui/MaterialIcon.vue'

defineProps<{
  theme: ThemeMode
  midiSupported: boolean
  devices: MidiDeviceInfo[]
  selectedDeviceId: string | null
  selectedDeviceName: string | null
  sustainPressed: boolean
  sustainValue: number
  songName: string
  bpm: number
  noteCount: number
  isDemoSong: boolean
  leftHandEnabled: boolean
  rightHandEnabled: boolean
  ctrlActive: boolean
  macrosOpen: boolean
  debugOpen: boolean
  audioEnabled: boolean
}>()

const emit = defineEmits<{
  (e: 'set-theme', theme: ThemeMode): void
  (e: 'select-device', id: string | null): void
  (e: 'toggle-hand', hand: HandTrack): void
  (e: 'load-file', file: File): void
  (e: 'load-demo'): void
  (e: 'open-macros'): void
  (e: 'toggle-debug'): void
  (e: 'toggle-audio'): void
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)

function openFilePicker(): void {
  fileInputRef.value?.click()
}

function onFilePicked(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    emit('load-file', file)
    input.value = ''
  }
}

function onSelectDevice(event: Event): void {
  const select = event.target as HTMLSelectElement
  emit('select-device', select.value || null)
}
</script>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  height: 58px;
  padding: 0 20px;
  background-color: var(--ps-surface);
  border-bottom: 1px solid var(--ps-border);
  flex-shrink: 0;
}

.divider {
  display: block;
  width: 1px;
  height: 20px;
  background-color: var(--ps-border);
  flex-shrink: 0;
}

.midi-select {
  height: 30px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid var(--ps-border);
  background-color: var(--ps-elevated);
  color: var(--ps-text);
  font-family: var(--font-sans);
  font-size: 12px;
}

.theme-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 4px;
  background-color: var(--ps-bg);
}

.theme-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 26px;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: var(--ps-muted);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.theme-btn:hover {
  color: var(--ps-text);
}

.theme-btn.is-active {
  background-color: var(--ps-elevated);
  color: var(--ps-text);
}
</style>
