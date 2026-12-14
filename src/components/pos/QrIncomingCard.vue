<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import SourceLabel from '@/components/ui/SourceLabel.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { formatUsd } from '@/core/money'
import { useDevice } from '@/stores/device'
import { useOrders } from '@/stores/orders'
import { useQr } from '@/stores/qr'
import { useToast } from '@/stores/toast'

/** POS-QR-Incoming: 400px card under the top bar, never blocks the cart. */
const props = defineProps<{ id: string }>()
const { t } = useI18n()
const orders = useOrders()
const device = useDevice()
const qr = useQr()
const toast = useToast()
const router = useRouter()
const busy = ref(false)

const order = computed(() => orders.get(props.id))
const items = computed(() => order.value?.lines.reduce((a, l) => a + l.qty, 0) ?? 0)
const where = computed(() => {
  const table = device.tableName(order.value?.tableId)
  return table ? t('sell.table', { name: table }) : t('qr.counter')
})

function view() {
  qr.dismiss(props.id)
  void router.push({ name: 'qr', params: { id: props.id } })
}

async function accept() {
  busy.value = true
  try {
    const outcome = await orders.sendToKitchen(props.id)
    if (outcome.error) throw outcome.error
    toast.show(t('qr.accepted', { number: order.value?.displayNumber ?? '' }), { icon: 'send' })
    qr.dismiss(props.id)
  } catch (e) {
    toast.show(e instanceof Error ? e.message : t('errors.generic'), { tone: 'danger', icon: 'alert' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="order" role="status" aria-live="polite"
    class="flex w-[400px] flex-col gap-2.5 rounded-[14px] border-2 border-brand-600 bg-bg-surface px-4 py-3.5 shadow-3">
    <div class="flex items-center gap-2.5">
      <span class="flex size-9 flex-none items-center justify-center rounded-full bg-brand-50 text-brand-600"><Icon name="bell" :size="18" /></span>
      <div class="flex min-w-0 flex-1 flex-col">
        <span class="text-[16px] font-bold">{{ t('qr.newOrder') }}</span>
        <span class="flex items-center gap-1.5">
          <SourceLabel source="qr" :detail="order.displayNumber" />
          <span class="truncate text-[13px] text-ink-500">{{ where }} · {{ t('common.items', { n: items }, items) }}</span>
        </span>
      </div>
      <span class="flex flex-col items-end gap-1">
        <span class="num font-bold">{{ formatUsd(order.totalCents) }}</span>
        <StatusBadge :status="order.dueCents === 0 && order.totalCents > 0 ? 'paid' : 'pending'"
          :label="order.dueCents === 0 && order.totalCents > 0 ? undefined : t('qr.unpaidCounter')" size="sm" />
      </span>
    </div>
    <div class="flex gap-2">
      <Btn class="flex-1" @click="view">{{ t('qr.view') }}</Btn>
      <Btn class="flex-[1.4]" variant="primary" icon="send" :loading="busy" @click="accept">{{ t('qr.acceptSend') }}</Btn>
    </div>
  </div>
</template>
