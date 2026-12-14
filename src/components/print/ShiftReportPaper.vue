<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { Shift } from '@/api/types'
import { formatKhr, formatUsd } from '@/core/money'
import { formatTime } from '@/core/format'
import { useDevice } from '@/stores/device'

/** Shift report slip printed at close. */
defineProps<{ shift: Shift; staff: string; device: string }>()
const { t } = useI18n()
const dev = useDevice()
</script>

<template>
  <div class="flex w-[300px] flex-col gap-1.5 bg-bg-surface px-5 py-5 text-[13px] text-ink-900">
    <span class="text-center text-[16px] font-bold">{{ t('shift.closeTitle') }}</span>
    <span class="text-center">{{ dev.tenant?.name }} · {{ dev.branch?.name }}</span>
    <span class="text-center">{{ t('shift.closeMeta', { staff, device, from: formatTime(shift.opened_at), to: formatTime(shift.closed_at ?? Date.now()) }) }}</span>
    <div class="border-t border-dashed border-receipt-rule" />
    <div class="flex justify-between"><span>{{ t('shift.openingFloat') }}</span><span class="num">{{ formatUsd(shift.opening_cash_usd_cents) }} · {{ formatKhr(shift.opening_cash_khr) }}</span></div>
    <template v-if="shift.cash_summary">
      <div class="flex justify-between"><span>{{ t('shift.cashSales') }}</span><span class="num">{{ formatUsd(shift.cash_summary.cash_sales.usd_cents) }} · {{ formatKhr(shift.cash_summary.cash_sales.khr) }}</span></div>
      <div class="flex justify-between"><span>{{ t('shift.cashRefunds') }}</span><span class="num">{{ formatUsd(-shift.cash_summary.cash_refunds.usd_cents) }} · {{ formatKhr(-shift.cash_summary.cash_refunds.khr) }}</span></div>
      <div class="flex justify-between"><span>{{ t('shift.cashIn') }}</span><span class="num">{{ formatUsd(shift.cash_summary.cash_in.usd_cents) }} · {{ formatKhr(shift.cash_summary.cash_in.khr) }}</span></div>
      <div class="flex justify-between"><span>{{ t('shift.cashOut') }}</span><span class="num">{{ formatUsd(-shift.cash_summary.cash_out.usd_cents) }} · {{ formatKhr(-shift.cash_summary.cash_out.khr) }}</span></div>
    </template>
    <div class="flex justify-between font-bold"><span>{{ t('shift.expected') }}</span><span class="num">{{ formatUsd(shift.expected_cash_usd_cents ?? 0) }} · {{ formatKhr(shift.expected_cash_khr ?? 0) }}</span></div>
    <div class="flex justify-between"><span>{{ t('shift.counted') }}</span><span class="num">{{ formatUsd(shift.counted_cash_usd_cents ?? 0) }} · {{ formatKhr(shift.counted_cash_khr ?? 0) }}</span></div>
    <div v-if="shift.variance_total_usd_cents !== null" class="flex justify-between font-bold"><span>{{ t('shift.variance') }}</span><span class="num">{{ formatUsd(shift.variance_total_usd_cents) }}</span></div>
    <span v-if="shift.variance_note">“{{ shift.variance_note }}”</span>
    <template v-if="shift.cash_summary?.other_payments.length">
      <div class="border-t border-dashed border-receipt-rule" />
      <div v-for="p in shift.cash_summary.other_payments" :key="p.method" class="flex justify-between">
        <span>{{ t(`method.${p.method}`) }} · {{ p.count }}</span><span class="num">{{ formatUsd(p.usd_cents) }}</span>
      </div>
    </template>
  </div>
</template>
