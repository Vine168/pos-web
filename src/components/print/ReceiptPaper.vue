<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatKhr, formatRate, formatUsd } from '@/core/money'
import { formatTime } from '@/core/format'
import { tr, trOther } from '@/i18n'
import { receiptFooter, receiptLocale, receiptNames, receiptSettings } from '@/core/receipt'
import type { OrderView } from '@/stores/orders'
import type { ReceiptTender } from '@/stores/print'
import { useDevice } from '@/stores/device'

/** POS-Done receipt preview. Also what prints. Follows the shop's receipt template (BO-Receipt). */
const props = defineProps<{ order: OrderView; tender?: ReceiptTender | null; cashier?: string | null; bill?: boolean }>()
const { t: ui } = useI18n()
const device = useDevice()

const settings = computed(() => receiptSettings(device.tenant))
const locale = computed(() => receiptLocale(settings.value))
const names = computed(() => receiptNames(settings.value, device.tenant?.names_first))
/** Receipt words in the receipt's language, not the screen's. */
const t = (key: string, named: Record<string, unknown> = {}) => ui(key, named, { locale: locale.value })
const width = computed(() => (settings.value.paper_width === 80 ? 'w-[300px]' : 'w-[220px]'))
const shopName = computed(() => (locale.value === 'km' && device.tenant?.name_km) || device.tenant?.name)
const footer = computed(() => receiptFooter(settings.value, device.branch))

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
  <div :aria-label="ui('receipt.preview')" :lang="locale" :class="width" class="receipt flex flex-col gap-2.5 bg-bg-surface px-5 pt-[22px] pb-[26px] text-[13px] leading-normal text-ink-900">
    <div class="flex flex-col gap-0.5 text-center">
      <img v-if="settings.show_logo && device.tenant?.logo_url" :src="device.tenant.logo_url" alt="" class="mx-auto mb-1 size-10 object-contain" />
      <span class="text-[18px] font-bold">{{ shopName }}</span>
      <span v-if="settings.language === 'km_en' && device.tenant?.name_km && shopName !== device.tenant?.name">{{ device.tenant?.name }}</span>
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
        <div class="flex justify-between gap-2"><span>{{ line.qty }} × {{ tr(line.name, names.first) }}</span><span class="num">{{ formatUsd(line.totalCents) }}</span></div>
        <span v-if="names.both && trOther(line.name, names.first)" class="block pl-3 text-ink-600">{{ trOther(line.name, names.first) }}</span>
        <span v-if="settings.show_modifiers && (line.variantName || line.modifiers.length || line.notes)" class="block pl-3 text-ink-600">
          {{ [line.variantName ? tr(line.variantName, names.first) : null, ...line.modifiers.map((m) => tr(m, names.first)), line.notes].filter(Boolean).join(' · ') }}
        </span>
      </div>
    </div>
    <div class="border-t border-dashed border-receipt-rule" />
    <div class="flex justify-between gap-2"><span>{{ t('receipt.subtotal') }}</span><span class="num">{{ formatUsd(order.subtotalCents) }}</span></div>
    <div v-if="order.discountCents" class="flex justify-between gap-2"><span>{{ t('receipt.discount') }}</span><span class="num">{{ formatUsd(-order.discountCents) }}</span></div>
    <div v-if="order.serviceCents" class="flex justify-between gap-2"><span>{{ t('receipt.service', { rate: bp(serviceRate) }) }}</span><span class="num">{{ formatUsd(order.serviceCents) }}</span></div>
    <div v-if="order.taxCents && settings.show_vat" class="flex justify-between gap-2">
      <span>{{ inclusive ? t('receipt.vatIncl', { rate: bp(taxRate) }) : t('receipt.vat', { rate: bp(taxRate) }) }}</span><span class="num">{{ formatUsd(order.taxCents) }}</span>
    </div>
    <div class="flex justify-between gap-2 text-[15px] font-bold"><span>{{ t('receipt.total') }}</span><span class="num">{{ formatUsd(order.totalCents) }}</span></div>
    <div v-if="settings.show_riel" class="-mt-1.5 flex justify-end"><span class="num">{{ formatKhr(order.totalKhr) }}</span></div>
    <template v-if="tender">
      <div v-if="tender.method === 'cash'" class="flex justify-between gap-2">
        <span>{{ t('receipt.cashReceived') }}</span>
        <span class="num">{{ [tender.receivedUsdCents ? formatUsd(tender.receivedUsdCents) : null, tender.receivedKhr ? formatKhr(tender.receivedKhr) : null].filter(Boolean).join(' + ') }}</span>
      </div>
      <div v-if="tender.method === 'cash'" class="flex justify-between gap-2 font-bold">
        <span>{{ t('receipt.change') }}</span>
        <span class="num">{{ tender.changeKhr || !tender.changeUsdCents ? formatKhr(tender.changeKhr) : formatUsd(tender.changeUsdCents) }}</span>
      </div>
      <div v-else class="flex justify-between gap-2"><span>{{ t('receipt.paidBy', { method: tenderLabel ?? '' }) }}</span><span class="num">{{ formatUsd(order.totalCents) }}</span></div>
    </template>
    <span v-if="settings.show_rate" class="text-center text-ink-600">{{ formatRate(order.rate) }}</span>
    <div class="border-t border-dashed border-receipt-rule" />
    <span v-if="!bill" class="text-center font-semibold">{{ t('receipt.thanks') }}</span>
    <span v-if="footer" class="text-center whitespace-pre-line text-ink-600">{{ footer }}</span>
  </div>
</template>
