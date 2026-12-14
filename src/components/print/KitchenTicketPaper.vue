<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatTime } from '@/core/format'
import { tr } from '@/i18n'
import type { OrderView } from '@/stores/orders'
import { useDevice } from '@/stores/device'

/** Backup kitchen ticket (when the kitchen display is offline): big type, no prices. */
const props = defineProps<{ order: OrderView }>()
const { t } = useI18n()
const device = useDevice()
const table = device.tableName(props.order.tableId)
</script>

<template>
  <div class="flex w-[300px] flex-col gap-2 bg-bg-surface px-4 py-5 text-[15px] text-ink-900">
    <div class="flex items-baseline justify-between">
      <span class="num text-[26px] font-bold">{{ order.displayNumber ?? '—' }}</span>
      <span class="num">{{ formatTime(Date.now()) }}</span>
    </div>
    <span class="font-semibold">{{ table ? t('sell.table', { name: table }) : t(`orderType.${order.type}`) }}</span>
    <div class="border-t border-dashed border-receipt-rule" />
    <div v-for="line in order.lines.filter((l) => l.kitchenStatus !== 'cancelled')" :key="line.id" class="flex flex-col">
      <span class="text-[18px] font-bold">{{ line.qty }} × {{ tr(line.name) }}</span>
      <span v-if="line.variantName || line.modifiers.length" class="pl-4">{{ [line.variantName ? tr(line.variantName) : null, ...line.modifiers.map((m) => tr(m))].filter(Boolean).join(' · ') }}</span>
      <span v-if="line.notes" class="pl-4 font-semibold">“{{ line.notes }}”</span>
    </div>
    <template v-if="order.notes">
      <div class="border-t border-dashed border-receipt-rule" />
      <span class="font-semibold">{{ order.notes }}</span>
    </template>
  </div>
</template>
