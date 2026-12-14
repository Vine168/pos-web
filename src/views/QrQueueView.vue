<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import Btn from '@/components/ui/Btn.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import SourceLabel from '@/components/ui/SourceLabel.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import RejectQrDialog from '@/components/pos/RejectQrDialog.vue'
import { formatKhr, formatUsd } from '@/core/money'
import { formatCountdown, formatTime } from '@/core/format'
import { useNow } from '@/composables/useNow'
import { tr } from '@/i18n'
import { useCart } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { useOrders, type OrderView } from '@/stores/orders'
import { useQr } from '@/stores/qr'
import { useToast } from '@/stores/toast'

/**
 * POS-QR-Queue: waiting QR orders (oldest first) then accepted ones still in
 * the kitchen; the selected order on the right with Reject / Edit / Send / Pay.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const orders = useOrders()
const device = useDevice()
const cart = useCart()
const qr = useQr()
const toast = useToast()
const now = useNow()
const backOffice = import.meta.env.VITE_BACK_OFFICE_URL || '/office'

const rejecting = ref(false)
const sending = ref<string | null>(null)

onMounted(() => void orders.refresh({ source: 'qr' }).catch(() => null))

const waitingIds = computed(() => new Set(qr.waiting.map((o) => o.id)))
const list = computed<OrderView[]>(() => [...qr.waiting, ...qr.accepted.filter((o) => !waitingIds.value.has(o.id))])
const selected = computed<OrderView | null>(() => {
  const id = route.params.id ? String(route.params.id) : null
  return (id ? orders.get(id) : null) ?? qr.waiting[0] ?? null
})
const isWaiting = (o: OrderView) => waitingIds.value.has(o.id)
const isPaid = (o: OrderView) => o.totalCents > 0 && o.dueCents === 0
const where = (o: OrderView) => {
  const table = device.tableName(o.tableId)
  return table ? t('sell.table', { name: table }) : t('qr.counter')
}
const summary = (o: OrderView) =>
  o.lines
    .filter((l) => l.kitchenStatus !== 'cancelled')
    .map((l) => `${l.qty} ${tr(l.name)}`)
    .join(', ')
const waited = (o: OrderView) => formatCountdown(Math.max(0, now.value - new Date(o.openedAt).getTime()))
const number = (o: OrderView) => `#${o.displayNumber ?? ''}`

function pick(o: OrderView) {
  void router.replace({ name: 'qr', params: { id: o.id } })
  if (o.server) void orders.fetch(o.id).catch(() => null)
}

async function accept(o: OrderView) {
  sending.value = o.id
  try {
    const outcome = await orders.sendToKitchen(o.id)
    if (outcome.error) throw outcome.error
    qr.dismiss(o.id)
    toast.show(t('qr.accepted', { number: number(o) }), { icon: 'send' })
  } catch (e) {
    toast.show(e instanceof ApiError ? e.firstError() : t('errors.generic'), { tone: 'danger', icon: 'alert' })
  } finally {
    sending.value = null
  }
}

function edit(o: OrderView) {
  rejecting.value = false
  qr.dismiss(o.id)
  cart.loadOrder(o)
  void router.push({ name: 'sell' })
}

function pay(o: OrderView) {
  qr.dismiss(o.id)
  void router.push({ name: 'pay', params: { id: o.id } })
}

function rejected() {
  rejecting.value = false
  void router.replace({ name: 'qr' })
}
</script>

<template>
  <div class="flex w-[440px] flex-none flex-col border-r border-line-default bg-bg-surface">
    <div class="flex flex-col gap-2.5 border-b border-line-default px-4 py-3.5">
      <div role="tablist" class="flex gap-[3px] rounded-control bg-neutral-soft p-[3px]">
        <RouterLink :to="{ name: 'orders' }" role="tab" aria-selected="false"
          class="flex h-[38px] flex-1 items-center justify-center rounded-[8px] text-[14px] font-semibold text-ink-700 no-underline">
          {{ t('qr.allOrders') }}
        </RouterLink>
        <span role="tab" aria-selected="true"
          class="flex h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-bg-surface text-[14px] font-semibold text-ink-900 shadow-1">
          <Icon name="qr" :size="16" />{{ t('qr.queue', { n: qr.newCount }) }}
        </span>
      </div>
      <div class="flex items-center gap-2 text-[13px] text-ink-700">
        <Icon name="sliders" :size="16" />{{ t('qr.manual') }} ·
        <a :href="backOffice" target="_blank" rel="noopener">{{ t('qr.change') }}</a>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <EmptyState v-if="list.length === 0" icon="qr" tone="neutral" :title="t('qr.empty')" />
      <div v-for="o in list" :key="o.id" role="button" tabindex="0" :aria-pressed="selected?.id === o.id"
        class="flex cursor-pointer flex-col gap-2 border-b border-l-[3px] border-b-neutral-soft px-4 py-3"
        :class="selected?.id === o.id ? 'border-l-brand-600 bg-brand-25' : 'border-l-transparent bg-bg-surface hover:bg-bg-surface2'"
        @click="pick(o)" @keydown.enter.self="pick(o)">
        <div class="flex items-center justify-between gap-2">
          <span class="flex items-center gap-2">
            <SourceLabel source="qr" :detail="number(o)" />
            <span class="font-bold">{{ where(o) }}</span>
          </span>
          <span class="num font-bold">{{ formatUsd(o.totalCents) }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="truncate text-[13px] text-ink-500">{{ summary(o) }}</span>
          <StatusBadge v-if="isPaid(o)" status="paid" size="sm" />
          <StatusBadge v-else status="pending" :label="t('qr.unpaidCounter')" size="sm" />
        </div>
        <div class="flex items-center justify-between gap-2">
          <StatusBadge v-if="isWaiting(o)" status="waiting" :label="t('qr.waiting', { time: waited(o) })" size="sm" />
          <StatusBadge v-else status="sent" size="sm" />
          <Btn v-if="isWaiting(o) && isPaid(o)" size="sm" variant="primary" icon="send" class="!h-10"
            :loading="sending === o.id" @click.stop="accept(o)">
            {{ t('qr.accept') }}
          </Btn>
        </div>
      </div>
      <div class="px-4 py-3.5 text-[13px] text-ink-500">{{ t('qr.stayHint') }}</div>
    </div>
  </div>

  <div class="flex min-w-0 flex-1 flex-col gap-3.5 overflow-y-auto px-7 py-5">
    <EmptyState v-if="!selected" icon="qr" tone="neutral" :title="t('qr.pick')" class="my-auto" />
    <template v-else>
      <div class="flex items-start justify-between gap-4">
        <div class="flex flex-col gap-1.5">
          <span class="flex items-center gap-2.5">
            <SourceLabel source="qr" :detail="number(selected)" />
            <span class="text-[24px] font-bold">{{ where(selected) }}</span>
          </span>
          <span class="text-[14px] text-ink-500">{{ t('qr.placed', { time: formatTime(selected.openedAt) }) }}</span>
        </div>
        <div class="flex flex-col items-end gap-1.5">
          <span class="num inline-flex items-baseline gap-2 whitespace-nowrap">
            <span class="text-[24px] font-bold text-ink-900">{{ formatUsd(selected.totalCents) }}</span>
            <span class="text-[16px] font-medium text-ink-500">{{ formatKhr(selected.totalKhr) }}</span>
          </span>
          <StatusBadge v-if="isPaid(selected)" status="paid" />
          <StatusBadge v-else status="pending" :label="t('qr.unpaidPayCounter')" />
        </div>
      </div>

      <div class="rounded-card border border-line-default bg-bg-surface px-[18px] py-1">
        <div v-for="l in selected.lines" :key="l.id" class="flex gap-3 border-b border-neutral-soft py-3 last:border-0">
          <span class="num w-6 font-semibold">{{ l.qty }}×</span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="font-semibold" :class="l.kitchenStatus === 'cancelled' && 'text-ink-500 line-through'">{{ tr(l.name) }}</span>
            <span v-if="l.variantName || l.modifiers.length || l.notes" class="text-[13px] text-ink-500">
              {{ [l.variantName ? tr(l.variantName) : null, ...l.modifiers.map((m) => tr(m)), l.notes].filter(Boolean).join(' · ') }}
            </span>
          </span>
          <span class="num">{{ formatUsd(l.totalCents) }}</span>
        </div>
      </div>

      <div v-if="selected.notes" class="flex gap-2.5 rounded-control bg-bg-surface2 px-3.5 py-3 text-[14px]">
        <Icon name="note" :size="18" class="flex-none text-ink-500" /><span>“{{ selected.notes }}”</span>
      </div>
      <div v-if="isWaiting(selected) && !isPaid(selected)" class="flex gap-2.5 rounded-control bg-warning-soft px-3.5 py-3 text-[14px] text-warning-text">
        <Icon name="info" :size="18" class="flex-none" /><span>{{ t('qr.toldWait') }}</span>
      </div>

      <div class="flex-1" />
      <div class="flex flex-wrap items-center gap-2.5">
        <template v-if="isWaiting(selected) && !isPaid(selected)">
          <Btn variant="danger-soft" icon="x-circle" class="!h-14" @click="rejecting = true">{{ t('qr.reject') }}</Btn>
          <Btn icon="edit" class="!h-14" @click="edit(selected)">{{ t('qr.editItems') }}</Btn>
        </template>
        <Btn v-if="isPaid(selected) && selected.server" icon="refund" class="!h-14"
          @click="router.push({ name: 'refund', params: { id: selected.id } })">
          {{ t('orders.refund') }}
        </Btn>
        <Btn v-if="isWaiting(selected)" icon="send" class="!h-14" :loading="sending === selected.id" @click="accept(selected)">
          {{ t('qr.sendNow') }}
        </Btn>
        <span class="flex-1" />
        <Btn v-if="selected.dueCents > 0" variant="primary" size="lg" class="!h-16 min-w-[260px]" @click="pay(selected)">
          {{ t('qr.takePayment', { amount: formatUsd(selected.dueCents) }) }}
        </Btn>
      </div>
      <span class="text-[13px] text-ink-500">{{ t('qr.editHint') }}</span>
    </template>
  </div>

  <RejectQrDialog v-if="rejecting && selected" :order="selected" :where="where(selected)"
    @close="rejecting = false" @done="rejected" @edit="edit(selected)" />
</template>
