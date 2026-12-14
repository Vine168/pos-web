<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Chip from '@/components/ui/Chip.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import QtyStepper from '@/components/ui/QtyStepper.vue'
import Segmented from '@/components/ui/Segmented.vue'
import TextField from '@/components/ui/TextField.vue'
import { applyRounding, formatKhr, formatUsd, usdCentsToKhr } from '@/core/money'
import { uuid } from '@/core/uuid'
import { tr } from '@/i18n'
import { ApprovalCancelled, useApproval } from '@/stores/approval'
import { useDevice } from '@/stores/device'
import { ApprovalNeedsOnline, useOrders } from '@/stores/orders'
import { useShift } from '@/stores/shift'
import { useToast } from '@/stores/toast'

/**
 * POS-Refund. The server records refunds by amount: the items picked here set
 * the amount and are written into the reason, so the refund log says what came back.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const orders = useOrders()
const device = useDevice()
const shift = useShift()
const approval = useApproval()
const toast = useToast()

const id = computed(() => String(route.params.id))
const order = computed(() => orders.get(id.value))
onMounted(() => void orders.fetch(id.value).catch(() => null))

const picked = ref<Record<string, number>>({})
const reasons = ['wrong_item', 'quality', 'changed_mind', 'charged_twice', 'other'] as const
const reason = ref<(typeof reasons)[number] | null>(null)
const note = ref('')
const to = ref<'cash' | 'other'>('cash')
const currency = ref<'usd' | 'khr'>('khr')
const busy = ref(false)
const error = ref<string | null>(null)

const lines = computed(() => (order.value?.lines ?? []).filter((l) => l.kitchenStatus !== 'cancelled'))
const refundable = computed(() => (order.value ? order.value.paidCents - order.value.refundedCents : 0))
const chosen = computed(() =>
  lines.value.filter((l) => (picked.value[l.id] ?? 0) > 0).map((l) => ({ line: l, qty: picked.value[l.id]!, cents: Math.round((l.totalCents * picked.value[l.id]!) / l.qty) })),
)
const amount = computed(() => Math.min(refundable.value, chosen.value.reduce((a, c) => a + c.cents, 0)))
const amountKhr = computed(() => (order.value ? applyRounding(usdCentsToKhr(amount.value, order.value.rate), order.value.server?.khr_rounding ?? device.rounding) : 0))
const paidByKhqr = computed(() => (order.value?.server?.payments ?? []).some((p) => p.method === 'khqr' && p.status === 'confirmed'))
const canRefund = computed(() => amount.value > 0 && !!reason.value && (reason.value !== 'other' || note.value.trim().length > 0))

if (paidByKhqr.value) to.value = 'other'

function toggle(lineId: string, qty: number) {
  picked.value = { ...picked.value, [lineId]: picked.value[lineId] ? 0 : qty }
}

async function submit() {
  const o = order.value
  if (!o || !canRefund.value || !reason.value) return
  error.value = null
  if (to.value === 'cash' && !shift.isOpen) {
    error.value = t('refund.needsShift')
    return
  }
  const what = chosen.value.map((c) => `${c.qty}× ${tr(c.line.name, 'en')}`).join(', ')
  const why = [t(`refund.reasonList.${reason.value}`), note.value.trim()].filter(Boolean).join(' — ')
  const text = `${why} · ${what}`.slice(0, 255)
  busy.value = true
  try {
    await approval.run(
      t('approval.refund', { amount: formatUsd(amount.value), number: o.displayNumber ?? '', reason: t(`refund.reasonList.${reason.value}`) }),
      (a) => orders.refund(o.id, { id: uuid(), amount_usd_cents: amount.value, method: to.value, currency: to.value === 'cash' ? currency.value : 'usd', reason: text, approval: a ?? null }),
      t('approval.refundHint'),
    )
    toast.show(t('refund.done', { amount: formatUsd(amount.value) }), { icon: 'check' })
    void shift.refresh().catch(() => {})
    await router.replace({ name: 'orders', params: { id: o.id } })
  } catch (e) {
    if (e instanceof ApprovalCancelled) return
    error.value = e instanceof ApprovalNeedsOnline ? t('manager.needsOnline') : e instanceof ApiError ? e.firstError() : t('errors.generic')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <EmptyState v-if="!order" icon="list" tone="neutral" :title="t('orders.pick')" class="m-auto" />
  <template v-else>
    <div class="flex min-w-0 flex-1 flex-col gap-[18px] overflow-y-auto px-7 py-5">
      <Btn size="sm" variant="ghost" icon="chevron-left" class="-ml-2 self-start !px-2" :to="{ name: 'orders', params: { id: order.id } }">{{ t('refund.back', { number: `#${order.displayNumber ?? ''}` }) }}</Btn>
      <h1 class="m-0 text-[26px] font-bold">{{ t('refund.title', { number: `#${order.displayNumber ?? ''}` }) }}</h1>
      <div class="flex flex-col gap-2.5">
        <span class="text-[14px] font-semibold">{{ t('refund.what') }}</span>
        <div v-for="l in lines" :key="l.id" class="flex items-center gap-3.5 rounded-card px-4 py-3.5"
          :class="picked[l.id] ? 'border-2 border-brand-600 bg-brand-25' : 'border border-line-default bg-bg-surface'">
          <input :id="`r-${l.id}`" type="checkbox" class="size-[22px] accent-brand-600" :checked="!!picked[l.id]" @change="toggle(l.id, l.qty)" />
          <label :for="`r-${l.id}`" class="flex min-w-0 flex-1 cursor-pointer flex-col">
            <span class="font-semibold">{{ l.qty > 1 ? `${l.qty} × ` : '' }}{{ tr(l.name) }}</span>
            <span class="text-[13px] text-ink-500">{{ [l.variantName ? tr(l.variantName) : null, ...l.modifiers.map((m) => tr(m))].filter(Boolean).join(' · ') || t('common.none') }}</span>
          </label>
          <QtyStepper v-if="picked[l.id] && l.qty > 1" :qty="picked[l.id]!" :min="1" :max="l.qty" @dec="picked[l.id] = Math.max(1, picked[l.id]! - 1)" @inc="picked[l.id] = Math.min(l.qty, picked[l.id]! + 1)" />
          <span class="num font-semibold">{{ formatUsd(l.totalCents) }}</span>
        </div>
        <span v-if="order.refundedCents" class="text-[13px] text-ink-500">{{ t('refund.alreadyAmount', { amount: formatUsd(order.refundedCents) }) }}</span>
      </div>
      <div class="flex flex-col gap-2.5">
        <span class="text-[14px] font-semibold">{{ t('refund.reasons') }}</span>
        <div class="flex flex-wrap gap-2">
          <Chip v-for="r in reasons" :key="r" :on="reason === r" @click="reason = r">{{ t(`refund.reasonList.${r}`) }}</Chip>
        </div>
      </div>
      <TextField v-model="note" :label="t('refund.note')" :maxlength="150" />
    </div>

    <aside class="flex w-[400px] flex-none flex-col gap-4 overflow-y-auto border-l border-line-default bg-bg-surface px-6 py-5">
      <span class="text-[18px] font-semibold">{{ t('refund.summary') }}</span>
      <div class="num flex flex-col gap-1.5 text-[14px]">
        <div v-for="c in chosen" :key="c.line.id" class="flex justify-between"><span>{{ c.qty }} × {{ tr(c.line.name) }}</span><span>{{ formatUsd(c.cents) }}</span></div>
        <span v-if="chosen.length === 0" class="text-ink-500">{{ t('refund.nothing') }}</span>
      </div>
      <div class="flex items-baseline justify-between border-t border-line-default pt-3">
        <span class="font-semibold">{{ t('refund.amount') }}</span>
        <span class="num inline-flex items-baseline gap-2"><span class="text-[28px] font-bold">{{ formatUsd(amount) }}</span><span class="text-[18px] font-medium text-ink-500">{{ formatKhr(amountKhr) }}</span></span>
      </div>
      <div class="flex flex-col gap-2" role="radiogroup">
        <span class="text-[14px] font-semibold">{{ t('refund.to') }}</span>
        <button v-for="opt in (['cash', 'other'] as const)" :key="opt" type="button" role="radio" :aria-checked="to === opt"
          class="flex h-[60px] flex-col items-start justify-center rounded-control px-4 text-left"
          :class="to === opt ? 'border-2 border-brand-600 bg-brand-50 text-brand-700' : 'border border-line-strong bg-bg-surface'" @click="to = opt">
          <span class="font-semibold">{{ opt === 'cash' ? t('refund.cashFromDrawer') : t('refund.bank') }}</span>
          <span class="text-[12px] font-medium" :class="to === opt ? '' : 'text-ink-500'">{{ opt === 'cash' ? t('refund.cashHelp') : t('refund.bankHelp') }}</span>
        </button>
        <Segmented v-if="to === 'cash'" v-model="currency" :options="[{ value: 'khr', label: t('refund.inRiel') }, { value: 'usd', label: t('refund.inUsd') }]" />
      </div>
      <div class="rounded-control bg-warning-soft p-3 text-[13px] text-warning-deep">{{ t('refund.pinNext') }}</div>
      <Banner v-if="error" tone="danger" icon="alert" role="alert">{{ error }}</Banner>
      <div class="flex-1" />
      <Btn variant="danger" size="xl" :disabled="!canRefund" :loading="busy" @click="submit">{{ t('refund.button', { amount: formatUsd(amount) }) }}</Btn>
    </aside>
  </template>
</template>
