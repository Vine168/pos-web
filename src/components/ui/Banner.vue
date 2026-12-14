<script setup lang="ts">
import Icon from './Icon.vue'
import type { IconName } from './icons'

/** Inline message. Errors that block a sale use this, never a toast. */
withDefaults(defineProps<{ tone?: 'warning' | 'danger' | 'info' | 'neutral' | 'success'; icon?: IconName; role?: 'alert' | 'status' }>(), {
  tone: 'neutral',
  icon: 'info',
})
</script>

<template>
  <div :role="role" class="flex items-start gap-2.5 rounded-control p-3 text-[14px] leading-[1.45]"
    :class="{
      warning: 'bg-warning-soft text-warning-deep',
      danger: 'bg-danger-soft text-danger-text',
      info: 'bg-info-soft text-info-text',
      neutral: 'bg-bg-surface2 text-ink-700',
      success: 'bg-success-soft text-success-text',
    }[tone]">
    <Icon :name="icon" :size="18" class="mt-px" />
    <span class="min-w-0 flex-1"><slot /></span>
    <slot name="action" />
  </div>
</template>
