<template>
  <AppModalShell
    :open="open"
    title="Macros & Tecla CTRL"
    subtitle="Defina o modificador e mapeie gatilhos diretamente pelo Yamaha P-145."
    @close="handleCancel"
  >
    <section class="flex flex-col gap-2.5">
      <span class="section-eyebrow">MODIFICADOR CTRL (PADRÃO OU PERSONALIZADO)</span>
      <div class="grid grid-cols-2 gap-3">
        <button
          type="button"
          class="modifier-card"
          :class="{ 'is-selected': draft.modifierMode === 'keys_a0_as0' }"
          @click="selectMode('keys_a0_as0')"
        >
          <span class="font-[var(--font-mono)] text-[13px] font-bold text-[var(--ps-text)]">
            A0 + A#0 (MIDI 21 + 22)
          </span>
          <span class="text-[12px] leading-[17px] text-[var(--ps-muted)] text-left">
            Segure as duas teclas mais graves simultaneamente para ativar os atalhos.
          </span>
        </button>

        <button
          type="button"
          class="modifier-card"
          :class="{ 'is-selected': draft.modifierMode === 'sustain_double_tap' }"
          @click="selectMode('sustain_double_tap')"
        >
          <span class="font-[var(--font-mono)] text-[13px] font-bold text-[var(--ps-text)]">
            Pedal Sustain (CC 64)
          </span>
          <span class="text-[12px] leading-[17px] text-[var(--ps-muted)] text-left">
            Dê um toque rápido no pedal (soltando em até {{ draft.firstTapMaxMs }}ms) e pise novamente em até {{ draft.doubleTapWindowMs }}ms mantendo segurado. O CTRL permanece ativo enquanto o pedal estiver pressionado e desliga ao soltar.
          </span>
        </button>
      </div>

      <CustomCtrlSection
        :selected="draft.modifierMode === 'custom'"
        :custom-ctrl="draft.customCtrl"
        :learning="ctrlLearnActive"
        :learn-preview="ctrlLearnPreview"
        :note-options="noteOptions"
        @select="selectMode('custom')"
        @update:custom-ctrl="onUpdateCustomCtrl"
        @start-learn="startCustomLearn"
        @commit-learn="emit('commit-ctrl-learn')"
        @cancel-learn="emit('cancel-ctrl-learn')"
      />
    </section>

    <section
      v-if="showConflictGuard"
      class="flex items-center justify-between gap-4 px-3.5 py-3 rounded-[6px] bg-[var(--ps-surface-sub)]"
    >
      <div class="flex flex-col gap-0.5">
        <span class="text-[13px] font-semibold text-[var(--ps-text)]">
          Guarda de conflito MIDI (próximos 2s)
        </span>
        <span class="text-[12px] text-[var(--ps-muted)]">
          Só bloqueia a ativação do CTRL se {{ conflictGuardKeysLabel }} aparecerem nos próximos 2 segundos da música.
        </span>
      </div>
      <AppSwitch v-model="draft.conflictGuardEnabled" label="GUARDA" accent="blue" />
    </section>

    <section
      v-if="draft.modifierMode === 'sustain_double_tap'"
      class="flex items-center gap-6 px-3.5 py-3 rounded-[6px] bg-[var(--ps-surface-sub)]"
    >
      <label class="flex items-center gap-2 text-[12px] text-[var(--ps-muted)]">
        Janela duplo toque (ms)
        <input
          v-model.number="draft.doubleTapWindowMs"
          type="number"
          min="150"
          max="1000"
          step="25"
          class="timing-input"
        />
      </label>
      <label class="flex items-center gap-2 text-[12px] text-[var(--ps-muted)]">
        Máx. 1º toque (ms)
        <input
          v-model.number="draft.firstTapMaxMs"
          type="number"
          min="100"
          max="800"
          step="25"
          class="timing-input"
        />
      </label>
    </section>

    <section class="flex flex-col gap-2">
      <span class="section-eyebrow">AÇÕES MAPEÁVEIS (CTRL + TECLA GATILHO)</span>
      <div class="rounded-[6px] border border-[var(--ps-border-subtle)] overflow-hidden">
        <MacroActionRow
          v-for="(action, idx) in MACRO_ACTIONS"
          :key="action.id"
          :label="action.label"
          :assigned-midi="draft.bindings[action.id]"
          :note-options="noteOptions"
          :listening="midiLearnActionId === action.id"
          :striped="idx % 2 === 1"
          :warning="warningByAction.get(action.id) ?? null"
          @start-learn="emit('start-learn', action.id, onCaptured)"
          @cancel-learn="emit('cancel-learn')"
          @clear="clearBinding(action.id)"
          @change-midi="setBinding(action.id, $event)"
        />
      </div>
    </section>

    <template #footer>
      <AppButton label="Restaurar padrões" variant="ghost" @click="restoreDefaults" />
      <div class="flex items-center gap-2">
        <AppButton label="Cancelar" variant="console" @click="handleCancel" />
        <AppButton
          label="Salvar macros"
          variant="primary"
          :disabled="!canSave"
          @click="handleSave"
        />
      </div>
    </template>
  </AppModalShell>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import {
  cloneMacroConfig,
  createDefaultMacroConfig,
  detectBindingWarnings,
  getActiveCtrlMidis,
  isValidCustomCtrl,
  normalizeCustomCtrl,
} from '../../engine/MacroEngine'
import { getAllMidiNotes, midiToNoteName } from '../../engine/pianoLayout'
import {
  MACRO_ACTIONS,
  type CtrlModifierMode,
  type CustomCtrlShortcut,
  type MacroActionId,
  type MacroConfig,
  type MacroWarning,
  type SongNote,
} from '../../types/midi'
import AppButton from '../ui/AppButton.vue'
import AppModalShell from '../ui/AppModalShell.vue'
import AppSwitch from '../ui/AppSwitch.vue'
import CustomCtrlSection from './CustomCtrlSection.vue'
import MacroActionRow from './MacroActionRow.vue'

const props = defineProps<{
  open: boolean
  config: MacroConfig
  songNotes: readonly SongNote[]
  midiLearnActionId: MacroActionId | null
  ctrlLearnActive: boolean
  ctrlLearnPreview: CustomCtrlShortcut
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', config: MacroConfig): void
  (
    e: 'start-learn',
    actionId: MacroActionId,
    onCaptured: (actionId: MacroActionId, midi: number) => void,
  ): void
  (e: 'cancel-learn'): void
  (e: 'start-ctrl-learn', onCaptured: (shortcut: CustomCtrlShortcut) => void): void
  (e: 'commit-ctrl-learn'): void
  (e: 'cancel-ctrl-learn'): void
}>()

const noteOptions = getAllMidiNotes()
const draft = reactive<MacroConfig>(cloneMacroConfig(props.config))

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      const fresh = cloneMacroConfig(props.config)
      draft.modifierMode = fresh.modifierMode
      draft.conflictGuardEnabled = fresh.conflictGuardEnabled
      draft.doubleTapWindowMs = fresh.doubleTapWindowMs
      draft.firstTapMaxMs = fresh.firstTapMaxMs
      draft.customCtrl = fresh.customCtrl
      draft.bindings = { ...fresh.bindings }
    } else {
      emit('cancel-learn')
      emit('cancel-ctrl-learn')
    }
  },
)

const activeCtrlMidis = computed(() => getActiveCtrlMidis(draft))
const showConflictGuard = computed(() => activeCtrlMidis.value.length > 0)

const conflictGuardKeysLabel = computed(() => {
  const names = activeCtrlMidis.value.map((m) => midiToNoteName(m))
  if (names.length === 1) return `a tecla ${names[0]}`
  return `as teclas ${names.join(' ou ')}`
})

const canSave = computed(() =>
  draft.modifierMode === 'custom' ? isValidCustomCtrl(draft.customCtrl) : true,
)

const warnings = computed(() => detectBindingWarnings(draft, props.songNotes))
const warningByAction = computed(() => {
  const map = new Map<MacroActionId, MacroWarning>()
  for (const w of warnings.value) {
    if (!map.has(w.actionId) || w.severity === 'error') {
      map.set(w.actionId, w)
    }
  }
  return map
})

function selectMode(mode: CtrlModifierMode): void {
  if (mode !== 'custom' && props.ctrlLearnActive) {
    emit('cancel-ctrl-learn')
  }
  draft.modifierMode = mode
}

function onUpdateCustomCtrl(next: CustomCtrlShortcut): void {
  draft.modifierMode = 'custom'
  draft.customCtrl = normalizeCustomCtrl(next)
}

function startCustomLearn(): void {
  draft.modifierMode = 'custom'
  emit('start-ctrl-learn', (captured) => {
    draft.modifierMode = 'custom'
    draft.customCtrl = normalizeCustomCtrl(captured)
  })
}

function onCaptured(actionId: MacroActionId, midi: number): void {
  draft.bindings[actionId] = midi
}

function setBinding(actionId: MacroActionId, midi: number | null): void {
  draft.bindings[actionId] = midi
}

function clearBinding(actionId: MacroActionId): void {
  draft.bindings[actionId] = null
  if (props.midiLearnActionId === actionId) {
    emit('cancel-learn')
  }
}

function restoreDefaults(): void {
  emit('cancel-learn')
  emit('cancel-ctrl-learn')
  const defaults = createDefaultMacroConfig()
  draft.modifierMode = defaults.modifierMode
  draft.conflictGuardEnabled = defaults.conflictGuardEnabled
  draft.doubleTapWindowMs = defaults.doubleTapWindowMs
  draft.firstTapMaxMs = defaults.firstTapMaxMs
  draft.customCtrl = defaults.customCtrl
  draft.bindings = { ...defaults.bindings }
}

function handleCancel(): void {
  emit('cancel-learn')
  emit('cancel-ctrl-learn')
  emit('close')
}

function handleSave(): void {
  if (!canSave.value) return
  emit('cancel-learn')
  emit('cancel-ctrl-learn')
  emit('save', cloneMacroConfig(draft))
  emit('close')
}
</script>

<style scoped>
.section-eyebrow {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  line-height: 14px;
  letter-spacing: 0.06em;
  color: var(--ps-muted);
}

.modifier-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px;
  border-radius: 6px;
  border: none;
  background-color: var(--ps-surface-sub);
  cursor: pointer;
  transition: background-color 0.14s ease, box-shadow 0.14s ease;
}

.modifier-card.is-selected {
  background-color: var(--ps-red-tint);
  box-shadow: inset 3px 0 0 var(--ps-red);
}

.timing-input {
  width: 78px;
  height: 28px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid var(--ps-border);
  background-color: var(--ps-bg);
  color: var(--ps-text);
  font-family: var(--font-mono);
  font-size: 12px;
}
</style>
