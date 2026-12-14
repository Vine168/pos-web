<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { Product } from '@/api/types'
import { formatKhr, formatUsd } from '@/core/money'
import { tr, trOther } from '@/i18n'

/** POS-Sell tile, 132px: name, other-language name, price. In cart: brand border + qty badge. */
defineProps<{ product: Product; qty: number; usd: number; khr: number; soldOut: boolean; left: number | null }>()
const emit = defineEmits<{ pick: [] }>()
const { t } = useI18n()
</script>

<template>
  <button type="button" :disabled="soldOut" :aria-label="`${tr(product.name)} ${formatUsd(usd)}${qty ? ` · ${qty}` : ''}`"
    class="relative flex h-[132px] flex-col justify-between rounded-card px-3.5 py-3 text-left"
    :class="soldOut ? 'cursor-not-allowed border border-line-default bg-bg-surface2 text-ink-500'
      : qty > 0 ? 'border-2 border-brand-600 bg-brand-25' : 'border border-line-default bg-bg-surface hover:border-line-strong'"
    @click="emit('pick')">
    <span v-if="qty > 0" class="num absolute top-2 right-2 flex h-[26px] min-w-[26px] items-center justify-center rounded-full bg-brand-600 px-1.5 text-[13px] font-bold text-white">{{ qty }}</span>
    <span v-else-if="soldOut" class="absolute top-2 right-2 inline-flex h-[22px] items-center rounded-pill bg-neutral-soft px-2 text-[12px] font-semibold text-neutral-soft-text">{{ t('sell.soldOut') }}</span>
    <span v-else-if="left !== null" class="absolute top-2 right-2 inline-flex h-[22px] items-center rounded-pill bg-warning-soft px-2 text-[12px] font-semibold text-warning-text">{{ t('sell.lowStock', { n: left }) }}</span>
    <span class="flex flex-col gap-0.5 pr-[30px]">
      <span class="line-clamp-2 text-[15px] leading-normal font-semibold">{{ tr(product.name) }}</span>
      <span class="km truncate text-[12px] leading-normal text-ink-500">{{ trOther(product.name) }}</span>
    </span>
    <span class="num flex items-baseline gap-1.5">
      <span class="text-[16px] font-semibold">{{ formatUsd(usd) }}</span>
      <span class="text-[13px] text-ink-500">{{ formatKhr(khr) }}</span>
    </span>
  </button>
</template>
