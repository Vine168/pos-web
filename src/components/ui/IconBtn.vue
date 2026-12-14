<script setup lang="ts">
import Icon from './Icon.vue'
import type { IconName } from './icons'

/** Icon-only button: always has an aria-label. 48px square by default. */
withDefaults(defineProps<{ icon: IconName; label: string; size?: number; iconSize?: number; variant?: 'secondary' | 'ghost' }>(), {
  size: 48,
  iconSize: 20,
  variant: 'secondary',
})
</script>

<template>
  <button type="button" :aria-label="label" :title="label"
    class="inline-flex flex-none items-center justify-center rounded-control border text-ink-900"
    :class="variant === 'secondary' ? 'bg-bg-surface border-line-strong hover:bg-bg-surface2' : 'bg-transparent border-transparent hover:bg-brand-50'"
    :style="{ width: `${size}px`, height: `${size}px` }">
    <Icon :name="icon" :size="iconSize" />
  </button>
</template>
