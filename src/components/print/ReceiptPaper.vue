<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatKhr, formatRate, formatUsd } from '@/core/money'
import { formatTime } from '@/core/format'
import { tr } from '@/i18n'
import type { OrderView } from '@/stores/orders'
import type { ReceiptTender } from '@/stores/print'
import { useDevice } from '@/stores/device'

/** POS-Done receipt preview (300px paper). Also what prints. */
const props = defineProps<{ order: OrderView; tender?: ReceiptTender | null; cashier?: string | null; bill?: boolean }>()
const { t } = useI18n()
const device = useDevice()

const date = computed(() => new Date(props.order.paidAt ?? props.order.openedAt))
const bp = (n: number) => `${(n / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`
const server = computed(() => props.order.server)
const taxRate = computed(() => server.value?.tax_rate_bp ?? device.tenant?.tax_rate_bp ?? 0)
const inclusive = computed(() => server.value?.tax_inclusive ?? device.tenant?.tax_inclusive ?? true)
const serviceRate = computed(() => server.value?.service_charge_bp ?? device.tenant?.service_charge_bp ?? 0)
const table = computed(() => device.tableName(props.order.tableId))
const tenderLabel = computed(() => (props.tender && props.tender.method !== 'cash' ? t(`method.${props.tender.method}`) : null))
</script>

<template>
  <div :aria-label="t('receipt.preview')" class="receipt flex w-[300px] flex-col gap-2.5 bg-bg-surface px-5 pt-[22px] pb-[26px] text-[13px] leading-normal text-ink-900">
    <div class="flex flex-col gap-0.5 text-center">
      <span class="text-[18px] font-bold">{{ device.tenant?.name }}</span>
      <span>{{ device.branch?.name }}<template v-if="device.branch?.address"> · {{ device.branch.address }}</template></span>
      <span v-if="device.branch?.phone">{{ device.branch.phone }}</span>
      <span v-if="device.branch?.receipt_header" class="whitespace-pre-line">{{ device.branch.receipt_header }}</span>
    </div>
    <div class="border-t border-dashed border-receipt-rule" />
    <span v-if="bill" class="text-center text-[15px] font-bold">{{ t('receipt.bill') }}</span>
    <div class="flex justify-between gap-2"><span>{{ t('receipt.order') }}</span><span class="num"><b>{{ order.displayNumber ?? '—' }}</b> · {{ t(`orderType.${order.type}`) }}</span></div>
    <div v-if="table" class="flex justify-between gap-2"><span>{{ t('receipt.table') }}</span><span>{{ table }}</span></div>
    <div class="flex justify-between gap-2"><span class="num">{{ date.toLocaleDateString('en-GB') }}</span><span class="num">{{ formatTime(date) }}</span></div>
    <div v-if="cashier" class="flex justify-between gap-2"><span>{{ t('receipt.cashier') }}</span><span>{{ cashier }}</span></div>
    <div class="border-t border-dashed border-receipt-rule" />
    <div class="flex flex-col gap-1.5">
      <div v-for="line in order.lines" :key="line.id">
        <div class="flex justify-between gap-2"><span>{{ line.qty }} × {{ tr(line.name) }}</span><span class="num">{{ formatUsd(line.totalCents) }}</span></div>
        <span v-if="line.variantName || line.modifiers.length || line.notes" class="block pl-3 text-ink-600">
          {{ [line.variantName ? tr(line.variantName) : null, ...line.modifiers.map((m) => tr(m)), line.notes].filter(Boolean).join(' · ') }}
        </span>
      </div>
    </div>
    <div class="border-t border-dashed border-receipt-rule" />
    <div class="flex justify-between gap-2"><span>{{ t('receipt.subtotal') }}</span><span class="num">{{ formatUsd(order.subtotalCents) }}</span></div>
    <div v-if="order.discountCents" class="flex justify-between gap-2"><span>{{ t('receipt.discount') }}</span><span class="num">{{ formatUsd(-order.discountCents) }}</span></div>
    <div v-if="order.serviceCents" class="flex justify-between gap-2"><span>{{ t('receipt.service', { rate: bp(serviceRate) }) }}</span><span class="num">{{ formatUsd(order.serviceCents) }}</span></div>
    <div v-if="order.taxCents" class="flex justify-between gap-2">
      <span>{{ inclusive ? t('receipt.vatIncl', { rate: bp(taxRate) }) : t('receipt.vat', { rate: bp(taxRate) }) }}</span><span class="num">{{ formatUsd(order.taxCents) }}</span>
    </div>
    <div class="flex justify-between gap-2 text-[15px] font-bold"><span>{{ t('receipt.total') }}</span><span class="num">{{ formatUsd(order.totalCents) }}</span></div>
    <div class="-mt-1.5 flex justify-end"><span class="num">{{ formatKhr(order.totalKhr) }}</span></div>
    <template v-if="tender">
      <div v-if="tender.method === 'cash'" class="flex justify-between gap-2">
        <span>{{ t('receipt.cashReceived') }}</span>
        <span class="num">{{ [tender.receivedUsdCents ? formatUsd(tender.receivedUsdCents) : null, tender.receivedKhr ? formatKhr(tender.receivedKhr) : null].filter(Boolean).join(' + ') }}</span>
      </div>
      <div v-if="tender.method === 'cash'" class="flex justify-between gap-2 font-bold">
        <span>{{ t('receipt.change') }}</span>
        <span class="num">{{ tender.changeKhr || !tender.changeUsdCents ? formatKhr(tender.changeKhr) : formatUsd(tender.changeUsdCents) }}</span>
      </div>
      <div v-else class="flex justify-between gap-2"><span>{{ t('receipt.paidBy', { method: tenderLabel }) }}</span><span class="num">{{ formatUsd(order.totalCents) }}</span></div>
    </template>
    <span class="text-center text-ink-600">{{ formatRate(order.rate) }}</span>
    <div class="border-t border-dashed border-receipt-rule" />
    <span v-if="!bill" class="text-center font-semibold">{{ t('receipt.thanks') }}</span>
    <span v-if="device.branch?.receipt_footer" class="text-center whitespace-pre-line text-ink-600">{{ device.branch.receipt_footer }}</span>
  </div>
</template>
