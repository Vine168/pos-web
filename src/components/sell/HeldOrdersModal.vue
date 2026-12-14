<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Btn from '@/components/ui/Btn.vue'
import Modal from '@/components/ui/Modal.vue'
import { formatUsd } from '@/core/money'
import { formatTime } from '@/core/format'
import type { OrderView } from '@/stores/orders'

defineProps<{ orders: OrderView[] }>()
const emit = defineEmits<{ close: []; resume: [id: string] }>()
const { t } = useI18n()
</script>

<template>
  <Modal :title="t('sell.heldOrders')" :width="560" @close="emit('close')">
    <div class="flex flex-col">
      <div v-for="o in orders" :key="o.id" class="flex items-center gap-3 border-b border-neutral-soft py-3 last:border-0">
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="num font-semibold">{{ o.displayNumber ?? t('sell.newOrder') }} · {{ formatUsd(o.totalCents) }}</span>
          <span class="truncate text-[13px] text-ink-500">{{ formatTime(o.openedAt) }} · {{ t('common.items', { n: o.lines.reduce((a, l) => a + l.qty, 0) }, o.lines.reduce((a, l) => a + l.qty, 0)) }}<template v-if="o.notes"> · {{ o.notes }}</template></span>
        </div>
        <Btn variant="primary" @click="emit('resume', o.id)">{{ t('sell.resume') }}</Btn>
      </div>
    </div>
  </Modal>
</template>
