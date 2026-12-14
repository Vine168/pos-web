<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import type { Payment } from '@/api/types'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import type { IconName } from '@/components/ui/icons'
import Spinner from '@/components/ui/Spinner.vue'
import CashPanel, { type CashTender } from '@/components/pay/CashPanel.vue'
import KhqrPanel from '@/components/pay/KhqrPanel.vue'
import { formatKhr, formatRate, formatUsd } from '@/core/money'
import { formatTime } from '@/core/format'
import { uuid } from '@/core/uuid'
import { tr } from '@/i18n'
import { useCart } from '@/stores/cart'
import { useCustomerDisplay } from '@/stores/customerDisplay'
import { useDevice } from '@/stores/device'
import { useOrders } from '@/stores/orders'
import { usePaymentResult } from '@/stores/payment'
import { usePrint, type ReceiptTender } from '@/stores/print'
import { useSettings } from '@/stores/settings'
import { useSync } from '@/stores/sync'

/** POS-Cash / POS-KHQR / split: 400px left panel (due, rate, method), method panel on the right. */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const orders = useOrders()
const cart = useCart()
const device = useDevice()
const sync = useSync()
const cfd = useCustomerDisplay()
const result = usePaymentResult()
const printer = usePrint()
const { settings } = useSettings()

type Method = 'cash' | 'khqr' | 'split'
const id = computed(() => String(route.params.id))
const order = computed(() => orders.get(id.value))
const method = ref<Method>(route.query.method === 'khqr' ? 'khqr' : 'cash')
/** Split: cash first, then KHQR for the rest (the bank QR always charges the whole balance). */
const splitStep = ref<'cash' | 'khqr'>('cash')
const busy = ref(false)
const error = ref<string | null>(null)
const loading = ref(false)

onMounted(async () => {
  if (!order.value) {
    loading.value = true
    await orders.fetch(id.value).catch(() => null)
    loading.value = false
  }
  // Already paid (e.g. confirmed while away): nothing to take, show the result.
  const o = order.value
  if (o && o.status === 'paid' && o.dueCents === 0) {
    if (cart.state.id === o.id) cart.newOrder()
    void router.replace({ name: 'done', params: { id: o.id } })
    return
  }
  if (o) cfd.order(o)
})

const paidSoFar = computed(() => (order.value ? order.value.paidCents : 0))
const methods = computed<{ value: Method; label: string; help: string; icon: IconName; disabled?: string | null }[]>(() => [
  { value: 'cash', label: t('pay.cash'), help: t('pay.cashHelp'), icon: 'cash' },
  { value: 'khqr', label: t('pay.khqr'), help: t('pay.khqrHelp'), icon: 'qr', disabled: sync.online ? null : t('pay.needsInternet') },
  { value: 'split', label: t('pay.split'), help: t('pay.splitHelp'), icon: 'split' },
])
const showKhqr = computed(() => method.value === 'khqr' || (method.value === 'split' && splitStep.value === 'khqr'))

watch(
  () => order.value?.status,
  (status) => {
    if (status === 'paid' && order.value && order.value.dueCents === 0 && !busy.value) void finish(null)
  },
)

function backToOrder() {
  if (order.value && cart.state.id !== order.value.id) cart.loadOrder(order.value)
  void router.push({ name: 'sell' })
}

async function takeCash(tender: CashTender) {
  const o = order.value
  if (!o) return
  busy.value = true
  error.value = null
  try {
    const s = tender.settlement
    const res = await orders.pay(
      o.id,
      { id: uuid(), method: 'cash', tendered_usd_cents: tender.tenderedUsdCents, tendered_khr: tender.tenderedKhr, change_usd_cents: tender.changeInUsdCents },
      { applied_usd_cents: s.appliedUsdCents, tendered_usd_cents: tender.tenderedUsdCents, tendered_khr: tender.tenderedKhr, change_usd_cents: s.changeUsdCents, change_khr: s.changeKhr },
    )
    if (res.error) {
      error.value = t('pay.syncFailed', { message: res.error.firstError() })
      return
    }
    const tenderInfo = { method: 'cash', receivedUsdCents: tender.tenderedUsdCents, receivedKhr: tender.tenderedKhr, changeKhr: s.changeKhr, changeUsdCents: s.changeUsdCents }
    if (s.settlesInFull) {
      result.set({ ...tenderInfo, orderId: o.id, at: new Date().toISOString(), savedOffline: !res.confirmed })
      await finish(tenderInfo)
    } else {
      splitStep.value = 'khqr'
    }
  } finally {
    busy.value = false
  }
}

async function onKhqrPaid(p: Payment) {
  await orders.fetch(id.value).catch(() => null)
  const o = order.value
  if (o && o.dueCents > 0) {
    // Part of a split: more to take.
    splitStep.value = 'cash'
    method.value = 'cash'
    return
  }
  const prev = result.forOrder(id.value)
  result.set({
    method: prev && method.value === 'split' ? 'split' : 'khqr',
    receivedUsdCents: prev?.receivedUsdCents ?? 0,
    receivedKhr: prev?.receivedKhr ?? 0,
    changeKhr: prev?.changeKhr ?? 0,
    changeUsdCents: prev?.changeUsdCents ?? 0,
    orderId: id.value,
    at: new Date().toISOString(),
    savedOffline: false,
    confirmedAt: p.confirmed_at,
  })
  await finish({ method: 'khqr', receivedUsdCents: 0, receivedKhr: 0, changeKhr: 0, changeUsdCents: 0 })
}

async function finish(tender: ReceiptTender | null) {
  const o = order.value
  if (!o) return
  cfd.paid(o)
  if (cart.state.id === o.id) cart.newOrder()
  await router.replace({ name: 'done', params: { id: o.id } })
  if (settings.autoPrintReceipt) void printer.print({ kind: 'receipt', orderId: o.id, tender })
}

function pick(m: Method) {
  method.value = m
  splitStep.value = 'cash'
  error.value = null
}
</script>

<template>
  <div v-if="!order" class="flex flex-1 items-center justify-center">
    <Spinner v-if="loading" tone="dark" />
    <EmptyState v-else icon="alert" :title="t('errors.generic')"><Btn :to="{ name: 'sell' }">{{ t('pay.backToOrder') }}</Btn></EmptyState>
  </div>
  <template v-else>
    <div class="flex w-[400px] flex-none flex-col gap-[18px] overflow-y-auto border-r border-line-default bg-bg-surface px-6 py-5">
      <Btn size="sm" variant="ghost" icon="chevron-left" class="-ml-2 self-start !px-2" @click="backToOrder">{{ t('pay.backToOrder') }}</Btn>
      <div class="flex flex-col gap-1">
        <span class="text-[14px] text-ink-500">{{ t('pay.amountDue', { number: order.displayNumber ?? '—' }) }}</span>
        <span class="num inline-flex items-baseline gap-3 whitespace-nowrap">
          <span class="text-[40px] font-bold">{{ formatUsd(order.dueCents) }}</span>
          <span class="text-[22px] font-medium text-ink-500">{{ formatKhr(order.dueKhr) }}</span>
        </span>
        <span class="num text-[13px] text-ink-500">{{ device.rateSetAt ? t('common.rateSetAt', { rate: formatRate(order.rate), when: formatTime(device.rateSetAt) }) : t('common.rate', { rate: formatRate(order.rate) }) }}</span>
        <span v-if="paidSoFar" class="num text-[13px] font-semibold text-success-text">{{ t('pay.alreadyPaid', { amount: formatUsd(paidSoFar) }) }}</span>
      </div>
      <div role="radiogroup" :aria-label="t('pay.methods')" class="flex flex-col gap-2">
        <button v-for="m in methods" :key="m.value" type="button" role="radio" :aria-checked="method === m.value" :disabled="!!m.disabled"
          class="flex h-16 items-center gap-3 rounded-control px-4 text-[17px]"
          :class="m.disabled ? 'cursor-not-allowed border border-line-default bg-bg-surface2 text-ink-500'
            : method === m.value ? 'border-2 border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border border-line-strong bg-bg-surface font-medium'"
          @click="pick(m.value)">
          <Icon :name="m.icon" :size="22" />{{ m.label }}<span class="flex-1" />
          <span class="text-[13px] font-medium" :class="m.disabled ? 'text-warning-text' : 'text-ink-500'">{{ m.disabled ?? m.help }}</span>
        </button>
      </div>
      <div class="flex-1" />
      <Banner v-if="!sync.online" tone="warning" icon="cloud-off"><b>{{ t('pay.offline') }}</b> {{ t('pay.offlineBanner') }}</Banner>
      <div v-if="showKhqr" class="flex items-start gap-2.5 rounded-card bg-bg-surface2 p-3.5 text-[14px] text-ink-700">
        <Icon name="monitor" :size="18" class="mt-0.5 flex-none" />{{ t('khqr.sameOnDisplay') }}
      </div>
      <div v-else class="num flex flex-col gap-1.5 rounded-card bg-bg-surface2 p-3.5 text-[14px]">
        <div v-for="l in order.lines" :key="l.id" class="flex justify-between gap-2"><span class="truncate">{{ l.qty }} × {{ tr(l.name) }}</span><span>{{ formatUsd(l.totalCents) }}</span></div>
        <div v-if="order.discountCents" class="flex justify-between gap-2"><span>{{ t('sell.discountLine') }}</span><span>{{ formatUsd(-order.discountCents) }}</span></div>
      </div>
    </div>

    <div class="flex min-w-0 flex-1 flex-col">
      <Banner v-if="error" tone="danger" icon="alert" role="alert" class="mx-6 mt-4">{{ error }}</Banner>
      <div v-if="method === 'split'" class="mx-6 mt-4 rounded-card bg-bg-surface2 p-3 text-[13px] text-ink-700">{{ t('pay.splitNote') }}</div>
      <KhqrPanel v-if="showKhqr && order.dueCents > 0" :key="`${order.id}-${splitStep}`" :order="order" @paid="onKhqrPaid" @pay-cash="pick('cash')" @cancel="pick('cash')" />
      <CashPanel v-else-if="order.dueCents > 0" :key="`cash-${order.dueCents}`" :due-cents="order.dueCents" :due-khr="order.dueKhr" :rate="order.rate"
        :rounding="order.server?.khr_rounding ?? device.rounding" :part="method === 'split'" :busy="busy" @take="takeCash" />
    </div>
  </template>
</template>
