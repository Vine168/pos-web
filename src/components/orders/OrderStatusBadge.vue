<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import StatusBadge, { type Status } from '@/components/ui/StatusBadge.vue'
import type { OrderView } from '@/stores/orders'

/** One status per order: not synced yet · open · in kitchen · paid · partly refunded · refunded · voided. */
const props = withDefaults(defineProps<{ order: OrderView; size?: 'sm' | 'md' | 'lg' }>(), { size: 'md' })
const { t } = useI18n()
const status = computed<{ s: Status; label?: string }>(() => {
  const o = props.order
  if (!o.synced && o.status !== 'voided') return { s: 'offline', label: t('orders.notSynced') }
  if (o.status === 'paid' && o.refundedCents > 0) return { s: 'partlyRefunded' }
  if (o.status === 'sent') return { s: 'sent' }
  return { s: o.status as Status }
})
</script>

<template>
  <StatusBadge :status="status.s" :label="status.label" :size="size" />
</template>
