<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import Kbd from '@/components/ui/Kbd.vue'
import { mixedChange, quickAmounts, settleCash, type CashSettlement } from '@/core/cash'
import { formatKhr, formatRate, formatUsd, parseKhrInput, parseUsdInput, type KhrRounding } from '@/core/money'

export interface CashTender {
  tenderedUsdCents: number
  tenderedKhr: number
  changeInUsdCents: number
  settlement: CashSettlement
}

/**
 * POS-Cash right side: USD / riel boxes (88px), keypad (330px), Exact + quick
 * amounts, then Give change (green) with Done, or Still to pay (amber).
 * `part` (split payment): a short amount can be taken as part of the bill.
 */
const props = defineProps<{ dueCents: number; dueKhr: number; rate: number; rounding: KhrRounding; part?: boolean; busy?: boolean }>()
const emit = defineEmits<{ take: [tender: CashTender] }>()
const { t } = useI18n()

const cur = ref<'usd' | 'khr'>('usd')
const usdStr = ref('')
const khrStr = ref('')
const mixed = ref(false)

const usd = computed(() => (usdStr.value ? (parseUsdInput(usdStr.value) ?? 0) : 0))
const khr = computed(() => (khrStr.value ? (parseKhrInput(khrStr.value) ?? 0) : 0))
const plain = computed(() => settleCash(props.dueCents, usd.value, khr.value, props.rate, props.rounding))
const alt = computed(() => (plain.value.settlesInFull ? mixedChange(plain.value.changeKhr, props.rate, props.rounding) : null))
const settlement = computed(() => {
  if (!mixed.value || !alt.value) return plain.value
  try {
    return settleCash(props.dueCents, usd.value, khr.value, props.rate, props.rounding, alt.value.usdCents)
  } catch {
    return plain.value
  }
})
const quick = computed(() => quickAmounts(props.dueCents, props.dueKhr))
const received = computed(() => usd.value > 0 || khr.value > 0)

function press(d: string) {
  mixed.value = false
  const field = cur.value === 'usd' ? usdStr : khrStr
  let v = field.value
  if (d === '.' && (cur.value === 'khr' || v.includes('.'))) return
  if (cur.value === 'usd' && v.includes('.') && v.split('.')[1]!.length >= 2) return
  if (v.replace('.', '').length >= 9) return
  v = v === '0' && d !== '.' ? d : v + d
  field.value = v
}
function back() {
  mixed.value = false
  const field = cur.value === 'usd' ? usdStr : khrStr
  field.value = field.value.slice(0, -1)
}
function clear() {
  usdStr.value = ''
  khrStr.value = ''
  mixed.value = false
}
function setUsd(cents: number) {
  usdStr.value = (cents / 100).toFixed(cents % 100 ? 2 : 0)
  khrStr.value = ''
  cur.value = 'usd'
  mixed.value = false
}
function setKhr(riel: number) {
  khrStr.value = String(riel)
  usdStr.value = ''
  cur.value = 'khr'
  mixed.value = false
}
function take() {
  emit('take', { tenderedUsdCents: usd.value, tenderedKhr: khr.value, changeInUsdCents: settlement.value.changeUsdCents, settlement: settlement.value })
}
const usdDisp = computed(() => formatUsd(usd.value))
const khrDisp = computed(() => formatKhr(khr.value))
const receivedLine = computed(() => [usd.value ? formatUsd(usd.value) : null, khr.value ? formatKhr(khr.value) : null].filter(Boolean).join(' + '))
</script>

<template>
  <div class="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
    <div class="flex items-center justify-between">
      <span class="text-[20px] font-semibold">{{ t('pay.received') }}</span>
      <Btn size="sm" variant="ghost" @click="clear">{{ t('common.clear') }}</Btn>
    </div>
    <div class="grid grid-cols-2 gap-3">
      <button v-for="c in (['usd', 'khr'] as const)" :key="c" type="button" :aria-pressed="cur === c"
        class="flex h-[88px] flex-col justify-between rounded-card px-4 py-3 text-left"
        :class="cur === c ? 'border-2 border-brand-600 bg-brand-25' : 'border border-line-strong bg-bg-surface'" @click="cur = c">
        <span class="text-[13px] font-semibold text-ink-500">{{ c === 'usd' ? t('pay.usd') : t('pay.riel') }}</span>
        <span class="num text-[30px] font-bold">{{ c === 'usd' ? usdDisp : khrDisp }}</span>
      </button>
    </div>
    <div class="flex gap-4">
      <div class="grid w-[330px] flex-none grid-cols-3 gap-2">
        <Kbd v-for="d in ['1', '2', '3', '4', '5', '6', '7', '8', '9']" :key="d" class="text-[26px]" @click="press(d)">{{ d }}</Kbd>
        <Kbd class="text-[26px]" @click="cur === 'usd' ? press('.') : press('000')">{{ cur === 'usd' ? '.' : '000' }}</Kbd>
        <Kbd class="text-[26px]" @click="press('0')">0</Kbd>
        <Kbd :label="t('common.delete')" class="text-ink-700" @click="back"><Icon name="backspace" :size="26" /></Kbd>
      </div>
      <div class="flex flex-1 flex-col gap-2">
        <Kbd class="text-[18px]" @click="setUsd(dueCents)">{{ t('pay.exact', { amount: formatUsd(dueCents) }) }}</Kbd>
        <div class="grid grid-cols-2 gap-2">
          <Kbd v-for="a in quick.usdCents" :key="`u${a}`" class="text-[19px]" @click="setUsd(a)">{{ formatUsd(a, { whole: true }) }}</Kbd>
          <Kbd v-for="a in quick.khr" :key="`k${a}`" class="text-[19px]" @click="setKhr(a)">{{ formatKhr(a) }}</Kbd>
        </div>
      </div>
    </div>

    <div v-if="settlement.settlesInFull && received" class="flex items-stretch gap-4">
      <div role="status" aria-live="polite" class="flex flex-1 items-center justify-between gap-3 rounded-card bg-success-soft px-[18px] py-3">
        <div class="flex flex-col gap-0.5">
          <span class="text-[13px] font-semibold text-success-text">{{ t('pay.giveChange') }}</span>
          <span class="num text-[36px] leading-tight font-bold text-success-deep">
            <template v-if="settlement.changeUsdCents">{{ formatUsd(settlement.changeUsdCents, { whole: true }) }} + </template>{{ formatKhr(settlement.changeKhr) }}
          </span>
        </div>
        <div class="num flex flex-col items-end gap-1 text-[14px] text-success-text">
          <span>{{ t('pay.changeAt', { usd: formatUsd(Math.round((plain.changeKhr * 100) / rate)), rate: formatRate(rate) }) }}</span>
          <button v-if="alt" type="button" class="font-semibold underline-offset-2 hover:underline" :aria-pressed="mixed" @click="mixed = !mixed">
            {{ mixed ? t('pay.allInRiel', { khr: formatKhr(plain.changeKhr) }) : t('pay.orGive', { usd: formatUsd(alt.usdCents, { whole: true }), khr: formatKhr(alt.khr) }) }}
          </button>
          <span>{{ t('pay.receivedLine', { amount: receivedLine }) }}</span>
        </div>
      </div>
      <Btn variant="success" size="xl" icon="check" class="!h-auto min-h-[72px] w-[200px]" :loading="busy" @click="take">{{ t('pay.done') }}</Btn>
    </div>
    <div v-else class="flex items-stretch gap-4">
      <div role="status" aria-live="polite" class="flex flex-1 flex-col justify-center gap-0.5 rounded-card bg-warning-soft px-[18px] py-3">
        <span class="text-[13px] font-semibold text-warning-text">{{ t('pay.stillToPay') }}</span>
        <span class="num text-[30px] font-bold text-warning-deep">{{ formatUsd(settlement.shortUsdCents || dueCents) }} · {{ formatKhr(settlement.shortKhr || dueKhr) }}</span>
      </div>
      <Btn v-if="part && received" variant="primary" size="xl" class="!h-auto min-h-[72px] w-[200px]" :loading="busy" @click="take">{{ t('pay.takeCash', { amount: formatUsd(settlement.appliedUsdCents) }) }}</Btn>
      <Btn v-else size="xl" disabled class="!h-auto min-h-[72px] w-[200px]">{{ t('pay.done') }}</Btn>
    </div>
  </div>
</template>
