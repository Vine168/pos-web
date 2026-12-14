<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import ConnectionPill from '@/components/shell/ConnectionPill.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SourceLabel from '@/components/ui/SourceLabel.vue'
import OrderStatusBadge from '@/components/orders/OrderStatusBadge.vue'
import { formatTime } from '@/core/format'
import { formatUsd } from '@/core/money'
import { useDevice } from '@/stores/device'
import { useOrders, type OrderView } from '@/stores/orders'

/** Waiter phone · Orders: tickets still open today, oldest first; tap to add items. */
const { t } = useI18n()
const router = useRouter()
const device = useDevice()
const orders = useOrders()

onMounted(() => void orders.refresh().catch(() => null))

const open = computed(() =>
  orders.views.filter((o) => o.status === 'open' || o.status === 'sent').sort((a, b) => a.openedAt.localeCompare(b.openedAt)),
)
const where = (o: OrderView) => {
  const table = device.tableName(o.tableId)
  return table ? t('sell.table', { name: table }) : t(`orderType.${o.type}`)
}
</script>

<template>
  <header class="flex h-14 flex-none items-center justify-between gap-3 border-b border-line-default bg-bg-surface px-4">
    <span class="text-[20px] font-bold">{{ t('rail.orders') }}</span>
    <ConnectionPill />
  </header>
  <div class="min-h-0 flex-1 overflow-y-auto">
    <EmptyState v-if="open.length === 0" icon="list" tone="neutral" :title="t('waiter.noOpen')" />
    <button v-for="o in open" :key="o.id" type="button"
      class="flex min-h-[72px] w-full items-center gap-3 border-b border-neutral-soft bg-bg-surface px-4 py-2.5 text-left"
      @click="router.push({ name: 'waiter-order', params: { id: o.id } })">
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="flex items-center gap-2">
          <span class="font-bold">{{ where(o) }}</span>
          <SourceLabel :source="o.source" />
        </span>
        <span class="num text-[13px] text-ink-500">#{{ o.displayNumber ?? '—' }} · {{ formatTime(o.openedAt) }} · {{ t('common.items', { n: o.lines.length }, o.lines.length) }}</span>
      </div>
      <div class="flex flex-col items-end gap-1">
        <span class="num font-semibold">{{ formatUsd(o.totalCents) }}</span>
        <OrderStatusBadge :order="o" size="sm" />
      </div>
    </button>
  </div>
</template>
