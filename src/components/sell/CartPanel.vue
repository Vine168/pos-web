<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Segmented from '@/components/ui/Segmented.vue'
import CartLineRow from './CartLineRow.vue'
import CustomerModal from './CustomerModal.vue'
import DiscountModal from './DiscountModal.vue'
import HeldOrdersModal from './HeldOrdersModal.vue'
import NoteModal from './NoteModal.vue'
import { formatKhr, formatUsd } from '@/core/money'
import type { OrderType } from '@/api/types'
import { useCartActions } from '@/composables/useCartActions'
import { useCart, type CartLine } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { useOrders } from '@/stores/orders'

/** POS-Sell 392px cart: order header, type, lines, Discount / Note / Hold, totals, Charge (72px). */
const emit = defineEmits<{ edit: [line: CartLine] }>()
const { t } = useI18n()
const cart = useCart()
const device = useDevice()
const orders = useOrders()
const actions = useCartActions()

const dialog = ref<null | 'discount' | 'note' | 'customer' | 'held' | 'clear'>(null)
const preview = computed(() => cart.preview)
const lines = computed(() => cart.state.lines.map((l) => ({ cart: l, view: preview.value.lines.find((v) => v.id === l.id)! })).filter((x) => x.view))
const table = computed(() => device.tableName(cart.state.tableId))
const held = computed(() =>
  orders.views.filter((o) => o.status === 'open' && o.source === 'pos' && !o.tableId && o.id !== cart.state.id && o.lines.length > 0 && o.paidCents === 0),
)
const type = computed<OrderType>({ get: () => cart.state.type, set: (v) => cart.setType(v) })

async function onDiscount(d: Parameters<typeof actions.applyDiscount>[0]) {
  if (await actions.applyDiscount(d)) dialog.value = null
}
function onCustomer(text: string) {
  cart.setNote([cart.state.notes, text].filter(Boolean).join(' · '))
  dialog.value = null
}
async function resume(id: string) {
  await actions.resume(id)
  dialog.value = null
}
function clear() {
  cart.newOrder()
  dialog.value = null
}
</script>

<template>
  <aside :aria-label="t('sell.order')" class="flex w-[392px] flex-none flex-col border-l border-line-default bg-bg-surface">
    <div class="flex flex-col gap-3 border-b border-line-default px-5 pt-3.5 pb-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[18px] font-bold">
          <template v-if="preview.displayNumber">{{ t('sell.order') }} <span class="num">#{{ preview.displayNumber }}</span></template>
          <template v-else>{{ t('sell.newOrder') }}</template>
        </span>
        <div class="flex items-center gap-1">
          <Btn v-if="held.length" size="sm" variant="ghost" icon="pause" @click="dialog = 'held'">{{ t('sell.heldCount', { n: held.length }) }}</Btn>
          <Btn v-if="!cart.isEmpty && !cart.state.existing" size="sm" variant="ghost" class="!text-danger-strong" @click="dialog = 'clear'">{{ t('sell.clear') }}</Btn>
          <Btn v-else-if="cart.state.existing" size="sm" variant="ghost" @click="cart.newOrder()">{{ t('sell.newOrder') }}</Btn>
        </div>
      </div>
      <div class="flex gap-2">
        <Segmented v-model="type" class="flex-1" :options="[{ value: 'takeaway', label: t('sell.takeaway') }, { value: 'dine_in', label: t('sell.dineIn') }]" />
        <Btn size="sm" icon="user" class="!h-11" @click="dialog = 'customer'">{{ t('sell.customer') }}</Btn>
      </div>
      <span v-if="table" class="text-[14px] font-semibold text-brand-700">{{ t('sell.table', { name: table }) }}</span>
      <span v-if="cart.state.notes" class="truncate text-[13px] text-ink-500">{{ cart.state.notes }}</span>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-5">
      <EmptyState v-if="cart.isEmpty" icon="cart" :title="t('sell.empty')" tone="neutral" />
      <CartLineRow v-for="l in lines" :key="l.cart.id" :line="l.view" :sent="l.cart.sent" @edit="emit('edit', l.cart)" @qty="(q) => actions.setQty(l.cart, q)" />
    </div>

    <div class="flex flex-col gap-2.5 border-t border-line-default px-5 pt-3 pb-4">
      <div class="grid grid-cols-3 gap-2">
        <Btn size="sm" icon="tag" class="!h-11" :disabled="cart.isEmpty" @click="dialog = 'discount'">{{ t('sell.discount') }}</Btn>
        <Btn size="sm" icon="note" class="!h-11" @click="dialog = 'note'">{{ t('sell.note') }}</Btn>
        <Btn size="sm" icon="pause" class="!h-11" :disabled="cart.isEmpty" :loading="actions.busy.value === 'hold'" @click="actions.hold()">{{ t('sell.hold') }}</Btn>
      </div>
      <Banner v-if="actions.error.value" tone="danger" icon="alert" role="alert">{{ actions.error.value }}</Banner>
      <div class="num flex justify-between text-[14px]">
        <span class="text-ink-500">{{ t('common.subtotal') }} · {{ t('common.items', { n: cart.itemCount }, cart.itemCount) }}</span>
        <span>{{ formatUsd(preview.subtotalCents) }}</span>
      </div>
      <div v-if="preview.discountCents" class="num flex justify-between text-[14px]">
        <button type="button" class="text-brand-600" @click="dialog = 'discount'">{{ t('sell.discountLine') }}</button>
        <span>{{ formatUsd(-preview.discountCents) }}</span>
      </div>
      <div v-if="preview.serviceCents" class="num flex justify-between text-[14px]">
        <span class="text-ink-500">{{ t('sell.service') }}</span><span>{{ formatUsd(preview.serviceCents) }}</span>
      </div>
      <div class="flex items-baseline justify-between">
        <span class="text-[16px] font-semibold">{{ t('common.total') }}</span>
        <span class="num inline-flex items-baseline gap-2 whitespace-nowrap">
          <span class="text-[26px] font-bold">{{ formatUsd(preview.totalCents) }}</span>
          <span class="text-[18px] font-medium text-ink-500">{{ formatKhr(preview.totalKhr) }}</span>
        </span>
      </div>
      <div class="flex gap-2">
        <Btn v-if="cart.state.tableId && cart.unsentCount > 0" size="xl" class="flex-1" icon="send" :loading="actions.busy.value === 'send'" @click="actions.sendToKitchen()">{{ t('sell.sendToKitchen') }}</Btn>
        <Btn variant="primary" size="xl" class="num flex-1 !justify-between" :disabled="cart.isEmpty || !device.rate" :loading="actions.busy.value === 'charge'" @click="actions.charge()">
          <span>{{ t('sell.charge') }}</span><span>{{ formatUsd(preview.totalCents) }}</span>
        </Btn>
      </div>
    </div>

    <DiscountModal v-if="dialog === 'discount'" @close="dialog = null" @apply="onDiscount" />
    <NoteModal v-if="dialog === 'note'" :value="cart.state.notes" @close="dialog = null" @save="(v) => { cart.setNote(v); dialog = null }" />
    <CustomerModal v-if="dialog === 'customer'" @close="dialog = null" @add="onCustomer" />
    <HeldOrdersModal v-if="dialog === 'held'" :orders="held" @close="dialog = null" @resume="resume" />
    <ConfirmDialog v-if="dialog === 'clear'" :title="t('sell.clearConfirm')" :body="t('sell.clearConfirmBody', { n: cart.itemCount })"
      :confirm="t('sell.clear')" :cancel="t('sell.keepOrder')" danger @confirm="clear" @cancel="dialog = null" />
  </aside>
</template>
