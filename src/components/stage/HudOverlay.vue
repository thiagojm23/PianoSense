<template>
  <div class="hud-overlay pointer-events-none">
    <div class="flex items-center gap-2.5">
      <AppStatusLed
        v-if="ctrlActive || ctrlConflictBlocked"
        :label="ctrlConflictBlocked ? 'CTRL BLOQUEADO' : 'CTRL ATIVO'"
        :meta="ctrlMeta"
        :accent="ctrlConflictBlocked ? 'blue' : 'red'"
      />
      <AppStatusLed
        v-else-if="!playing && songTime === 0"
        label="Pronto"
        meta="Pressione Espaço ou toque uma tecla para começar"
        accent="blue"
      />
      <Transition name="toast-fade">
        <AppStatusLed
          v-if="toast"
          :key="toast.id"
          :label="toast.message"
          :accent="toast.accent"
        />
      </Transition>
    </div>

    <div class="flex items-center justify-center">
      <AppStatusLed
        v-if="waitingForInput && expectedLabel"
        label="Aguardando acorde"
        :meta="expectedLabel"
        accent="blue"
      />
    </div>

    <div class="flex items-center justify-end">
      <AppStatusLed
        v-if="lastMidiEvent"
        :label="lastMidiEvent.detail"
        :meta="lastMidiEvent.hex"
        :accent="lastMidiEvent.accent === 'red' ? 'red' : lastMidiEvent.accent === 'blue' ? 'blue' : 'neutral'"
      />
      <AppStatusLed
        v-else
        label="Sem eventos MIDI"
        meta="Clique nas teclas ou conecte o P-145"
        accent="neutral"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { midiToNoteName } from '../../engine/pianoLayout'
import type { CtrlModifierMode, MacroToast, MidiEventLog } from '../../types/midi'
import AppStatusLed from '../ui/AppStatusLed.vue'

const props = defineProps<{
  ctrlActive: boolean
  ctrlConflictBlocked: boolean
  modifierMode: CtrlModifierMode
  waitingForInput: boolean
  expectedMidis: number[]
  playing: boolean
  songTime: number
  lastMidiEvent: MidiEventLog | null
  toast: MacroToast | null
}>()

const ctrlMeta = computed(() => {
  if (props.ctrlConflictBlocked) return 'A0 ou A#0 nos próximos 2s da música'
  return props.modifierMode === 'keys_a0_as0'
    ? 'A0 + A#0 · Atalhos ativos'
    : 'Pedal CC 64 · Atalhos ativos'
})

const expectedLabel = computed(() =>
  props.expectedMidis.map((midi) => midiToNoteName(midi)).join(' · '),
)
</script>

<style scoped>
.hud-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 10;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 12px;
  padding: 14px 20px;
}

.toast-fade-enter-active,
.toast-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
