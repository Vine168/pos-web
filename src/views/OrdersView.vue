<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import type { OrderSource } from '@/api/types'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Chip from '@/components/ui/Chip.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import Segmented from '@/components/ui/Segmented.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import SourceLabel from '@/components/ui/SourceLabel.vue'
import TextField from '@/components/ui/TextField.vue'
import OrderStatusBadge from '@/components/orders/OrderStatusBadge.vue'
import { formatKhr, formatUsd } from '@/core/money'
import { formatShortDate, formatTime } from '@/core/format'
import { tr } from '@/i18n'
import { ApprovalCancelled, useApproval } from '@/stores/approval'
import { useCart } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { ApprovalNeedsOnline, useOrders, type OrderView } from '@/stores/orders'
import { usePrint } from '@/stores/print'
import { useQr } from '@/stores/qr'
import { useToast } from '@/stores/toast'

/** POS-Orders: 440px list (search, All / Open / Refunded, source chips) and the order on the right. */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const orders = useOrders()
const device = useDevice()
const cart = useCart()
const approval = useApproval()
const printer = usePrint()
const toast = useToast()
const qr = useQr()

const query = ref('')
const filter = ref<'all' | 'open' | 'refunded'>('all')
const source = ref<OrderSource | 'all'>('all')
const today = new Date().toISOString().slice(0, 10)
const date = ref<string>(today)
const voiding = ref(false)
const voidReason = ref('')
const voidBusy = ref(false)

onMounted(() => void load())
watch(date, () => void load())

async function load() {
  await orders.refresh(date.value === today ? {} : { business_date: date.value })
}

const forDate = computed(() =>
  orders.views.filter((o) => (o.server?.business_date ? o.server.business_date === date.value : date.value === today)),
)
const counts = computed(() => ({
  all: forDate.value.length,
  open: forDate.value.filter((o) => o.status === 'open' || o.status === 'sent').length,
  refunded: forDate.value.filter((o) => o.refundedCents > 0).length,
  qr: forDate.value.filter((o) => o.source === 'qr').length,
}))
const list = computed(() => {
  const q = query.value.trim().toLowerCase()
  return forDate.value.filter((o) => {
    if (filter.value === 'open' && !(o.status === 'open' || o.status === 'sent')) return false
    if (filter.value === 'refunded' && o.refundedCents === 0) return false
    if (source.value !== 'all' && o.source !== source.value) return false
    if (!q) return true
    const table = device.tableName(o.tableId)?.toLowerCase() ?? ''
    return (o.displayNumber ?? '').toLowerCase().includes(q) || table.includes(q) || formatUsd(o.totalCents).includes(q)
  })
})
const selected = computed<OrderView | null>(() => (route.params.id ? orders.get(String(route.params.id)) : null))
const staffName = (id: number | null) => device.staff.find((s) => s.id === id)?.name ?? ''
const methodsOf = (o: OrderView) => {
  const m = new Set([...(o.server?.payments ?? []).filter((p) => p.status === 'confirmed').map((p) => p.method), ...o.localPayments.map((p) => p.method)])
  return [...m].map((x) => t(`method.${x}`)).join(' + ')
}
const where = (o: OrderView) => device.tableName(o.tableId) ? t('sell.table', { name: device.tableName(o.tableId)! }) : t(`orderType.${o.type}`)

function pick(o: OrderView) {
  void router.replace({ name: 'orders', params: { id: o.id } })
  if (o.server) void orders.fetch(o.id).catch(() => null)
}

function openInCart(o: OrderView) {
  cart.loadOrder(o)
  void router.push({ name: 'sell' })
}

async function confirmVoid() {
  const o = selected.value
  if (!o || !voidReason.value.trim()) return
  voidBusy.value = true
  try {
    await approval.run(t('approval.void', { number: o.displayNumber ?? '', total: formatUsd(o.totalCents), reason: voidReason.value.trim() }), (a) =>
      orders.voidOrder(o.id, voidReason.value.trim(), a ?? null),
    )
    if (cart.state.id === o.id) cart.newOrder()
    toast.show(t('orders.voided'), { icon: 'check' })
    voiding.value = false
    voidReason.value = ''
  } catch (e) {
    if (!(e instanceof ApprovalCancelled)) {
      toast.show(e instanceof ApprovalNeedsOnline ? t('manager.needsOnline') : e instanceof ApiError ? e.firstError() : t('errors.generic'), { tone: 'danger', icon: 'alert' })
    }
  } finally {
    voidBusy.value = false
  }
}
</script>

<template>
  <div class="flex w-[440px] flex-none flex-col border-r border-line-default bg-bg-surface">
    <div class="flex flex-col gap-2.5 border-b border-line-default px-4 py-3.5">
      <label class="flex h-12 items-center gap-2.5 rounded-control border border-line-strong px-3.5 focus-within:border-brand-600 focus-within:ring-[3px] focus-within:ring-brand-100">
        <Icon name="search" :size="18" class="text-ink-500" />
        <input v-model="query" type="search" :placeholder="t('orders.search')" :aria-label="t('orders.search')" class="min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none" />
      </label>
      <Segmented v-model="filter" :options="[
        { value: 'all', label: t('orders.all', { n: counts.all }) },
        { value: 'open', label: t('orders.open', { n: counts.open }) },
        { value: 'refunded', label: t('orders.refunded', { n: counts.refunded }) },
      ]" />
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-[12px] font-semibold text-ink-500">{{ t('orders.sourceLabel') }}</span>
        <Chip :height="32" class="!px-2.5 !text-[13px]" :on="source === 'all'" @click="source = 'all'">{{ t('sell.all') }}</Chip>
        <Chip v-for="s in (['pos', 'waiter', 'qr'] as const)" :key="s" :height="32" class="!px-2.5 !text-[13px]" :on="source === s" @click="source = s">
          <Icon :name="s === 'pos' ? 'store' : s === 'waiter' ? 'user' : 'qr'" :size="13" />{{ t(`source.${s}`) }}<template v-if="s === 'qr' && counts.qr"> · {{ counts.qr }}</template>
        </Chip>
        <span class="flex-1" />
        <label class="flex items-center gap-1 text-[12px] text-ink-500">
          {{ date === today ? t('orders.thisShift') : formatShortDate(date) }}
          <input v-model="date" type="date" :max="today" :aria-label="t('orders.earlier')" class="h-8 w-8 cursor-pointer opacity-60" />
        </label>
      </div>
      <RouterLink v-if="qr.newCount" :to="{ name: 'qr' }" class="flex h-11 items-center gap-2 rounded-control bg-brand-50 px-3 text-[14px] font-semibold text-brand-700 no-underline">
        <Icon name="qr" :size="18" />{{ t('qr.queue', { n: qr.newCount }) }}<span class="flex-1" /><Icon name="chevron-right" :size="18" />
      </RouterLink>
    </div>
    <Banner v-if="orders.loadError" tone="warning" icon="cloud-off" class="m-3">{{ t('orders.loadFailed') }} · {{ t('orders.loadFailedHelp') }}</Banner>
    <div class="min-h-0 flex-1 overflow-y-auto">
      <template v-if="orders.loading && list.length === 0">
        <div v-for="i in 6" :key="i" class="flex flex-col gap-2 border-b border-neutral-soft px-4 py-3.5"><Skeleton width="40%" :height="14" /><Skeleton width="60%" /></div>
      </template>
      <EmptyState v-else-if="list.length === 0" icon="list" tone="neutral" :title="t('orders.empty')" />
      <button v-for="o in list" :key="o.id" type="button" :aria-pressed="selected?.id === o.id"
        class="flex w-full items-center gap-3 border-b border-l-[3px] border-b-neutral-soft px-4 py-3 text-left"
        :class="selected?.id === o.id ? 'border-l-brand-600 bg-brand-25' : 'border-l-transparent bg-bg-surface hover:bg-bg-surface2'" @click="pick(o)">
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="flex items-center gap-2">
            <span class="num font-bold">{{ o.source === 'qr' ? `QR #${o.displayNumber ?? ''}` : `#${o.displayNumber ?? '—'}` }}</span>
            <span class="num text-[13px] text-ink-500">{{ formatTime(o.openedAt) }}</span>
            <SourceLabel :source="o.source" />
          </span>
          <span class="truncate text-[13px] text-ink-500">{{ where(o) }}<template v-if="methodsOf(o)"> · {{ methodsOf(o) }}</template></span>
        </div>
        <div class="flex flex-col items-end gap-1">
          <span class="num font-semibold">{{ formatUsd(o.totalCents) }}</span>
          <OrderStatusBadge :order="o" size="sm" />
        </div>
      </button>
    </div>
  </div>

  <div class="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-7 py-5">
    <EmptyState v-if="!selected" icon="list" tone="neutral" :title="t('orders.pick')" class="my-auto" />
    <template v-else>
      <div class="flex items-start justify-between gap-4">
        <div class="flex flex-col gap-1">
          <span class="flex items-center gap-2.5">
            <span class="num text-[26px] font-bold">#{{ selected.displayNumber ?? '—' }}</span>
            <OrderStatusBadge :order="selected" />
          </span>
          <span class="flex flex-wrap items-center gap-2 text-[14px] text-ink-500">
            <SourceLabel :source="selected.source" />
            {{ t('orders.meta', { when: `${formatShortDate(selected.openedAt)} ${formatTime(selected.openedAt)}`, type: where(selected), staff: staffName(selected.staffId) }) }}
          </span>
        </div>
        <span class="num inline-flex items-baseline gap-2 whitespace-nowrap">
          <span class="text-[26px] font-bold">{{ formatUsd(selected.totalCents) }}</span>
          <span class="text-[18px] font-medium text-ink-500">{{ formatKhr(selected.totalKhr) }}</span>
        </span>
      </div>

      <div class="rounded-card border border-line-default bg-bg-surface px-[18px] py-1">
        <div v-for="l in selected.lines" :key="l.id" class="flex gap-3 border-b border-neutral-soft py-3 last:border-0">
          <span class="num w-7 font-semibold">{{ l.qty }}×</span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="font-semibold" :class="l.kitchenStatus === 'cancelled' && 'text-ink-500 line-through'">{{ tr(l.name) }}</span>
            <span v-if="l.variantName || l.modifiers.length || l.notes" class="text-[13px] text-ink-500">{{ [l.variantName ? tr(l.variantName) : null, ...l.modifiers.map((m) => tr(m)), l.notes].filter(Boolean).join(' · ') }}</span>
          </span>
          <span class="num" :class="l.kitchenStatus === 'cancelled' && 'text-ink-500 line-through'">{{ formatUsd(l.totalCents) }}</span>
        </div>
      </div>

      <div class="flex flex-col gap-2 rounded-card border border-line-default bg-bg-surface px-[18px] py-3.5 text-[14px]">
        <div v-if="selected.discountCents" class="num flex justify-between"><span>{{ t('sell.discountLine') }}</span><span>{{ formatUsd(-selected.discountCents) }}</span></div>
        <div v-for="p in (selected.server?.payments ?? []).filter((x) => x.status === 'confirmed')" :key="p.id" class="num flex justify-between">
          <span class="flex items-center gap-2"><Icon :name="p.method === 'khqr' ? 'qr' : 'cash'" :size="16" />{{ t('orders.paymentLine', { method: t(`method.${p.method}`), time: formatTime(p.confirmed_at ?? p.created_at) }) }}</span>
          <span>{{ formatUsd(p.amount_usd_cents) }}</span>
        </div>
        <div v-for="p in selected.localPayments" :key="p.id" class="num flex justify-between">
          <span class="flex items-center gap-2"><Icon name="cloud-off" :size="16" />{{ t('orders.paymentLine', { method: t(`method.${p.method}`), time: formatTime(p.created_at) }) }}</span>
          <span>{{ formatUsd(p.applied_usd_cents) }}</span>
        </div>
        <div v-for="r in selected.server?.refunds ?? []" :key="r.id" class="num flex justify-between gap-3">
          <span class="flex min-w-0 items-center gap-2"><Icon name="refund" :size="16" /><span class="truncate">{{ t('orders.refundSent', { amount: r.amount_khr ? formatKhr(r.amount_khr) : formatUsd(r.amount_usd_cents), method: r.method === 'cash' ? t('refund.cashFromDrawer') : t('refund.bank') }) }} · {{ r.reason }}</span></span>
          <span>{{ formatUsd(-r.amount_usd_cents) }}</span>
        </div>
        <div v-if="selected.paidCents === 0 && selected.status !== 'voided'" class="text-ink-500">{{ t('orders.unpaid') }}</div>
        <div class="num flex justify-between border-t border-neutral-soft pt-2 font-bold"><span>{{ t('orders.net') }}</span><span>{{ formatUsd(selected.paidCents - selected.refundedCents) }}</span></div>
      </div>

      <div class="flex-1" />
      <div class="flex flex-wrap gap-2.5">
        <Btn class="!h-14" icon="printer" @click="printer.print({ kind: 'receipt', orderId: selected.id })">{{ t('orders.reprint') }}</Btn>
        <span class="flex-1" />
        <template v-if="selected.status === 'open' || selected.status === 'sent'">
          <Btn v-if="selected.paidCents === 0" class="!h-14" variant="danger-soft" icon="x-circle" @click="voiding = true">{{ t('orders.void') }}</Btn>
          <Btn class="!h-14" icon="edit" @click="openInCart(selected)">{{ t('orders.open_') }}</Btn>
          <Btn class="!h-14" variant="primary" icon="cash" :to="{ name: 'pay', params: { id: selected.id } }">{{ t('orders.pay', { amount: formatUsd(selected.dueCents) }) }}</Btn>
        </template>
        <Btn v-else-if="(selected.status === 'paid' || selected.refundedCents > 0) && selected.paidCents > selected.refundedCents" class="!h-14" variant="danger-soft" icon="refund"
          :to="{ name: 'refund', params: { id: selected.id } }">{{ selected.refundedCents ? t('orders.refundMore') : t('orders.refund') }}</Btn>
      </div>
      <span class="text-[13px] text-ink-500">{{ t('orders.voidHint') }}</span>
    </template>
  </div>

  <ConfirmDialog v-if="voiding && selected" :title="t('orders.voidTitle', { number: selected.displayNumber ?? '' })"
    :body="t('orders.voidBody', { items: t('common.items', { n: selected.lines.length }, selected.lines.length), total: formatUsd(selected.totalCents) })"
    :confirm="t('orders.void')" :cancel="t('orders.keep')" danger :loading="voidBusy" @confirm="confirmVoid" @cancel="voiding = false">
    <TextField v-model="voidReason" :label="t('orders.voidReason')" :maxlength="255" />
  </ConfirmDialog>
</template>
