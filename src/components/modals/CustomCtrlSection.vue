<template>
  <div
    class="custom-ctrl-card"
    :class="{ 'is-selected': selected, 'is-recording': learning }"
    @click="emit('select')"
  >
    <div class="flex items-center justify-between gap-3.5">
      <div class="flex flex-col gap-1 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-[13px] font-bold text-[var(--ps-text)]">
            Atalho CTRL personalizado
          </span>
          <span class="combo-pill" :class="{ 'is-invalid': !isValid }">
            {{ comboLabel }}
          </span>
        </div>
        <span class="text-[12px] leading-[16px] text-[var(--ps-muted)]">
          Exige no mínimo 2 entradas simultâneas: 2+ teclas do piano ou Pedal Sustain (CC 64) + 1 tecla.
        </span>
      </div>

      <div class="flex items-center gap-1.5 shrink-0" @click.stop>
        <AppButton
          v-if="!learning"
          label="Definir meu atalho"
          variant="secondary"
          size="sm"
          @click="emit('start-learn')"
        />
        <template v-else>
          <AppButton
            v-if="previewValid"
            label="Confirmar"
            variant="primary"
            size="sm"
            @click="emit('commit-learn')"
          />
          <AppButton
            label="Cancelar"
            variant="ghost"
            size="sm"
            @click="emit('cancel-learn')"
          />
        </template>
      </div>
    </div>

    <div v-if="learning" class="learn-strip" @click.stop>
      <div class="flex items-center gap-2 flex-wrap">
        <span class="font-[var(--font-mono)] text-[11px] font-semibold text-[var(--ps-red-text)]">
          OUVINDO:
        </span>
        <span v-if="previewInputCount === 0" class="text-[12px] text-[var(--ps-muted)]">
          Segure juntas pelo menos 2 entradas (ex.: Sustain CC 64 + 1 tecla ou 2 teclas)...
        </span>
        <template v-else>
          <span v-if="learnPreview.requireSustain" class="chip chip-blue">
            Sustain (CC 64)
          </span>
          <span v-for="midi in learnPreview.midis" :key="midi" class="chip chip-red">
            {{ midiToNoteName(midi) }} ({{ midi }})
          </span>
          <span
            class="text-[11px]"
            :class="previewValid ? 'text-[var(--ps-blue-text)]' : 'text-amber-400'"
          >
            {{
              previewValid
                ? 'Combinação válida — solte para salvar ou clique em Confirmar.'
                : 'Falta mais 1 entrada (tecla ou Sustain).'
            }}
          </span>
        </template>
      </div>
    </div>

    <div v-else-if="selected" class="manual-builder" @click.stop>
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2 flex-wrap">
          <AppSwitch
            label="SUSTAIN CC 64"
            :model-value="customCtrl.requireSustain"
            accent="blue"
            @update:model-value="toggleSustain"
          />

          <div class="flex items-center gap-1.5 flex-wrap">
            <span v-for="midi in customCtrl.midis" :key="midi" class="chip chip-red">
              {{ midiToNoteName(midi) }} ({{ midi }})
              <button
                type="button"
                class="chip-remove"
                :aria-label="`Remover ${midiToNoteName(midi)}`"
                @click="removeMidi(midi)"
              >
                ×
              </button>
            </span>
          </div>
        </div>

        <select
          class="add-note-select"
          value=""
          aria-label="Adicionar tecla ao atalho CTRL"
          @change="onAddNote"
        >
          <option value="" disabled>+ Adicionar tecla...</option>
          <option
            v-for="opt in availableNoteOptions"
            :key="opt.midi"
            :value="opt.midi"
          >
            {{ opt.label }}
          </option>
        </select>
      </div>

      <p v-if="!isValid" class="m-0 text-[11px] font-medium text-[var(--ps-red-text)]">
        Selecione no mínimo 2 entradas (ex.: Sustain CC 64 + 1 tecla, ou pelo menos 2 teclas do piano).
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  countCustomCtrlInputs,
  formatCustomCtrlLabel,
  isValidCustomCtrl,
  normalizeCustomCtrl,
} from '../../engine/MacroEngine'
import { midiToNoteName } from '../../engine/pianoLayout'
import type { CustomCtrlShortcut } from '../../types/midi'
import AppButton from '../ui/AppButton.vue'
import AppSwitch from '../ui/AppSwitch.vue'

const props = defineProps<{
  selected: boolean
  customCtrl: CustomCtrlShortcut
  learning: boolean
  learnPreview: CustomCtrlShortcut
  noteOptions: { midi: number; label: string }[]
}>()

const emit = defineEmits<{
  (e: 'select'): void
  (e: 'update:customCtrl', value: CustomCtrlShortcut): void
  (e: 'start-learn'): void
  (e: 'commit-learn'): void
  (e: 'cancel-learn'): void
}>()

const isValid = computed(() => isValidCustomCtrl(props.customCtrl))
const comboLabel = computed(() => formatCustomCtrlLabel(props.customCtrl, true))
const previewInputCount = computed(() => countCustomCtrlInputs(props.learnPreview))
const previewValid = computed(() => isValidCustomCtrl(props.learnPreview))

const availableNoteOptions = computed(() => {
  const existing = new Set(props.customCtrl.midis)
  return props.noteOptions.filter((opt) => !existing.has(opt.midi))
})

function toggleSustain(next: boolean): void {
  emit(
    'update:customCtrl',
    normalizeCustomCtrl({
      requireSustain: next,
      midis: [...props.customCtrl.midis],
    }),
  )
}

function removeMidi(midi: number): void {
  emit(
    'update:customCtrl',
    normalizeCustomCtrl({
      requireSustain: props.customCtrl.requireSustain,
      midis: props.customCtrl.midis.filter((m) => m !== midi),
    }),
  )
}

function onAddNote(event: Event): void {
  const select = event.target as HTMLSelectElement
  const raw = select.value
  if (!raw) return
  const midi = Number(raw)
  select.value = ''
  emit(
    'update:customCtrl',
    normalizeCustomCtrl({
      requireSustain: props.customCtrl.requireSustain,
      midis: [...props.customCtrl.midis, midi],
    }),
  )
}
</script>

<style scoped>
.custom-ctrl-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 6px;
  background-color: var(--ps-surface-sub);
  border: 1px dashed var(--ps-border);
  cursor: pointer;
  transition: background-color 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease;
}

.custom-ctrl-card.is-selected {
  background-color: var(--ps-red-tint);
  border-color: transparent;
  box-shadow: inset 3px 0 0 var(--ps-red);
}

.custom-ctrl-card.is-recording {
  border-color: var(--ps-red);
}

.combo-pill {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 4px;
  background-color: var(--ps-blue-tint);
  color: var(--ps-blue-text);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  line-height: 12px;
}

.combo-pill.is-invalid {
  background-color: var(--ps-red-tint);
  color: var(--ps-red-text);
}

.learn-strip,
.manual-builder {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--ps-border-subtle);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
}

.chip-blue {
  background-color: var(--ps-blue-tint);
  color: var(--ps-blue-text);
}

.chip-red {
  background-color: var(--ps-bg);
  border: 1px solid var(--ps-border);
  color: var(--ps-text);
}

.chip-remove {
  border: none;
  background: transparent;
  color: var(--ps-muted);
  font-size: 13px;
  line-height: 1;
  padding: 0 1px;
  cursor: pointer;
}

.chip-remove:hover {
  color: var(--ps-red-text);
}

.add-note-select {
  height: 28px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid var(--ps-border);
  background-color: var(--ps-bg);
  color: var(--ps-text);
  font-family: var(--font-mono);
  font-size: 11px;
}
</style>
