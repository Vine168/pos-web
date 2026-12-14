<script setup lang="ts">
import { computed } from 'vue'
import { useOrders } from '@/stores/orders'
import { usePrint } from '@/stores/print'
import { useSession } from '@/stores/session'
import { useDevice } from '@/stores/device'
import KitchenTicketPaper from './KitchenTicketPaper.vue'
import ReceiptPaper from './ReceiptPaper.vue'
import ShiftReportPaper from './ShiftReportPaper.vue'

/** Only visible when printing (see main.css @media print). */
const print = usePrint()
const orders = useOrders()
const session = useSession()
const device = useDevice()
const order = computed(() => (print.job && 'orderId' in print.job ? orders.get(print.job.orderId) : null))
const cashier = computed(() => {
  const id = order.value?.staffId
  return device.staff.find((s) => s.id === id)?.name ?? session.staff?.name ?? null
})
</script>

<template>
  <Teleport to="body">
  <div id="print-root" aria-hidden="true">
    <ReceiptPaper v-if="print.job?.kind === 'receipt' && order" :order="order" :tender="print.job.tender" :bill="print.job.bill" :cashier="cashier" />
    <KitchenTicketPaper v-else-if="print.job?.kind === 'kitchen' && order" :order="order" />
    <ShiftReportPaper v-else-if="print.job?.kind === 'shift'" :shift="print.job.shift" :staff="print.job.staff" :device="print.job.device" />
  </div>
  </Teleport>
</template>
