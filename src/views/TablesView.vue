<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import type { DiningTable } from '@/api/types'
import Btn from '@/components/ui/Btn.vue'
import Chip from '@/components/ui/Chip.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import Modal from '@/components/ui/Modal.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import KitchenLineBadge from '@/components/tables/KitchenLineBadge.vue'
import type { IconName } from '@/components/ui/icons'
import { useNow } from '@/composables/useNow'
import { formatKhr, formatUsd } from '@/core/money'
import { TABLE_STATES, type TableState } from '@/core/tables'
import { tr } from '@/i18n'
import { useCart } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { ApprovalNeedsOnline, useOrders, type OrderView } from '@/stores/orders'
import { usePrint } from '@/stores/print'
import { useTables } from '@/stores/tables'
import { useToast } from '@/stores/toast'

/** POS-Tables: floor chips, the tables in their state, the selected table's ticket in a 392px aside. */
const { t } = useI18n()
const router = useRouter()
const device = useDevice()
const orders = useOrders()
const cart = useCart()
const tables = useTables()
const printer = usePrint()
const toast = useToast()
const now = useNow(30_000)

const floor = ref<string | null>(tables.floors[0]?.name ?? null)
const selectedId = ref<number | null>(null)
const ticketIndex = ref(0)
const moving = ref(false)
const moveTo = ref<number | null>(null)
const merging = ref(false)
const mergeFrom = ref<number | null>(null)
const busy = ref(false)

onMounted(() => void orders.refresh().catch(() => null))
watch(selectedId, () => (ticketIndex.value = 0))

const visible = computed(() => device.tables.filter((tb) => (tb.floor ?? null) === floor.value))
const selected = computed<DiningTable | null>(() => device.tables.find((tb) => tb.id === selectedId.value) ?? null)
const tickets = computed(() => (selected.value ? tables.ordersOf(selected.value.id) : []))
const ticket = computed<OrderView | null>(() => tickets.value[ticketIndex.value] ?? tickets.value[0] ?? null)
const minutes = (o: OrderView) => Math.max(0, Math.floor((now.value - new Date(o.openedAt).getTime()) / 60_000))
const staffName = (id: number | null) => device.staff.find((s) => s.id === id)?.name ?? ''
const serviceRate = computed(() => {
  const bp = ticket.value?.server?.service_charge_bp ?? device.tenant?.service_charge_bp ?? 0
  return `${(bp / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`
})

const look: Record<TableState, { box: string; text: string; icon: IconName | null }> = {
  free: { box: 'bg-bg-surface border-line-strong', text: 'text-ink-500 font-normal', icon: null },
  seated: { box: 'bg-bg-surface2 border-ink-500', text: 'text-ink-700', icon: 'user' },
  kitchen: { box: 'bg-info-soft border-info-fill', text: 'text-info-text', icon: 'flame' },
  served: { box: 'bg-brand-50 border-brand-600', text: 'text-brand-700', icon: 'check' },
  bill: { box: 'bg-warning-soft border-warning-fill', text: 'text-warning-text', icon: 'bill' },
}
const stateLabel = (s: TableState) => t(`tables.${s === 'kitchen' ? 'inKitchen' : s === 'bill' ? 'billPrinted' : s}`)

function tileMeta(tb: DiningTable): string {
  const list = tables.ordersOf(tb.id)
  if (list.length === 0) return ''
  const first = list[0]!
  const total = list.reduce((a, o) => a + o.totalCents, 0)
  return [`${minutes(first)}m`, total ? formatUsd(total) : null].filter(Boolean).join(' · ')
}

function newTicket() {
  if (!selected.value) return
  cart.newOrder('dine_in')
  cart.setTable(selected.value.id)
  void router.push({ name: 'sell' })
}

function quickOrder() {
  cart.newOrder('takeaway')
  void router.push({ name: 'sell' })
}

function addItems() {
  if (!ticket.value) return
  cart.loadOrder(ticket.value)
  void router.push({ name: 'sell' })
}

function printBill() {
  if (!ticket.value) return
  tables.markBill(ticket.value)
  void printer.print({ kind: 'receipt', orderId: ticket.value.id, bill: true })
}

function fail(e: unknown) {
  const message = e instanceof ApprovalNeedsOnline ? t('tables.needsOnline') : e instanceof ApiError ? e.firstError() : t('errors.generic')
  toast.show(message, { tone: 'danger', icon: 'alert' })
}

const freeTables = computed(() => device.tables.filter((tb) => tables.ordersOf(tb.id).length === 0))
const busyTables = computed(() => device.tables.filter((tb) => tb.id !== selectedId.value && tables.ordersOf(tb.id).length > 0))

async function confirmMove() {
  const o = ticket.value
  const to = device.tables.find((tb) => tb.id === moveTo.value)
  if (!o || !to) return
  busy.value = true
  try {
    const outcome = await orders.save(orders.inputFrom(o, { table_id: to.id, type: 'dine_in' }))
    if (outcome.error) throw outcome.error
    moving.value = false
    moveTo.value = null
    selectedId.value = to.id
    toast.show(t('tables.moved', { name: to.name }), { icon: 'move' })
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}

const mergeSource = computed<OrderView | null>(() => (mergeFrom.value ? (tables.ordersOf(mergeFrom.value)[0] ?? null) : null))
const mergeSourceTable = computed(() => device.tables.find((tb) => tb.id === mergeFrom.value) ?? null)

async function confirmMerge() {
  const from = mergeSource.value
  const into = ticket.value
  if (!from || !into) return
  busy.value = true
  try {
    await orders.moveItems(from.id, { item_ids: from.lines.map((l) => l.id), target_order_id: into.id })
    toast.show(t('tables.merged'), { icon: 'merge' })
    merging.value = false
    mergeFrom.value = null
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex min-w-0 flex-1 flex-col gap-3.5 px-5 py-4">
    <div class="flex items-center justify-between gap-3">
      <div role="tablist" class="flex gap-2 overflow-x-auto">
        <Chip v-for="f in tables.floors" :key="f.name ?? ''" role="tab" :on="floor === f.name" @click="floor = f.name">
          {{ f.name ?? t('tables.noFloor') }}
          <span class="num" :class="floor === f.name ? 'font-medium' : 'text-ink-500'">· {{ f.busy }}/{{ f.all }}</span>
        </Chip>
      </div>
      <Btn variant="primary" icon="plus" @click="quickOrder">{{ t('tables.quickOrder') }}</Btn>
    </div>

    <div class="relative flex min-h-0 flex-1 flex-col rounded-[16px] border border-line-default bg-bg-surface bg-[radial-gradient(var(--color-line-default)_1px,transparent_1px)] bg-size-[24px_24px]">
      <EmptyState v-if="device.tables.length === 0" icon="table" tone="neutral" :title="t('tables.empty')" class="m-auto" />
      <div v-else class="flex min-h-0 flex-1 flex-wrap content-start gap-6 overflow-y-auto p-6">
        <button v-for="tb in visible" :key="tb.id" type="button" :aria-pressed="selectedId === tb.id"
          :aria-label="`${t('tables.title', { name: tb.name })}, ${stateLabel(tables.state(tb.id))}`"
          class="flex h-24 flex-col items-center justify-center gap-0.5 rounded-[14px]"
          :class="[look[tables.state(tb.id)].box, selectedId === tb.id ? 'border-[3px] !border-ink-900' : 'border-2', (tb.seats ?? 0) > 4 ? 'w-[264px]' : 'w-[120px]']"
          @click="selectedId = tb.id">
          <span class="text-[17px] font-bold text-ink-900">{{ tb.name }}</span>
          <span class="flex items-center gap-1 text-[12px] font-semibold" :class="look[tables.state(tb.id)].text">
            <Icon v-if="look[tables.state(tb.id)].icon" :name="look[tables.state(tb.id)].icon!" :size="13" />{{ stateLabel(tables.state(tb.id)) }}
          </span>
          <span v-if="tileMeta(tb)" class="num text-[12px] text-ink-700">{{ tileMeta(tb) }}</span>
        </button>
      </div>
      <div class="flex h-[52px] flex-none items-center gap-[18px] rounded-b-[16px] border-t border-line-default bg-bg-surface px-5">
        <span v-for="s in TABLE_STATES" :key="s" class="flex items-center gap-1.5 text-[13px] text-ink-700">
          <span class="size-3.5 rounded-[4px] border-2" :class="look[s].box" />{{ stateLabel(s) }}
        </span>
        <span class="flex-1" />
        <span class="text-[13px] text-ink-500">{{ t('tables.legendHint') }}</span>
      </div>
    </div>
  </div>

  <aside class="flex w-[392px] flex-none flex-col border-l border-line-default bg-bg-surface">
    <EmptyState v-if="!selected" icon="table" tone="neutral" :title="t('tables.pick')" class="my-auto" />
    <template v-else-if="!ticket">
      <div class="flex flex-col gap-1 border-b border-line-default px-5 py-4">
        <span class="text-[20px] font-bold">{{ t('tables.title', { name: selected.name }) }}</span>
        <span class="text-[13px] text-ink-500">{{ t('tables.free') }}<template v-if="selected.seats"> · {{ t('common.guests', { n: selected.seats }, selected.seats) }}</template></span>
      </div>
      <EmptyState icon="table" tone="neutral" :title="t('tables.seatedNoItems')" class="my-auto" />
      <div class="border-t border-line-default px-5 pt-3 pb-4">
        <Btn variant="primary" icon="plus" class="!h-16 w-full" @click="newTicket">{{ t('tables.newTicket') }}</Btn>
      </div>
    </template>
    <template v-else>
      <div class="flex flex-col gap-1 border-b border-line-default px-5 py-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[20px] font-bold">{{ t('tables.title', { name: selected.name }) }}</span>
          <StatusBadge status="open" :label="t('tables.openFor', { n: minutes(ticket) })" />
        </div>
        <span class="text-[13px] text-ink-500">
          {{ [staffName(ticket.staffId), t('tables.tickets', { number: ticket.displayNumber ?? '—' })].filter(Boolean).join(' · ') }}
        </span>
        <div v-if="tickets.length > 1" class="flex gap-1.5 pt-1">
          <Chip v-for="(o, i) in tickets" :key="o.id" :height="36" class="!px-3 !text-[13px]" :on="ticket.id === o.id" @click="ticketIndex = i">
            #{{ o.displayNumber ?? '—' }}
          </Chip>
        </div>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto px-5">
        <div v-for="l in ticket.lines" :key="l.id" class="flex items-center gap-2.5 border-b border-neutral-soft py-2.5">
          <span class="num w-[22px] font-semibold">{{ l.qty }}×</span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate text-[14px] font-semibold" :class="l.kitchenStatus === 'cancelled' && 'text-ink-500 line-through'">{{ tr(l.name) }}</span>
            <span v-if="l.variantName || l.modifiers.length || l.notes" class="truncate text-[12px] text-ink-500">
              {{ [l.variantName ? tr(l.variantName) : null, ...l.modifiers.map((m) => tr(m)), l.notes].filter(Boolean).join(' · ') }}
            </span>
          </span>
          <KitchenLineBadge :status="l.kitchenStatus" />
          <span class="num w-[52px] text-right text-[14px] font-semibold">{{ formatUsd(l.totalCents) }}</span>
        </div>
      </div>
      <div class="flex flex-col gap-2.5 border-t border-line-default px-5 pt-3 pb-4">
        <div class="num flex flex-col gap-1 text-[14px]">
          <div class="flex justify-between"><span class="text-ink-500">{{ t('common.subtotal') }}</span><span>{{ formatUsd(ticket.subtotalCents) }}</span></div>
          <div v-if="ticket.discountCents" class="flex justify-between"><span class="text-ink-500">{{ t('sell.discountLine') }}</span><span>{{ formatUsd(-ticket.discountCents) }}</span></div>
          <div v-if="ticket.serviceCents" class="flex justify-between"><span class="text-ink-500">{{ t('tables.serviceCharge', { rate: serviceRate }) }}</span><span>{{ formatUsd(ticket.serviceCents) }}</span></div>
        </div>
        <div class="flex items-baseline justify-between">
          <span class="font-semibold">{{ t('common.total') }}</span>
          <span class="num inline-flex items-baseline gap-2 whitespace-nowrap">
            <span class="text-[24px] font-bold text-ink-900">{{ formatUsd(ticket.totalCents) }}</span>
            <span class="text-[17px] font-medium text-ink-500">{{ formatKhr(ticket.totalKhr) }}</span>
          </span>
        </div>
        <div class="grid grid-cols-4 gap-1.5">
          <Btn v-for="a in ([
            { key: 'add', icon: 'plus', run: addItems },
            { key: 'move', icon: 'move', run: () => { moving = true; moveTo = null } },
            { key: 'merge', icon: 'merge', run: () => { merging = true; mergeFrom = null } },
            { key: 'split', icon: 'split', run: () => router.push({ name: 'table-split', params: { tableId: selected!.id }, query: { order: ticket!.id } }) },
          ] as const)" :key="a.key" size="sm" class="!h-14 flex-col !gap-0.5 !px-0 !text-[12px]" @click="a.run">
            <Icon :name="a.icon" :size="18" />{{ t(`tables.${a.key}`) }}
          </Btn>
        </div>
        <div class="flex gap-2">
          <Btn icon="printer" class="!h-16 flex-1" @click="printBill">{{ t('tables.printBill') }}</Btn>
          <Btn variant="primary" class="!h-16 flex-[1.4] !text-[18px]" :disabled="ticket.dueCents === 0" @click="router.push({ name: 'pay', params: { id: ticket.id } })">
            {{ t('tables.pay', { amount: formatUsd(ticket.dueCents) }) }}
          </Btn>
        </div>
      </div>
    </template>
  </aside>

  <Modal v-if="moving && selected" :width="560" :title="t('tables.moveTitle', { name: selected.name })" :subtitle="t('tables.moveHelp')" @close="moving = false">
    <div class="flex flex-wrap gap-2">
      <Chip v-for="tb in device.tables.filter((x) => x.id !== selected!.id)" :key="tb.id" :disabled="!freeTables.includes(tb)" :on="moveTo === tb.id" class="min-w-16" @click="moveTo = tb.id">
        {{ tb.name }}
      </Chip>
    </div>
    <template #footer>
      <span class="flex-1" />
      <Btn @click="moving = false">{{ t('common.cancel') }}</Btn>
      <Btn variant="primary" :disabled="!moveTo" :loading="busy" @click="confirmMove">
        {{ moveTo ? t('tables.moveTo', { name: device.tables.find((x) => x.id === moveTo)?.name ?? '' }) : t('tables.move') }}
      </Btn>
    </template>
  </Modal>

  <Modal v-if="merging && selected && !mergeSource" :width="560" :title="t('tables.mergePick', { name: selected.name })" @close="merging = false">
    <EmptyState v-if="busyTables.length === 0" icon="table" tone="neutral" :title="t('tables.noneToMerge')" />
    <div class="flex flex-wrap gap-2">
      <Chip v-for="tb in busyTables" :key="tb.id" class="min-w-16" @click="mergeFrom = tb.id">{{ tb.name }}</Chip>
    </div>
  </Modal>
  <ConfirmDialog v-if="merging && selected && ticket && mergeSource && mergeSourceTable"
    :title="t('tables.mergeTitle', { from: mergeSourceTable.name, to: selected.name })"
    :body="t('tables.mergeBody', {
      from: mergeSourceTable.name,
      to: selected.name,
      items: t('common.items', { n: mergeSource.lines.length }, mergeSource.lines.length),
      total: formatUsd(mergeSource.totalCents),
      sum: formatUsd(mergeSource.totalCents + ticket.totalCents),
    }) + ' ' + t('tables.mergeUndo')"
    :confirm="t('tables.mergeButton')" :cancel="t('tables.keepSeparate')" :loading="busy"
    @confirm="confirmMerge" @cancel="merging = false; mergeFrom = null" />
</template>
