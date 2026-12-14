<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import Btn from '@/components/ui/Btn.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import IconBtn from '@/components/ui/IconBtn.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { formatUsd } from '@/core/money'
import { formatTime } from '@/core/format'
import type { OutboxEntry } from '@/db'
import { plainNumber, useOrders } from '@/stores/orders'
import { useSync } from '@/stores/sync'
import { useToast } from '@/stores/toast'
import { newPriceData } from '@/sync/priceMismatch'

/**
 * More → Sync log (POS-States "Sync queue"): every change still on this device,
 * oldest first. Only a refused change asks staff to act: retry, take the new
 * price, or remove it. Nothing leaves the device until the server confirmed it or staff chose to.
 */
const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const sync = useSync()
const orders = useOrders()
const toast = useToast()
const rows = ref<OutboxEntry[]>([])
const removing = ref<OutboxEntry | null>(null)
const busy = ref<number | null>(null)

async function load() {
  rows.value = await sync.entries()
}
onMounted(load)
watch(() => [sync.pending, sync.failed, sync.blocked, sync.syncing], load)

function number(e: OutboxEntry): string {
  const local = e.order_id ? orders.get(e.order_id) : null
  const n = plainNumber(e.label?.display_number) ?? local?.displayNumber
  return n ? `#${n}` : t(`more.op.${e.op}`)
}
function total(e: OutboxEntry): string {
  const local = e.order_id ? orders.get(e.order_id) : null
  const cents = e.label?.total_usd_cents ?? local?.totalCents
  return cents == null ? '—' : formatUsd(cents)
}
function method(e: OutboxEntry): string {
  const m = e.label?.method
  return m ? t(`method.${m}`) : t(`more.op.${e.op}`)
}
const priceChanged = (e: OutboxEntry) => e.state === 'failed' && e.op === 'order.save' && e.error?.code === 'PRICE_MISMATCH'

async function retry(e: OutboxEntry, data?: Record<string, unknown>) {
  busy.value = e.seq!
  try {
    await sync.retry(e.seq!, data)
  } finally {
    busy.value = null
    await load()
  }
}

async function remove() {
  const e = removing.value
  if (!e) return
  removing.value = null
  const ok = await sync.discard(e.seq!)
  toast.show(ok ? t('more.removed') : t('errors.generic'), ok ? { icon: 'check' } : { tone: 'danger', icon: 'alert' })
  await load()
}
</script>

<template>
  <div class="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 min-[700px]:px-7">
    <div class="flex items-center gap-3">
      <IconBtn icon="chevron-left" :label="t('common.back')" @click="router.push({ name: route.meta.waiter ? 'waiter-more' : 'more' })" />
      <span class="text-[24px] font-bold">{{ t('more.syncLog') }}</span>
    </div>

    <div class="overflow-hidden rounded-card border border-line-default bg-bg-surface">
      <div class="flex items-center justify-between px-4 py-3.5">
        <span class="font-semibold">{{ t('more.queueTitle', { n: rows.length }) }}</span>
        <Btn size="sm" icon="sync" :loading="sync.syncing" @click="sync.flush(true)">{{ t('more.syncNow') }}</Btn>
      </div>
      <EmptyState v-if="rows.length === 0" icon="check-circle" tone="brand" :title="t('more.queueEmpty')" />
      <table v-else class="w-full border-collapse text-[14px]">
        <thead>
          <tr class="border-y border-line-default bg-bg-surface2 text-left text-[12px] font-semibold text-ink-500">
            <th scope="col" class="w-[16%] px-4 py-2.5">{{ t('more.colOrder') }}</th>
            <th scope="col" class="w-[12%] px-4 py-2.5">{{ t('more.colTime') }}</th>
            <th scope="col" class="w-[16%] px-4 py-2.5">{{ t('more.colMethod') }}</th>
            <th scope="col" class="w-[14%] px-4 py-2.5 text-right">{{ t('more.colTotal') }}</th>
            <th scope="col" class="px-4 py-2.5">{{ t('more.colStatus') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in rows" :key="e.seq" class="border-b border-neutral-soft align-top last:border-0">
            <td class="num px-4 py-3 font-semibold">{{ number(e) }}</td>
            <td class="num px-4 py-3 text-ink-500">{{ formatTime(e.created_at) }}</td>
            <td class="px-4 py-3">{{ method(e) }}</td>
            <td class="num px-4 py-3 text-right">{{ total(e) }}</td>
            <td class="px-4 py-3">
              <div class="flex flex-col items-start gap-2">
                <StatusBadge v-if="priceChanged(e)" status="failed" :label="t('more.priceChanged')" size="sm" />
                <StatusBadge v-else-if="e.state === 'failed'" status="failed" :label="t('more.failed')" size="sm" />
                <StatusBadge v-else-if="e.state === 'blocked'" status="waiting" :label="t('more.blocked')" size="sm" />
                <StatusBadge v-else-if="sync.syncing && sync.online" status="uploading" size="sm" />
                <StatusBadge v-else status="waiting" size="sm" />
                <template v-if="e.state === 'failed'">
                  <span v-if="e.error?.message" class="text-[13px] text-danger-text">{{ e.error.message }}</span>
                  <div class="flex flex-wrap gap-2">
                    <Btn v-if="priceChanged(e)" size="sm" variant="primary" :loading="busy === e.seq" @click="retry(e, newPriceData(e))">
                      {{ t('more.useNewPrice') }}
                    </Btn>
                    <Btn v-else size="sm" icon="sync" :loading="busy === e.seq" @click="retry(e)">{{ t('common.retry') }}</Btn>
                    <Btn size="sm" variant="danger-soft" icon="trash" @click="removing = e">{{ t('more.discard') }}</Btn>
                  </div>
                </template>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="border-t border-neutral-soft px-4 py-2.5 text-[13px] text-ink-500">{{ t('more.neverDeleted') }}</div>
    </div>
  </div>

  <ConfirmDialog v-if="removing" :title="t('more.discardTitle', { what: number(removing) })" :body="t('more.discardBody')"
    :confirm="t('more.discard')" :cancel="t('common.cancel')" danger @confirm="remove" @cancel="removing = null" />
</template>
