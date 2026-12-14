<script setup lang="ts">
/** Keypad key: 64px, tabular digits. */
withDefaults(defineProps<{ height?: number; pressed?: boolean; label?: string }>(), { height: 64 })
</script>

<template>
  <button type="button" :aria-label="label" :aria-pressed="pressed"
    class="num flex items-center justify-center rounded-card font-semibold text-ink-900 select-none active:bg-neutral-soft"
    :class="pressed ? 'border-2 border-brand-600 bg-brand-25 text-brand-700' : 'border border-line-strong bg-bg-surface'"
    :style="{ height: `${height}px` }">
    <slot />
  </button>
</template>
