<script setup lang="ts">
import { computed } from 'vue'
import { useOrders } from '@/stores/orders'
import { usePrint } from '@/stores/print'
import { useSession } from '@/stores/session'
import { useDevice } from '@/stores/device'
import KitchenTicketPaper from './KitchenTicketPaper.vue'
import ReceiptPaper from './ReceiptPaper.vue'
import ShiftReportPaper from './ShiftReportPaper.vue'
import { receiptSettings } from '@/core/receipt'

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
/** The roll width set in BO-Receipt (main.css defaults to 80 mm). */
const pageCss = computed(() => `@media print { @page { size: ${receiptSettings(device.tenant).paper_width}mm auto; margin: 0; } }`)
</script>

<template>
  <Teleport to="body">
  <component :is="'style'">{{ pageCss }}</component>
  <div id="print-root" aria-hidden="true">
    <ReceiptPaper v-if="print.job?.kind === 'receipt' && order" :order="order" :tender="print.job.tender" :bill="print.job.bill" :cashier="cashier" />
    <KitchenTicketPaper v-else-if="print.job?.kind === 'kitchen' && order" :order="order" />
    <ShiftReportPaper v-else-if="print.job?.kind === 'shift'" :shift="print.job.shift" :staff="print.job.staff" :device="print.job.device" />
  </div>
  </Teleport>
</template>
