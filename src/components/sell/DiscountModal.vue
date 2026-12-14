<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Btn from '@/components/ui/Btn.vue'
import Kbd from '@/components/ui/Kbd.vue'
import Modal from '@/components/ui/Modal.vue'
import Segmented from '@/components/ui/Segmented.vue'
import TextField from '@/components/ui/TextField.vue'
import MoneyField from '@/components/pos/MoneyField.vue'
import { formatKhr, formatUsd } from '@/core/money'
import type { OrderDiscount } from '@/core/pricing'
import { useCart } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { useSession } from '@/stores/session'

/**
 * POS-Discount, whole order only (the server has no per-item discount yet).
 * Over the cashier limit, applying asks for a manager PIN.
 */
const emit = defineEmits<{ close: []; apply: [discount: OrderDiscount | null] }>()
const { t } = useI18n()
const cart = useCart()
const device = useDevice()
const session = useSession()

const current = cart.state.discount
const presets = [500, 1000, 1500, 2000]
const percentBp = ref<number | null>(current?.type === 'percent' ? current.value : null)
const custom = ref(current !== null && !(current.type === 'percent' && presets.includes(current.value)))
const customType = ref<'percent' | 'amount'>(current?.type ?? 'percent')
const customPercent = ref(current?.type === 'percent' ? String(current.value / 100) : '')
const customCents = ref(current?.type === 'amount' ? current.value : 0)
const reason = ref(current?.reason ?? '')

const discount = computed<OrderDiscount | null>(() => {
  if (custom.value) {
    if (customType.value === 'amount') return customCents.value > 0 ? { type: 'amount', value: customCents.value, reason: reason.value.trim() || null } : null
    const pct = Number(customPercent.value.replace(',', '.'))
    return pct > 0 && pct <= 100 ? { type: 'percent', value: Math.round(pct * 100), reason: reason.value.trim() || null } : null
  }
  return percentBp.value ? { type: 'percent', value: percentBp.value, reason: reason.value.trim() || null } : null
})
const before = computed(() => cart.previewWith({ discount: null }))
const after = computed(() => cart.previewWith({ discount: discount.value }))
const limitBp = computed(() => device.tenant?.cashier_discount_limit_bp ?? 1000)
const pct = (bp: number) => `${(bp / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`
const label = computed(() => (!discount.value ? '' : discount.value.type === 'percent' ? pct(discount.value.value) : formatUsd(discount.value.value)))

function pick(bp: number) {
  custom.value = false
  percentBp.value = bp
}
</script>

<template>
  <Modal :title="t('discount.title')" :subtitle="t('discount.meta', { number: before.displayNumber ?? t('sell.newOrder'), total: formatUsd(before.totalCents) })" :width="640" @close="emit('close')">
    <div class="flex flex-col gap-[18px]">
      <div class="flex flex-col gap-2.5">
        <span class="text-[14px] font-semibold">{{ t('discount.percent') }}</span>
        <div class="grid grid-cols-4 gap-2">
          <Kbd v-for="bp in presets" :key="bp" class="text-[20px]" :pressed="!custom && percentBp === bp" @click="pick(bp)">{{ pct(bp) }}</Kbd>
        </div>
      </div>
      <button v-if="!custom" type="button" class="self-start text-[16px] font-semibold text-brand-600" @click="custom = true">{{ t('discount.custom') }}</button>
      <div v-else class="flex flex-col gap-3">
        <Segmented v-model="customType" :height="44" :options="[{ value: 'percent', label: t('discount.customPercent') }, { value: 'amount', label: t('discount.customAmount') }]" />
        <MoneyField v-if="customType === 'amount'" v-model="customCents" currency="usd" :label="t('discount.customAmount')" :height="56" />
        <TextField v-else v-model="customPercent" :label="t('discount.customPercent')" inputmode="decimal" :height="56" />
      </div>
      <TextField v-model="reason" :label="t('discount.reason')" :maxlength="190" />
      <div v-if="!session.isManager" class="rounded-control bg-bg-surface2 p-3 text-[13px] text-ink-700">{{ t('discount.limit', { limit: pct(limitBp) }) }}</div>
      <Btn v-if="current" variant="danger-soft" class="self-start" icon="trash" @click="emit('apply', null)">{{ t('discount.remove') }}</Btn>
    </div>
    <template #footer>
      <div class="num flex flex-1 flex-col">
        <span class="text-[13px] text-ink-500">{{ t('discount.newTotal', { off: formatUsd(-after.discountCents) }) }}</span>
        <span class="text-[22px] font-bold">{{ formatUsd(after.totalCents) }} <span class="text-[15px] font-medium text-ink-500">{{ formatKhr(after.totalKhr) }}</span></span>
      </div>
      <Btn variant="primary" size="lg" :disabled="!discount" @click="emit('apply', discount)">{{ t('discount.apply', { value: label }) }}</Btn>
    </template>
  </Modal>
</template>
