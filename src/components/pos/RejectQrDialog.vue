<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Btn from '@/components/ui/Btn.vue'
import Chip from '@/components/ui/Chip.vue'
import Icon from '@/components/ui/Icon.vue'
import Modal from '@/components/ui/Modal.vue'
import SourceLabel from '@/components/ui/SourceLabel.vue'
import TextField from '@/components/ui/TextField.vue'
import { ApiError } from '@/api/client'
import { formatUsd } from '@/core/money'
import { ApprovalCancelled, useApproval } from '@/stores/approval'
import { ApprovalNeedsOnline, useOrders, type OrderView } from '@/stores/orders'
import { useSession } from '@/stores/session'
import { useToast } from '@/stores/toast'

/**
 * POS-QR-Reject: reason chips (the customer sees the reason) + optional message.
 * Rejecting is a void on the server, so it needs a manager PIN unless a manager
 * is signed in. Only unpaid orders reach this dialog; paid ones are refunded.
 */
const props = defineProps<{ order: OrderView; where: string }>()
const emit = defineEmits<{ close: []; done: []; edit: [] }>()
const { t } = useI18n()
const orders = useOrders()
const approval = useApproval()
const session = useSession()
const toast = useToast()

const REASONS = ['out_of_stock', 'busy', 'closing', 'duplicate', 'table', 'other'] as const
const reason = ref<(typeof REASONS)[number]>('out_of_stock')
const message = ref('')
const busy = ref(false)

const text = computed(() => {
  const label = reason.value === 'other' ? '' : t(`qr.reasons.${reason.value}`)
  return [label, message.value.trim()].filter(Boolean).join(' · ').slice(0, 255)
})
const number = computed(() => `#${props.order.displayNumber ?? ''}`)

async function reject() {
  if (!text.value) return
  busy.value = true
  try {
    await approval.run(t('approval.reject', { number: number.value, total: formatUsd(props.order.totalCents) }), async (a) => {
      const outcome = await orders.voidOrder(props.order.id, text.value, a ?? null)
      if (outcome.error) throw outcome.error
      return outcome
    })
    toast.show(t('qr.rejected', { number: number.value }), { icon: 'check' })
    emit('done')
  } catch (e) {
    if (e instanceof ApprovalCancelled) return
    toast.show(e instanceof ApprovalNeedsOnline ? t('manager.needsOnline') : e instanceof ApiError ? e.firstError() : e instanceof Error ? e.message : t('errors.generic'), { tone: 'danger', icon: 'alert' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Modal :width="620" :label="t('qr.rejectTitle', { number })" @close="emit('close')">
    <template #header>
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <span class="text-[22px] leading-tight font-bold">{{ t('qr.rejectTitle', { number }) }}</span>
        <span class="flex items-center gap-2 text-[14px] text-ink-500">
          <SourceLabel source="qr" :detail="number" />{{ where }} · {{ formatUsd(order.totalCents) }} · {{ t('qr.unpaid') }}
        </span>
      </div>
    </template>
    <div class="flex flex-col gap-3.5">
      <span class="text-[14px] font-semibold text-ink-700">{{ t('qr.rejectReason') }}</span>
      <div class="grid grid-cols-2 gap-2">
        <Chip v-for="r in REASONS" :key="r" :height="52" class="!justify-start" :on="reason === r" @click="reason = r">{{ t(`qr.reasons.${r}`) }}</Chip>
      </div>
      <TextField v-model="message" :label="t('qr.message')" :maxlength="200" />
      <div class="flex gap-2.5 rounded-control bg-info-soft p-3 text-[14px] text-info-text">
        <Icon name="info" :size="18" class="mt-0.5 flex-none" />
        <span>{{ session.isManager ? t('qr.rejectManager') : t('qr.rejectNeedsPin') }}</span>
      </div>
      <button type="button" class="flex min-h-12 items-center gap-2 self-start font-semibold text-brand-600" @click="emit('edit')">
        <Icon name="edit" :size="18" />{{ t('qr.acceptWithout') }}
      </button>
    </div>
    <template #footer>
      <span class="flex-1" />
      <Btn @click="emit('close')">{{ t('common.back') }}</Btn>
      <Btn variant="danger" class="min-w-[200px]" :loading="busy" :disabled="!text" @click="reject">{{ t('qr.rejectButton') }}</Btn>
    </template>
  </Modal>
</template>
