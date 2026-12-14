<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import QtyStepper from '@/components/ui/QtyStepper.vue'
import Segmented from '@/components/ui/Segmented.vue'
import { formatUsd } from '@/core/money'
import { calculateTotals, type PricingSettings } from '@/core/pricing'
import { equalShares } from '@/core/tables'
import { uuid } from '@/core/uuid'
import { tr } from '@/i18n'
import { useDevice } from '@/stores/device'
import { ApprovalNeedsOnline, useOrders, type OrderLineView } from '@/stores/orders'
import { useTables } from '@/stores/tables'
import { useToast } from '@/stores/toast'

/**
 * POS-TableActions · Split bill. By item: lines are assigned to bills on this
 * screen; paying a bill moves its lines to a new order on the same table
 * (server) and opens the payment for it. Equally / by amount: part payments on
 * the same order (cash parts first; KHQR can take the rest).
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const device = useDevice()
const orders = useOrders()
const tables = useTables()
const toast = useToast()

const tableId = Number(route.params.tableId)
const table = computed(() => device.tables.find((tb) => tb.id === tableId) ?? null)
const order = computed(() => {
  const id = route.query.order ? String(route.query.order) : null
  return (id ? orders.get(id) : null) ?? tables.ordersOf(tableId)[0] ?? null
})

const mode = ref<'item' | 'equal' | 'amount'>('item')
const billCount = ref(2)
/** Line id → bill number (1…n); unassigned lines are missing. */
const assigned = ref<Record<string, number>>({})
const picked = ref<string | null>(null)
const guests = ref(2)
const busy = ref<number | null>(null)

onMounted(() => {
  if (order.value?.server) void orders.fetch(order.value.id).catch(() => null)
})

const lines = computed(() => (order.value?.lines ?? []).filter((l) => l.kitchenStatus !== 'cancelled'))
const hasDiscount = computed(() => (order.value?.discountCents ?? 0) > 0)
const settings = computed<PricingSettings>(() => {
  const s = order.value?.server
  return {
    serviceChargeBp: s?.service_charge_bp ?? device.pricing.serviceChargeBp,
    taxRateBp: s?.tax_rate_bp ?? device.pricing.taxRateBp,
    taxInclusive: s?.tax_inclusive ?? device.pricing.taxInclusive,
    rate: order.value?.rate ?? device.rate,
    rounding: s?.khr_rounding ?? device.rounding,
  }
})

function linesOf(bill: number | null): OrderLineView[] {
  return lines.value.filter((l) => (assigned.value[l.id] ?? null) === bill)
}
function totalsOf(list: OrderLineView[]) {
  return calculateTotals(list.map((l) => ({ unitPriceCents: l.totalCents, modifiersCents: 0, qty: 1 })), null, settings.value)
}
const columns = computed(() => [null, ...Array.from({ length: billCount.value }, (_, i) => i + 1)])
const shares = computed(() => equalShares(order.value?.dueCents ?? 0, guests.value))

function tapLine(l: OrderLineView) {
  picked.value = picked.value === l.id ? null : l.id
}
function tapColumn(bill: number | null) {
  if (!picked.value) return
  const next = { ...assigned.value }
  if (bill === null) delete next[picked.value]
  else next[picked.value] = bill
  assigned.value = next
  picked.value = null
}

async function payBill(bill: number) {
  const o = order.value
  const list = linesOf(bill)
  if (!o || list.length === 0) return
  busy.value = bill
  try {
    let payId = o.id
    if (list.length < lines.value.length) {
      const { target } = await orders.moveItems(o.id, { item_ids: list.map((l) => l.id), new_order_id: uuid() })
      payId = target.id
      const next = { ...assigned.value }
      for (const l of list) delete next[l.id]
      assigned.value = next
    }
    void router.push({ name: 'pay', params: { id: payId } })
  } catch (e) {
    const message = e instanceof ApprovalNeedsOnline ? t('tables.needsOnline') : e instanceof ApiError ? e.firstError() : t('errors.generic')
    toast.show(message, { tone: 'danger', icon: 'alert' })
  } finally {
    busy.value = null
  }
}

function payPart() {
  if (order.value) void router.push({ name: 'pay', params: { id: order.value.id }, query: { method: 'split' } })
}
</script>

<template>
  <div class="flex min-w-0 flex-1 flex-col gap-4 overflow-hidden px-6 py-5">
    <EmptyState v-if="!order || !table" icon="split" tone="neutral" :title="t('tables.pick')" class="my-auto" />
    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex flex-col gap-0.5">
          <span class="text-[22px] font-bold">{{ t('tables.splitTitle', { name: table.name }) }}</span>
          <span class="num text-[14px] text-ink-500">{{ t('tables.splitMeta', { total: formatUsd(order.dueCents) }) }}</span>
        </div>
        <div class="flex items-center gap-3">
          <Segmented v-model="mode" class="w-[360px]" :options="[
            { value: 'item', label: t('tables.splitByItem') },
            { value: 'equal', label: t('tables.splitEqually') },
            { value: 'amount', label: t('tables.splitByAmount') },
          ]" />
          <Btn v-if="mode === 'item'" icon="plus" :disabled="billCount >= 8" @click="billCount++">{{ t('tables.addBill') }}</Btn>
        </div>
      </div>

      <template v-if="mode === 'item'">
        <Banner v-if="hasDiscount" tone="warning" icon="alert">{{ t('tables.splitNoDiscount') }}</Banner>
        <div class="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-1">
          <div v-for="bill in columns" :key="bill ?? 'none'" role="button" tabindex="0"
            class="flex w-[300px] flex-none flex-col rounded-card border bg-bg-surface"
            :class="picked && (assigned[picked] ?? null) !== bill ? 'border-2 border-dashed border-brand-600' : 'border-line-default'"
            @click="tapColumn(bill)" @keydown.enter.self="tapColumn(bill)">
            <div class="flex items-baseline justify-between border-b border-line-default px-4 py-3">
              <span class="font-bold">{{ bill === null ? t('tables.notAssigned') : t('tables.bill', { n: bill }) }}</span>
              <span class="num text-[13px] text-ink-500">{{ t('common.items', { n: linesOf(bill).length }, linesOf(bill).length) }}</span>
            </div>
            <div class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2">
              <button v-for="l in linesOf(bill)" :key="l.id" type="button" :aria-pressed="picked === l.id" :disabled="hasDiscount"
                class="flex min-h-12 items-center gap-2 rounded-control border px-3 text-left"
                :class="picked === l.id ? 'border-2 border-brand-600 bg-brand-50' : 'border-line-default bg-bg-surface hover:bg-bg-surface2'"
                @click.stop="tapLine(l)">
                <span class="num w-6 font-semibold">{{ l.qty }}×</span>
                <span class="min-w-0 flex-1 truncate font-semibold">{{ tr(l.name) }}</span>
                <span class="num">{{ formatUsd(l.totalCents) }}</span>
              </button>
              <span v-if="bill === null && linesOf(null).length" class="px-1 pt-1 text-[13px] text-ink-500">{{ t('tables.tapHint') }}</span>
            </div>
            <div v-if="linesOf(bill).length" class="num flex flex-col gap-1 border-t border-line-default px-4 py-3 text-[14px]">
              <div v-if="totalsOf(linesOf(bill)).serviceCents" class="flex justify-between">
                <span class="text-ink-500">{{ t('tables.serviceCharge', { rate: `${settings.serviceChargeBp / 100}%` }) }}</span>
                <span>{{ formatUsd(totalsOf(linesOf(bill)).serviceCents) }}</span>
              </div>
              <div class="flex justify-between font-bold"><span>{{ t('common.total') }}</span><span>{{ formatUsd(totalsOf(linesOf(bill)).totalCents) }}</span></div>
              <Btn v-if="bill !== null" variant="primary" class="mt-1.5 w-full" :loading="busy === bill" :disabled="busy !== null" @click.stop="payBill(bill)">
                {{ t('tables.payBill', { amount: formatUsd(totalsOf(linesOf(bill)).totalCents) }) }}
              </Btn>
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="mode === 'equal'">
        <div class="flex items-center gap-4">
          <span class="font-semibold">{{ t('tables.guests') }}</span>
          <QtyStepper :qty="guests" :min="2" :max="20" @dec="guests = Math.max(2, guests - 1)" @inc="guests = Math.min(20, guests + 1)" />
        </div>
        <div class="grid grid-cols-4 gap-3">
          <div v-for="(share, i) in shares" :key="i" class="flex flex-col gap-2 rounded-card border border-line-default bg-bg-surface p-4">
            <span class="font-semibold">{{ t('tables.share', { n: i + 1 }) }}</span>
            <span class="num text-[22px] font-bold">{{ formatUsd(share) }}</span>
          </div>
        </div>
        <span class="text-[14px] text-ink-700">{{ t('tables.partHelp') }}</span>
        <Btn variant="primary" size="lg" class="self-start" :disabled="order.dueCents === 0" @click="payPart">{{ t('tables.takePart') }}</Btn>
      </template>

      <template v-else>
        <span class="text-[14px] text-ink-700">{{ t('tables.partHelp') }}</span>
        <Btn variant="primary" size="lg" class="self-start" :disabled="order.dueCents === 0" @click="payPart">{{ t('tables.takePart') }}</Btn>
      </template>

      <div class="flex items-center justify-between gap-4">
        <span class="text-[13px] text-ink-500">{{ t('tables.tableCloses') }}</span>
        <Btn variant="ghost" @click="router.push({ name: 'tables' })">{{ t('tables.cancelSplit') }}</Btn>
      </div>
    </template>
  </div>
</template>
