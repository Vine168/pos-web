<script setup lang="ts">
/** POS chip (48px): categories, options, reasons. `on` = selected. */
withDefaults(defineProps<{ on?: boolean; disabled?: boolean; height?: number; role?: string }>(), { height: 48 })
</script>

<template>
  <button type="button" :role="role" :disabled="disabled"
    :aria-pressed="role ? undefined : on" :aria-selected="role === 'tab' ? on : undefined" :aria-checked="role === 'radio' ? on : undefined"
    class="inline-flex items-center justify-center gap-2 rounded-control px-[18px] text-title whitespace-nowrap select-none"
    :class="disabled ? 'border border-line-default bg-bg-surface2 text-ink-500 cursor-not-allowed font-medium'
      : on ? 'border-2 border-brand-600 bg-brand-50 text-brand-700 font-semibold' : 'border border-line-strong bg-bg-surface text-ink-900 font-medium'"
    :style="{ height: `${height}px` }">
    <slot />
  </button>
</template>
