<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import type { DiningTable } from '@/api/types'
import ConnectionPill from '@/components/shell/ConnectionPill.vue'
import Chip from '@/components/ui/Chip.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import TableTile from '@/components/tables/TableTile.vue'
import { useNow } from '@/composables/useNow'
import { formatUsd } from '@/core/money'
import { useCart } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { useOrders } from '@/stores/orders'
import { useTables } from '@/stores/tables'

/** Waiter phone · Tables: floor chips and a 3-column grid; tap a table to add to its ticket or start one. */
const { t } = useI18n()
const router = useRouter()
const device = useDevice()
const orders = useOrders()
const cart = useCart()
const tables = useTables()
const now = useNow(30_000)
const floor = ref<string | null>(tables.floors[0]?.name ?? null)

onMounted(() => void orders.refresh().catch(() => null))

const visible = computed(() => device.tables.filter((tb) => (tb.floor ?? null) === floor.value))

function meta(tb: DiningTable): string {
  const list = tables.ordersOf(tb.id)
  if (!list.length) return ''
  const mins = Math.max(0, Math.floor((now.value - new Date(list[0]!.openedAt).getTime()) / 60_000))
  return `${mins}m · ${formatUsd(list.reduce((a, o) => a + o.totalCents, 0))}`
}

function open(tb: DiningTable) {
  const ticket = tables.ordersOf(tb.id)[0]
  if (ticket) {
    void router.push({ name: 'waiter-order', params: { id: ticket.id } })
    return
  }
  cart.newOrder('dine_in')
  cart.setTable(tb.id)
  void router.push({ name: 'waiter-order', params: { id: cart.state.id } })
}
</script>

<template>
  <header class="flex h-14 flex-none items-center justify-between gap-3 border-b border-line-default bg-bg-surface px-4">
    <span class="text-[20px] font-bold">{{ t('rail.tables') }}</span>
    <ConnectionPill />
  </header>
  <div v-if="tables.floors.length > 1" role="tablist" class="flex flex-none gap-2 overflow-x-auto border-b border-line-default bg-bg-surface px-4 py-2.5">
    <Chip v-for="f in tables.floors" :key="f.name ?? ''" role="tab" :height="40" :on="floor === f.name" @click="floor = f.name">
      {{ f.name ?? t('tables.noFloor') }} <span class="num font-medium">· {{ f.busy }}/{{ f.all }}</span>
    </Chip>
  </div>
  <div class="min-h-0 flex-1 overflow-y-auto p-4">
    <EmptyState v-if="device.tables.length === 0" icon="table" tone="neutral" :title="t('tables.empty')" />
    <div class="grid grid-cols-3 gap-3">
      <TableTile v-for="tb in visible" :key="tb.id" compact :name="tb.name" :state="tables.state(tb.id)" :meta="meta(tb)" @click="open(tb)" />
    </div>
  </div>
</template>
