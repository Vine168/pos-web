<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Banner from '@/components/ui/Banner.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import Btn from '@/components/ui/Btn.vue'
import QtyStepper from '@/components/ui/QtyStepper.vue'
import CustomerModal from './CustomerModal.vue'
import DiscountModal from './DiscountModal.vue'
import NoteModal from './NoteModal.vue'
import { formatKhr, formatUsd } from '@/core/money'
import { tr } from '@/i18n'
import { useCartActions } from '@/composables/useCartActions'
import { useCart, type CartLine } from '@/stores/cart'

/** POS-Phone-Cart: bottom sheet with lines, Discount / Customer / Note, total, Cash and KHQR (64px). */
const emit = defineEmits<{ close: []; edit: [line: CartLine] }>()
const { t } = useI18n()
const cart = useCart()
const actions = useCartActions()
const dialog = ref<null | 'discount' | 'note' | 'customer'>(null)
const lines = computed(() => cart.state.lines.map((l) => ({ cart: l, view: cart.preview.lines.find((v) => v.id === l.id)! })).filter((x) => x.view))
</script>

<template>
  <BottomSheet :label="t('sell.order')" @close="emit('close')">
    <div class="flex items-center justify-between">
      <span class="text-[19px] font-bold">{{ cart.preview.displayNumber ? `${t('sell.order')} #${cart.preview.displayNumber}` : t('sell.newOrder') }}</span>
      <Btn size="sm" variant="ghost" class="!text-danger-strong" @click="cart.newOrder(); emit('close')">{{ t('sell.clear') }}</Btn>
    </div>
    <div class="flex gap-2">
      <Btn size="sm" icon="tag" class="!h-11 flex-1" @click="dialog = 'discount'">{{ t('sell.discount') }}</Btn>
      <Btn size="sm" icon="user" class="!h-11 flex-1" @click="dialog = 'customer'">{{ t('sell.customer') }}</Btn>
      <Btn size="sm" icon="note" class="!h-11 flex-1" @click="dialog = 'note'">{{ t('sell.note') }}</Btn>
    </div>
    <div v-for="l in lines" :key="l.cart.id" class="flex items-center gap-2.5 border-b border-neutral-soft py-3">
      <button type="button" class="flex min-w-0 flex-1 flex-col text-left" :disabled="l.cart.sent" @click="emit('edit', l.cart)">
        <span class="text-[15px] font-semibold">{{ tr(l.view.name) }}</span>
        <span class="text-[13px] text-ink-500">{{ [l.view.variantName ? tr(l.view.variantName) : null, ...l.view.modifiers.map((m) => tr(m)), l.view.notes].filter(Boolean).join(' · ') }}</span>
      </button>
      <QtyStepper :qty="l.view.qty" :height="44" @dec="actions.setQty(l.cart, l.view.qty - 1)" @inc="actions.setQty(l.cart, l.view.qty + 1)" />
      <span class="num w-[52px] text-right font-semibold">{{ formatUsd(l.view.totalCents) }}</span>
    </div>
    <div class="flex items-baseline justify-between pt-1">
      <span class="font-semibold">{{ t('common.total') }}</span>
      <span class="num inline-flex items-baseline gap-2"><span class="text-[24px] font-bold">{{ formatUsd(cart.preview.totalCents) }}</span><span class="text-[16px] font-medium text-ink-500">{{ formatKhr(cart.preview.totalKhr) }}</span></span>
    </div>
    <Banner v-if="actions.error.value" tone="danger" icon="alert" role="alert">{{ actions.error.value }}</Banner>
    <div class="grid grid-cols-2 gap-2.5">
      <Btn size="lg" icon="cash" :loading="actions.busy.value === 'charge'" @click="actions.charge('cash')">{{ t('method.cash') }}</Btn>
      <Btn size="lg" variant="primary" icon="qr" :loading="actions.busy.value === 'charge'" @click="actions.charge('khqr')">{{ t('method.khqr') }}</Btn>
    </div>
    <DiscountModal v-if="dialog === 'discount'" @close="dialog = null" @apply="async (d) => { if (await actions.applyDiscount(d)) dialog = null }" />
    <NoteModal v-if="dialog === 'note'" :value="cart.state.notes" @close="dialog = null" @save="(v) => { cart.setNote(v); dialog = null }" />
    <CustomerModal v-if="dialog === 'customer'" @close="dialog = null" @add="(text) => { cart.setNote([cart.state.notes, text].filter(Boolean).join(' · ')); dialog = null }" />
  </BottomSheet>
</template>
