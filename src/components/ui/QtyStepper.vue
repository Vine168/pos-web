<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Icon from './Icon.vue'

withDefaults(defineProps<{ qty: number; height?: number; min?: number; max?: number; tone?: 'plain' | 'brand'; decreaseLabel?: string; increaseLabel?: string }>(), {
  height: 40,
  min: 0,
  max: 999,
  tone: 'plain',
})
const emit = defineEmits<{ dec: []; inc: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-none items-center rounded-control"
    :class="tone === 'brand' ? 'border-2 border-brand-600 bg-brand-25 text-brand-700' : 'border border-line-strong bg-bg-surface text-ink-900'"
    :style="{ height: `${height}px` }">
    <button type="button" :aria-label="decreaseLabel ?? t('common.decrease')" :disabled="qty <= min"
      class="flex h-full items-center justify-center disabled:opacity-40" :style="{ width: `${height}px` }" @click="emit('dec')">
      <Icon name="minus" :size="height >= 60 ? 22 : 16" />
    </button>
    <span class="num min-w-[22px] text-center font-semibold" :class="height >= 60 && 'min-w-9 text-[22px] font-bold'">{{ qty }}</span>
    <button type="button" :aria-label="increaseLabel ?? t('common.increase')" :disabled="qty >= max"
      class="flex h-full items-center justify-center disabled:opacity-40" :style="{ width: `${height}px` }" @click="emit('inc')">
      <Icon name="plus" :size="height >= 60 ? 22 : 16" />
    </button>
  </div>
</template>
