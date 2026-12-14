<script setup lang="ts">
import Icon from './Icon.vue'
import type { IconName } from './icons'

withDefaults(defineProps<{ icon?: IconName; title: string; body?: string; tone?: 'brand' | 'neutral' | 'danger' }>(), {
  icon: 'package',
  tone: 'brand',
})
</script>

<template>
  <div class="flex flex-col items-center gap-2.5 px-5 py-7 text-center">
    <span class="flex size-12 items-center justify-center rounded-full"
      :class="{ brand: 'bg-brand-50 text-brand-600', neutral: 'bg-neutral-soft text-ink-700', danger: 'bg-danger-soft text-danger-text' }[tone]">
      <Icon :name="icon" :size="24" />
    </span>
    <span class="text-title">{{ title }}</span>
    <span v-if="body" class="max-w-[300px] text-[14px] text-ink-500">{{ body }}</span>
    <div v-if="$slots.default" class="flex gap-2"><slot /></div>
  </div>
</template>
