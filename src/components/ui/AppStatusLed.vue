<template>
  <div class="status-led" :class="`accent-${accent}`">
    <span class="status-led__bar" />
    <span class="status-led__label">{{ label }}</span>
    <span v-if="meta" class="status-led__meta">{{ meta }}</span>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    meta?: string
    accent?: 'blue' | 'red' | 'neutral'
  }>(),
  {
    meta: '',
    accent: 'blue',
  },
)
</script>

<style scoped>
.status-led {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding-right: 10px;
  border-radius: 4px;
  overflow: hidden;
  flex-shrink: 0;
  background-color: var(--ps-switch-bg);
}

.status-led.accent-blue {
  background-color: var(--ps-blue-tint);
}

.status-led.accent-red {
  background-color: var(--ps-red-tint);
}

.status-led__bar {
  width: 3px;
  height: 100%;
  flex-shrink: 0;
  background-color: var(--ps-dim);
}

.status-led.accent-blue .status-led__bar {
  background-color: var(--ps-blue);
}

.status-led.accent-red .status-led__bar {
  background-color: var(--ps-red);
}

.status-led__label {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  line-height: 14px;
  color: var(--ps-text);
  white-space: nowrap;
}

.status-led__meta {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  line-height: 14px;
  color: var(--ps-muted);
  white-space: nowrap;
}
</style>
