<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import ReceiptPaper from '@/components/print/ReceiptPaper.vue'
import { mixedChange } from '@/core/cash'
import { formatKhr, formatRate, formatUsd } from '@/core/money'
import { formatTime } from '@/core/format'
import { useCart } from '@/stores/cart'
import { useCustomerDisplay } from '@/stores/customerDisplay'
import { useDevice } from '@/stores/device'
import { useOrders } from '@/stores/orders'
import { usePaymentResult } from '@/stores/payment'
import { usePrint } from '@/stores/print'
import { useSession } from '@/stores/session'

/** POS-Done: paid, change to give (riel first), pickup number, reprint / kitchen ticket, New order (72px), receipt preview. */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const orders = useOrders()
const cart = useCart()
const device = useDevice()
const session = useSession()
const cfd = useCustomerDisplay()
const printer = usePrint()
const results = usePaymentResult()

const id = computed(() => String(route.params.id))
const order = computed(() => orders.get(id.value))
const result = computed(() => results.forOrder(id.value))
const tender = computed(() => (result.value ? { ...result.value } : null))
const isCash = computed(() => result.value?.method === 'cash')
const change = computed(() => (isCash.value ? (result.value?.changeKhr ?? 0) : 0))
const alt = computed(() => (change.value && order.value ? mixedChange(change.value, order.value.rate, order.value.server?.khr_rounding ?? device.rounding) : null))
const title = computed(() => {
  const amount = formatUsd(order.value?.totalCents ?? 0)
  if (result.value?.method === 'cash') return t('done.paidCash', { amount })
  if (result.value?.method === 'khqr') return t('done.paidKhqr', { amount })
  return t('done.paid', { amount })
})
/** Opened later (no result on this device): the methods the order was paid with. */
const paidWith = computed(() => {
  const methods = new Set([
    ...(order.value?.server?.payments ?? []).filter((p) => p.status === 'confirmed').map((p) => p.method),
    ...(order.value?.localPayments ?? []).map((p) => p.method),
  ])
  return [...methods].map((m) => t(`method.${m}`)).join(' + ')
})
const countdown = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  if (!order.value) void orders.fetch(id.value).catch(() => null)
  // KHQR: nothing to hand back, so move on by itself (POS-States "New order · in 3 s").
  if (result.value?.method === 'khqr') {
    countdown.value = 3
    timer = setInterval(() => {
      countdown.value = (countdown.value ?? 1) - 1
      if (countdown.value <= 0) newOrder()
    }, 1000)
  }
})
onBeforeUnmount(() => clearInterval(timer))

function newOrder() {
  clearInterval(timer)
  if (cart.state.id === id.value) cart.newOrder()
  cfd.idle()
  void router.push({ name: 'sell' })
}
</script>

<template>
  <div class="flex min-w-0 flex-1 flex-col justify-center gap-6 overflow-y-auto px-12 py-8">
    <div class="flex items-center gap-4">
      <span class="flex size-16 flex-none items-center justify-center rounded-full bg-success-fill text-white"><Icon name="check" :size="34" :stroke-width="2.5" /></span>
      <div class="flex flex-col gap-0.5">
        <span class="text-[30px] font-bold">{{ title }}</span>
        <span class="text-[15px] text-ink-500">
          {{ t('done.meta', { number: order?.displayNumber ?? '—', time: formatTime(result?.at ?? order?.paidAt ?? Date.now()) }) }}
          <template v-if="result?.savedOffline || (order && !order.synced)"> · {{ t('done.savedOffline') }}</template>
        </span>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-4">
      <div v-if="isCash" class="flex flex-col gap-1 rounded-modal px-6 py-5" :class="change ? 'bg-success-soft' : 'bg-bg-surface border border-line-default'">
        <span class="font-semibold" :class="change ? 'text-success-text' : 'text-ink-500'">{{ change ? t('done.giveChange') : t('done.noChange') }}</span>
        <span class="num text-[48px] leading-tight font-bold" :class="change ? 'text-success-deep' : 'text-ink-900'">
          <template v-if="result?.changeUsdCents">{{ formatUsd(result.changeUsdCents, { whole: true }) }} + </template>{{ formatKhr(change) }}
        </span>
        <span v-if="change && order" class="num text-[14px] text-success-text">
          = {{ formatUsd(Math.round((change * 100) / order.rate)) }}<template v-if="alt && !result?.changeUsdCents"> · {{ t('pay.orGive', { usd: formatUsd(alt.usdCents, { whole: true }), khr: formatKhr(alt.khr) }) }}</template>
        </span>
      </div>
      <div v-else class="flex flex-col gap-1 rounded-modal bg-success-soft px-6 py-5">
        <span class="font-semibold text-success-text">{{ result ? t('khqr.paidTitle') : t('receipt.paidBy', { method: paidWith }) }}</span>
        <span class="num text-[48px] leading-tight font-bold text-success-deep">{{ formatUsd(order?.totalCents ?? 0) }}</span>
        <span v-if="result?.confirmedAt" class="num text-[14px] text-success-text">{{ t('khqr.confirmedAt', { time: formatTime(result.confirmedAt) }) }}</span>
      </div>
      <div class="flex flex-col gap-1 rounded-modal border border-line-default bg-bg-surface px-6 py-5">
        <span class="font-semibold text-ink-500">{{ t('done.pickup') }}</span>
        <span class="num text-[48px] leading-tight font-bold">{{ order?.displayNumber ?? '—' }}</span>
        <span class="text-[14px] text-ink-500">{{ t('done.pickupHelp') }}</span>
      </div>
    </div>

    <div class="flex gap-2.5">
      <Btn icon="printer" @click="printer.print({ kind: 'receipt', orderId: id, tender })">{{ t('done.reprint') }}</Btn>
      <Btn icon="flame" @click="printer.print({ kind: 'kitchen', orderId: id })">{{ t('done.kitchenTicket') }}</Btn>
    </div>
    <Btn variant="primary" size="xl" icon-right="chevron-right" class="max-w-[420px]" @click="newOrder">
      {{ countdown !== null ? t('done.newOrderIn', { n: countdown }) : t('done.newOrder') }}
    </Btn>
    <span class="text-[13px] text-ink-500">{{ t('done.refundHint') }} · {{ formatRate(order?.rate ?? device.rate) }}</span>
  </div>
  <div class="flex w-[420px] flex-none items-center justify-center overflow-y-auto border-l border-line-strong bg-receipt-paper p-6">
    <ReceiptPaper v-if="order" :order="order" :tender="tender" :cashier="device.staff.find((s) => s.id === order!.staffId)?.name ?? session.staff?.name" class="shadow-2" />
  </div>
</template>
