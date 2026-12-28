<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    class="app-switch"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="app-switch__led" :class="ledClasses" />
    <span class="app-switch__label" :class="{ 'is-on': modelValue }">{{ label }}</span>
    <span class="app-switch__state" :class="stateClasses">
      {{ modelValue ? 'ON' : 'OFF' }}
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    modelValue: boolean
    accent?: 'blue' | 'red'
  }>(),
  {
    accent: 'blue',
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const ledClasses = computed(() => ({
  'is-on': props.modelValue,
  'accent-red': props.accent === 'red',
  'accent-blue': props.accent === 'blue',
}))

const stateClasses = computed(() => ({
  'is-on': props.modelValue,
  'accent-red': props.accent === 'red',
  'accent-blue': props.accent === 'blue',
}))
</script>

<style scoped>
.app-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 10px;
  border-radius: 4px;
  border: none;
  background-color: var(--ps-switch-bg);
  cursor: pointer;
  flex-shrink: 0;
  transition: filter 0.14s ease;
}

.app-switch:hover {
  filter: brightness(1.06);
}

.app-switch:focus-visible {
  outline: 2px solid var(--ps-blue);
  outline-offset: 2px;
}

.app-switch__led {
  width: 14px;
  height: 4px;
  border-radius: 2px;
  background-color: var(--ps-switch-off);
  transition: background-color 0.14s ease;
}

.app-switch__led.is-on.accent-blue {
  background-color: var(--ps-blue);
}

.app-switch__led.is-on.accent-red {
  background-color: var(--ps-red);
}

.app-switch__label {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  line-height: 14px;
  letter-spacing: 0.06em;
  color: var(--ps-muted);
}

.app-switch__label.is-on {
  color: var(--ps-text);
}

.app-switch__state {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  line-height: 14px;
  color: var(--ps-dim);
}

.app-switch__state.is-on.accent-blue {
  color: var(--ps-blue-text);
}

.app-switch__state.is-on.accent-red {
  color: var(--ps-red-text);
}
</style>
