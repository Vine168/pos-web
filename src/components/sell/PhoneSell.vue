<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Product } from '@/api/types'
import Chip from '@/components/ui/Chip.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import IconBtn from '@/components/ui/IconBtn.vue'
import PhoneCartSheet from './PhoneCartSheet.vue'
import { formatKhr, formatUsd } from '@/core/money'
import { useCatalog } from '@/composables/useCatalog'
import { tr, trOther } from '@/i18n'
import { useCart, type CartLine } from '@/stores/cart'
import { useToast } from '@/stores/toast'

/** POS-Phone-Sell (390 wide): search + scan, chips, 2-column tiles, floating "View order" bar. */
const emit = defineEmits<{ pick: [product: Product]; edit: [line: CartLine] }>()
const { t } = useI18n()
const cart = useCart()
const toast = useToast()
const catalog = useCatalog()
const open = ref(false)
const search = ref<HTMLInputElement>()

function scan() {
  search.value?.focus()
  toast.show(t('sell.scanHint'), { icon: 'scan' })
}
</script>

<template>
  <div class="relative flex min-h-0 flex-1 flex-col">
    <div class="flex flex-col gap-2.5 border-b border-line-default bg-bg-surface px-4 py-2.5">
      <div class="flex gap-2">
        <label class="flex h-11 flex-1 items-center gap-2 rounded-control border border-line-strong px-3 focus-within:border-brand-600">
          <Icon name="search" :size="18" class="text-ink-500" />
          <input ref="search" v-model="catalog.query.value" type="search" :placeholder="t('common.search')" :aria-label="t('sell.search')" class="min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none" />
        </label>
        <IconBtn icon="scan" :label="t('sell.scan')" :size="44" @click="scan" />
      </div>
      <div v-if="!catalog.query.value" role="tablist" class="flex gap-2 overflow-x-auto">
        <Chip role="tab" :height="40" :on="catalog.category.value === null" @click="catalog.category.value = null">{{ t('sell.all') }}</Chip>
        <Chip v-for="c in catalog.categories.value" :key="c.id" role="tab" :height="40" :on="catalog.category.value === c.id" @click="catalog.category.value = c.id">{{ tr(c.name) }}</Chip>
      </div>
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-24">
      <EmptyState v-if="catalog.products.value.length === 0" icon="search" tone="neutral" :title="t('sell.noMatch', { q: catalog.query.value })" />
      <div class="grid grid-cols-2 gap-2.5">
        <button v-for="p in catalog.products.value" :key="p.id" type="button" :disabled="catalog.soldOut(p)"
          class="relative flex h-28 flex-col justify-between rounded-card px-3 py-2.5 text-left"
          :class="catalog.soldOut(p) ? 'border border-line-default bg-bg-surface2 text-ink-500' : cart.qtyByProduct.get(p.id) ? 'border-2 border-brand-600 bg-brand-25' : 'border border-line-default bg-bg-surface'"
          @click="emit('pick', p)">
          <span v-if="cart.qtyByProduct.get(p.id)" class="num absolute top-1.5 right-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600 px-1 text-[12px] font-bold text-white">{{ cart.qtyByProduct.get(p.id) }}</span>
          <span v-else-if="catalog.soldOut(p)" class="absolute top-1.5 right-1.5 rounded-pill bg-neutral-soft px-2 text-[11px] font-semibold">{{ t('sell.soldOut') }}</span>
          <span class="flex flex-col pr-[22px]">
            <span class="line-clamp-2 text-[14px] leading-snug font-semibold">{{ tr(p.name) }}</span>
            <span class="km truncate text-[11px] text-ink-500">{{ trOther(p.name) }}</span>
          </span>
          <span class="num text-[14px] font-semibold">{{ formatUsd(catalog.price(p).usd) }} <span class="text-[12px] font-medium text-ink-500">{{ formatKhr(catalog.price(p).khr) }}</span></span>
        </button>
      </div>
    </div>
    <button v-if="!cart.isEmpty" type="button" class="absolute inset-x-3 bottom-4 flex h-16 items-center gap-3 rounded-[14px] bg-brand-600 px-[18px] text-white shadow-3" @click="open = true">
      <span class="num flex size-[30px] items-center justify-center rounded-full bg-bg-surface font-bold text-brand-700">{{ cart.itemCount }}</span>
      <span class="flex-1 text-left text-[17px] font-semibold">{{ t('sell.viewOrder') }}</span>
      <span class="num text-[18px] font-bold">{{ formatUsd(cart.preview.totalCents) }}</span>
    </button>
    <PhoneCartSheet v-if="open" @close="open = false" @edit="(l) => { open = false; emit('edit', l) }" />
  </div>
</template>
