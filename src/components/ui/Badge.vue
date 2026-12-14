<script setup lang="ts">
import Icon from './Icon.vue'
import type { IconName } from './icons'

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand'

withDefaults(defineProps<{ tone?: Tone; icon?: IconName; size?: 'sm' | 'md' | 'lg' }>(), { tone: 'neutral', size: 'md' })
</script>

<template>
  <span class="inline-flex flex-none items-center gap-1.5 rounded-pill font-semibold whitespace-nowrap"
    :class="[
      { sm: 'h-[22px] px-2 text-[12px]', md: 'h-[26px] px-2.5 text-[13px]', lg: 'h-[30px] px-3 text-[14px]' }[size],
      {
        success: 'bg-success-soft text-success-text',
        warning: 'bg-warning-soft text-warning-text',
        danger: 'bg-danger-soft text-danger-text',
        info: 'bg-info-soft text-info-text',
        neutral: 'bg-neutral-soft text-neutral-soft-text',
        brand: 'bg-brand-50 text-brand-700',
      }[tone],
    ]">
    <Icon v-if="icon" :name="icon" :size="size === 'lg' ? 16 : 14" />
    <slot />
  </span>
</template>
