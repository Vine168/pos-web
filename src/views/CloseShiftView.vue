<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import type { CashAmount, Shift } from '@/api/types'
import Badge from '@/components/ui/Badge.vue'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import MoneyField from '@/components/pos/MoneyField.vue'
import NoteCounter from '@/components/pos/NoteCounter.vue'
import CashMovementDialog from '@/components/pos/CashMovementDialog.vue'
import DrawerOpenDialog from '@/components/pos/DrawerOpenDialog.vue'
import { applyRounding, formatKhr, formatUsd, usdCentsToKhr } from '@/core/money'
import { countKhr, countUsdCents, variance, VARIANCE_NOTE_THRESHOLD_USD_CENTS, type NoteCounts } from '@/core/shift'
import { formatTime } from '@/core/format'
import { usePrint } from '@/stores/print'
import { useDevice } from '@/stores/device'
import { useSession } from '@/stores/session'
import { useShift } from '@/stores/shift'
import { useSync } from '@/stores/sync'

/** POS-Shift: count notes (or enter totals) on the left, 440px summary + variance on the right. */
const { t } = useI18n()
const device = useDevice()
const session = useSession()
const shift = useShift()
const sync = useSync()
const router = useRouter()
const printer = usePrint()

const byNote = ref(true)
const usdNotes = ref<NoteCounts>({})
const khrNotes = ref<NoteCounts>({})
const usdTotal = ref(0)
const khrTotal = ref(0)
const note = ref('')
const busy = ref(false)
const error = ref<string | null>(null)
const closed = ref<Shift | null>(null)
const movement = ref(false)
const drawer = ref(false)

onMounted(() => void shift.refresh().catch(() => {}))

const current = computed(() => shift.current)
const summary = computed(() => current.value?.cash_summary ?? null)
const rate = computed(() => current.value?.exchange_rate || device.rate)
const counted = computed<CashAmount>(() =>
  byNote.value ? { usd_cents: countUsdCents(usdNotes.value), khr: countKhr(khrNotes.value) } : { usd_cents: usdTotal.value, khr: khrTotal.value },
)
const expected = computed<CashAmount>(() => ({
  usd_cents: current.value?.expected_cash_usd_cents ?? current.value?.opening_cash_usd_cents ?? 0,
  khr: current.value?.expected_cash_khr ?? current.value?.opening_cash_khr ?? 0,
}))
const diff = computed(() => variance(expected.value.usd_cents, expected.value.khr, counted.value.usd_cents, counted.value.khr, rate.value))
const limit = formatUsd(VARIANCE_NOTE_THRESHOLD_USD_CENTS, { whole: true })

const rows = computed(() => {
  const s = summary.value
  const c = current.value
  if (!c) return []
  const list: { label: string; usd: number; khr: number; sign?: -1 }[] = [
    { label: t('shift.openingFloat'), usd: c.opening_cash_usd_cents, khr: c.opening_cash_khr },
  ]
  if (s) {
    list.push({ label: t('shift.cashSales'), usd: s.cash_sales.usd_cents, khr: s.cash_sales.khr })
    list.push({ label: t('shift.cashRefunds'), usd: s.cash_refunds.usd_cents, khr: s.cash_refunds.khr, sign: -1 })
    if (s.cash_in.usd_cents || s.cash_in.khr) list.push({ label: t('shift.cashIn'), usd: s.cash_in.usd_cents, khr: s.cash_in.khr })
    if (s.cash_out.usd_cents || s.cash_out.khr) list.push({ label: t('shift.cashOut'), usd: s.cash_out.usd_cents, khr: s.cash_out.khr, sign: -1 })
  }
  return list
})

function badge(diffValue: number, fmt: (n: number) => string) {
  if (diffValue === 0) return { tone: 'success' as const, icon: 'check-circle' as const, label: t('shift.matches') }
  return diffValue < 0
    ? { tone: 'warning' as const, icon: 'alert' as const, label: t('shift.short', { amount: fmt(-diffValue) }) }
    : { tone: 'info' as const, icon: 'info' as const, label: t('shift.over', { amount: fmt(diffValue) }) }
}
const usdBadge = computed(() => badge(diff.value.usdCents, (n) => formatUsd(n)))
const khrBadge = computed(() => badge(diff.value.khr, formatKhr))
const varianceLine = computed(() => {
  const d = diff.value
  const khr = formatKhr(applyRounding(usdCentsToKhr(Math.abs(d.totalUsdCents), rate.value), device.rounding))
  return d.totalUsdCents < 0
    ? t('shift.varianceShort', { khr, usd: formatUsd(d.totalUsdCents) })
    : t('shift.varianceOver', { khr, usd: `+${formatUsd(d.totalUsdCents)}` })
})
const canClose = computed(() => !!current.value && (!diff.value.needsNote || note.value.trim().length > 0))

async function close() {
  busy.value = true
  error.value = null
  try {
    closed.value = await shift.close(counted.value.usd_cents, counted.value.khr, note.value.trim() || null)
  } catch (e) {
    error.value = e instanceof ApiError ? (e.code === 'VARIANCE_NOTE_REQUIRED' ? t('shift.overLimit', { limit }) : e.firstError()) : t('errors.generic')
  } finally {
    busy.value = false
  }
}

function printReport() {
  if (closed.value) void printer.print({ kind: 'shift', shift: closed.value, staff: session.staff?.name ?? '', device: device.device?.name ?? '' })
}
</script>

<template>
  <div v-if="closed" class="flex flex-1 items-center justify-center p-6">
    <div class="flex w-[560px] flex-col gap-4 rounded-modal border border-line-default bg-bg-surface px-8 py-7 shadow-2">
      <span class="flex size-16 items-center justify-center rounded-full bg-success-soft text-success-fill"><Icon name="check" :size="34" :stroke-width="2.5" /></span>
      <h1 class="m-0 text-[26px] font-bold">{{ t('shift.closed') }}</h1>
      <span class="num text-[15px] text-ink-700">{{ t('shift.closedSummary', {
        usd: formatUsd(closed.counted_cash_usd_cents ?? 0), khr: formatKhr(closed.counted_cash_khr ?? 0),
        variance: closed.variance_total_usd_cents === null ? t('common.none') : formatUsd(closed.variance_total_usd_cents) }) }}</span>
      <span class="text-[13px] text-ink-500">{{ t('shift.closeNote') }}</span>
      <div class="flex gap-2.5">
        <Btn class="flex-1" icon="printer" @click="printReport">{{ t('shift.printReport') }}</Btn>
        <Btn class="flex-1" variant="primary" @click="router.replace({ name: 'shift-open' })">{{ t('shift.newShift') }}</Btn>
      </div>
    </div>
  </div>

  <div v-else-if="!current" class="flex flex-1 items-center justify-center">
    <EmptyState icon="cash" :title="t('shift.noShift')">
      <Btn variant="primary" :to="{ name: 'shift-open' }">{{ t('shift.openTitle') }}</Btn>
    </EmptyState>
  </div>

  <template v-else>
    <div class="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
      <div class="flex items-center justify-between gap-3">
        <span class="text-[15px] text-ink-700">{{ byNote ? t('shift.countHint') : t('shift.enterTotalsHint') }}</span>
        <div class="flex gap-2">
          <Btn size="sm" icon="cash" @click="movement = true">{{ t('shift.cashMovement') }}</Btn>
          <Btn size="sm" icon="download" @click="drawer = true">{{ t('shift.drawerOpen') }}</Btn>
          <Btn size="sm" @click="byNote = !byNote">{{ byNote ? t('shift.enterTotals') : t('shift.countByNote') }}</Btn>
        </div>
      </div>
      <div v-if="byNote" class="flex items-start gap-3.5">
        <NoteCounter v-model="usdNotes" currency="usd" :title="t('shift.usd')">
          <template #badge><Badge :tone="usdBadge.tone" :icon="usdBadge.icon">{{ usdBadge.label }}</Badge></template>
        </NoteCounter>
        <NoteCounter v-model="khrNotes" currency="khr" :title="t('shift.khr')">
          <template #badge><Badge :tone="khrBadge.tone" :icon="khrBadge.icon">{{ khrBadge.label }}</Badge></template>
        </NoteCounter>
      </div>
      <div v-else class="grid grid-cols-2 gap-4 rounded-card border border-line-default bg-bg-surface p-5">
        <MoneyField v-model="usdTotal" currency="usd" :label="t('shift.dollars')" />
        <MoneyField v-model="khrTotal" currency="khr" :label="t('shift.riel')" />
      </div>
    </div>

    <aside class="flex w-[440px] flex-none flex-col gap-3.5 overflow-y-auto border-l border-line-default bg-bg-surface px-6 py-5">
      <div class="flex flex-col gap-0.5">
        <span class="text-[22px] font-bold">{{ t('shift.closeTitle') }}</span>
        <span class="text-[13px] text-ink-500">
          {{ t('shift.closeMeta', { staff: session.staff?.name ?? '', device: device.device?.name ?? '', from: formatTime(current.opened_at), to: formatTime(Date.now()) }) }}
          <template v-if="summary"> · {{ t('shift.ordersCount', { n: summary.orders }, summary.orders) }}</template>
        </span>
      </div>

      <Banner v-if="!sync.online || !summary" tone="warning" icon="cloud-off">{{ t('shift.offlineExpected') }}</Banner>

      <div class="flex flex-col gap-2 rounded-card bg-bg-surface2 p-3.5 text-[14px]">
        <div class="flex justify-end gap-2.5 text-[12px] font-semibold text-ink-500"><span>USD</span><span class="min-w-[84px] text-right">KHR</span></div>
        <div v-for="row in rows" :key="row.label" class="flex justify-between gap-2">
          <span>{{ row.label }}</span>
          <span class="num flex gap-2.5">
            <span>{{ formatUsd((row.sign ?? 1) * row.usd) }}</span>
            <span class="min-w-[84px] text-right text-ink-500">{{ formatKhr((row.sign ?? 1) * row.khr) }}</span>
          </span>
        </div>
        <div class="flex justify-between gap-2 border-t border-line-default pt-2 font-bold">
          <span>{{ t('shift.expected') }}</span>
          <span class="num flex gap-2.5"><span>{{ formatUsd(expected.usd_cents) }}</span><span class="min-w-[84px] text-right">{{ formatKhr(expected.khr) }}</span></span>
        </div>
        <div class="flex justify-between gap-2">
          <span>{{ t('shift.counted') }}</span>
          <span class="num flex gap-2.5"><span>{{ formatUsd(counted.usd_cents) }}</span><span class="min-w-[84px] text-right text-ink-500">{{ formatKhr(counted.khr) }}</span></span>
        </div>
      </div>

      <div v-if="diff.totalUsdCents !== 0 || diff.khr !== 0 || diff.usdCents !== 0" role="alert" class="flex flex-col gap-2 rounded-card p-3.5"
        :class="diff.needsNote ? 'bg-danger-soft' : 'bg-warning-soft'">
        <div class="flex items-center justify-between gap-2">
          <span class="num flex items-center gap-1.5 font-semibold" :class="diff.needsNote ? 'text-danger-text' : 'text-warning-deep'"><Icon name="alert" :size="16" />{{ varianceLine }}</span>
          <span class="text-[12px]" :class="diff.needsNote ? 'text-danger-text' : 'text-warning-text'">{{ diff.needsNote ? t('shift.overLimit', { limit }) : t('shift.underLimit', { limit }) }}</span>
        </div>
        <input v-model="note" class="h-11 w-full rounded-control border border-line-strong bg-bg-surface px-3.5 text-[16px] outline-none focus:border-brand-600 focus:ring-[3px] focus:ring-brand-100"
          :aria-label="t('shift.whatHappened')" :placeholder="diff.needsNote ? t('shift.whatHappened') : t('shift.whatHappenedOptional', { limit })" />
      </div>

      <div v-for="p in summary?.other_payments ?? []" :key="p.method" class="num flex justify-between px-0.5 text-[14px]">
        <span class="text-ink-500">{{ t('shift.notInDrawer', { method: t(`method.${p.method}`) }) }}</span>
        <span>{{ t('shift.paymentsCount', { amount: formatUsd(p.usd_cents), n: p.count }, p.count) }}</span>
      </div>

      <div class="flex-1" />
      <Banner v-if="error" tone="danger" icon="alert" role="alert">{{ error }}</Banner>
      <span class="text-[13px] text-ink-500">{{ t('shift.closeNote') }}</span>
      <Btn variant="primary" size="xl" :loading="busy" :disabled="!canClose" @click="close">{{ t('shift.closeButton') }}</Btn>
    </aside>

    <CashMovementDialog v-if="movement" @close="movement = false" />
    <DrawerOpenDialog v-if="drawer" @close="drawer = false" />
  </template>
</template>
