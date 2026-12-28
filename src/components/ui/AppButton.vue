<template>
  <button
    :type="type"
    :disabled="disabled"
    class="app-btn"
    :class="buttonClasses"
    @click="emit('click', $event)"
  >
    <MaterialIcon v-if="icon" :name="icon" :size="size === 'sm' ? 15 : 17" />
    <span><slot>{{ label }}</slot></span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import MaterialIcon, { type MaterialIconName } from './MaterialIcon.vue'

const props = withDefaults(
  defineProps<{
    label?: string
    variant?: 'primary' | 'secondary' | 'console' | 'ghost' | 'accent'
    size?: 'sm' | 'md'
    active?: boolean
    activeTone?: 'red' | 'blue'
    icon?: MaterialIconName
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
  }>(),
  {
    label: '',
    variant: 'console',
    size: 'sm',
    active: false,
    activeTone: 'red',
    type: 'button',
    disabled: false,
  },
)

const emit = defineEmits<{
  (e: 'click', event: MouseEvent): void
}>()

const buttonClasses = computed(() => [
  `app-btn--${props.variant}`,
  `app-btn--${props.size}`,
  {
    'is-active': props.active,
    'tone-blue': props.activeTone === 'blue',
    'tone-red': props.activeTone === 'red',
  },
])
</script>

<style scoped>
.app-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 5px;
  border: 1px solid transparent;
  font-family: var(--font-sans);
  font-weight: 500;
  letter-spacing: 0.01em;
  white-space: nowrap;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.14s ease, color 0.14s ease, opacity 0.14s ease,
    box-shadow 0.14s ease;
}

.app-btn:focus-visible {
  outline: 2px solid var(--ps-blue);
  outline-offset: 2px;
}

.app-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.app-btn--sm {
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
  line-height: 16px;
}

.app-btn--md {
  height: 36px;
  padding: 0 14px;
  font-size: 13px;
  line-height: 16px;
}

.app-btn--primary {
  background-color: var(--ps-red);
  color: #ffffff;
  font-weight: 600;
  box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.28);
}

.app-btn--primary:hover:not(:disabled) {
  filter: brightness(1.08);
}

.app-btn--accent {
  background-color: var(--ps-blue);
  color: #ffffff;
  font-weight: 600;
  box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.28);
}

.app-btn--accent:hover:not(:disabled) {
  filter: brightness(1.08);
}

.app-btn--secondary {
  background-color: var(--ps-secondary-bg);
  border-color: var(--ps-secondary-border);
  color: var(--ps-text);
  font-weight: 600;
  box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.18);
}

.app-btn--secondary:hover:not(:disabled) {
  background-color: var(--ps-elevated);
}

.app-btn--console {
  background-color: transparent;
  color: var(--ps-text);
}

.app-btn--console:hover:not(:disabled) {
  background-color: var(--ps-elevated);
}

.app-btn--console.is-active.tone-red {
  background-color: var(--ps-red-tint);
  color: var(--ps-red-text);
  font-weight: 600;
  box-shadow: inset 0 -2px 0 var(--ps-red);
}

.app-btn--console.is-active.tone-blue {
  background-color: var(--ps-blue-tint);
  color: var(--ps-blue-text);
  font-weight: 600;
  box-shadow: inset 0 -2px 0 var(--ps-blue);
}

.app-btn--ghost {
  background-color: transparent;
  color: var(--ps-muted);
}

.app-btn--ghost:hover:not(:disabled) {
  color: var(--ps-text);
  background-color: var(--ps-elevated);
}
</style>
