<template>
  <aside v-if="open" class="debug-drawer" aria-label="Painel de Debug MIDI e Emulador">
    <div class="debug-header">
      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full bg-[var(--ps-blue)]" />
        <span class="font-[var(--font-display)] text-[14px] font-bold text-[var(--ps-text)]">
          Debug MIDI
        </span>
      </div>
      <div class="flex items-center gap-2">
        <span class="font-[var(--font-mono)] text-[11px] text-[var(--ps-muted)]">
          {{ deviceName || 'Emulador P-145' }}
        </span>
        <AppButton label="Limpar" variant="ghost" size="sm" @click="emit('clear')" />
        <AppButton label="Fechar" variant="ghost" size="sm" @click="emit('close')" />
      </div>
    </div>

    <div class="emulator-bar">
      <span class="font-[var(--font-mono)] text-[10px] font-semibold tracking-[0.06em] text-[var(--ps-muted)]">
        EMULADOR YAMAHA P-145 (TESTE SEM TECLADO):
      </span>
      <div class="flex flex-wrap items-center gap-1.5">
        <AppButton
          :label="ctrlActive ? 'Soltar CTRL' : `Segurar CTRL (${ctrlShortcutLabel})`"
          variant="console"
          size="sm"
          :active="ctrlActive"
          active-tone="red"
          @click="emit('toggle-ctrl')"
        />
        <AppButton
          :label="sustainPressed ? 'Soltar Sustain' : 'Sustain CC 64'"
          variant="console"
          size="sm"
          :active="sustainPressed"
          active-tone="blue"
          @click="emit('toggle-sustain')"
        />
        <AppButton
          label="Tocar acorde esperado"
          variant="secondary"
          size="sm"
          @click="emit('play-expected')"
        />
        <AppButton
          label="Soltar notas"
          variant="ghost"
          size="sm"
          @click="emit('release-all')"
        />
      </div>
    </div>

    <div class="log-list">
      <div v-if="logs.length === 0" class="py-6 text-center text-[12px] text-[var(--ps-muted)]">
        Nenhum evento MIDI recebido ainda. Clique nas teclas do piano ou use o emulador acima.
      </div>
      <div v-for="entry in logs" :key="entry.id" class="log-row">
        <span class="w-[82px] shrink-0 text-[var(--ps-muted)]">{{ entry.timestampLabel }}</span>
        <span
          class="w-[62px] shrink-0 font-semibold"
          :class="{
            'text-[var(--ps-red-text)]': entry.accent === 'red',
            'text-[var(--ps-blue-text)]': entry.accent === 'blue',
            'text-[var(--ps-muted)]': entry.accent === 'muted',
          }"
        >
          {{ entry.typeLabel }}
        </span>
        <span class="w-[68px] shrink-0 text-[var(--ps-muted)]">{{ entry.hex }}</span>
        <span class="flex-1 text-right font-semibold text-[var(--ps-text)]">{{ entry.detail }}</span>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import type { MidiEventLog } from '../../types/midi'
import AppButton from '../ui/AppButton.vue'

defineProps<{
  open: boolean
  deviceName: string | null
  ctrlActive: boolean
  ctrlShortcutLabel: string
  sustainPressed: boolean
  logs: MidiEventLog[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'clear'): void
  (e: 'toggle-ctrl'): void
  (e: 'toggle-sustain'): void
  (e: 'play-expected'): void
  (e: 'release-all'): void
}>()
</script>

<style scoped>
.debug-drawer {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  width: 520px;
  max-width: calc(100vw - 32px);
  max-height: 420px;
  border-radius: 8px;
  border: 1px solid var(--ps-border);
  background-color: var(--ps-surface);
  overflow: hidden;
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.42);
}

.debug-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--ps-border);
}

.emulator-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--ps-border);
  background-color: var(--ps-surface-sub);
}

.log-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  overflow-y: auto;
  flex: 1;
}

.log-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 10px;
  border-radius: 5px;
  background-color: var(--ps-bg);
  border: 1px solid var(--ps-border-subtle);
  font-family: var(--font-mono);
  font-size: 11px;
}
</style>
