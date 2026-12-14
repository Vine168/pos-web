<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import MoneyField from '@/components/pos/MoneyField.vue'
import NoteCounter from '@/components/pos/NoteCounter.vue'
import { formatKhr, formatUsd, khrToUsdCents } from '@/core/money'
import { countKhr, countUsdCents, type NoteCounts } from '@/core/shift'
import { formatLongDate, formatTime } from '@/core/format'
import { useDevice } from '@/stores/device'
import { useSession } from '@/stores/session'
import { useShift } from '@/stores/shift'

/** POS-OpenShift: 640px card — dollars and riel in the drawer, or count by note. */
const { t } = useI18n()
const device = useDevice()
const session = useSession()
const shift = useShift()
const router = useRouter()

const usd = ref(0)
const khr = ref(0)
const byNote = ref(false)
const usdNotes = ref<NoteCounts>({})
const khrNotes = ref<NoteCounts>({})
const busy = ref(false)
const error = ref<string | null>(null)
const openedAt = new Date()

const last = computed(() => shift.lastClosed)
const lastLeft = computed(() =>
  last.value && last.value.counted_cash_usd_cents !== null
    ? `${formatUsd(last.value.counted_cash_usd_cents)} + ${formatKhr(last.value.counted_cash_khr ?? 0)}`
    : null,
)
const floatUsd = computed(() => (byNote.value ? countUsdCents(usdNotes.value) : usd.value))
const floatKhr = computed(() => (byNote.value ? countKhr(khrNotes.value) : khr.value))
const total = computed(() => floatUsd.value + (device.rate ? khrToUsdCents(floatKhr.value, device.rate) : 0))

function sameAmount() {
  if (!last.value) return
  byNote.value = false
  usd.value = last.value.counted_cash_usd_cents ?? 0
  khr.value = last.value.counted_cash_khr ?? 0
}

async function start() {
  busy.value = true
  error.value = null
  try {
    await shift.open(floatUsd.value, floatKhr.value)
    await router.replace({ name: 'sell' })
  } catch (e) {
    if (e instanceof ApiError && e.code === 'SHIFT_ALREADY_OPEN' && shift.isOpen) {
      await router.replace({ name: 'sell' })
      return
    }
    error.value = e instanceof ApiError ? e.firstError() : t('errors.generic')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex flex-1 items-center justify-center overflow-y-auto p-6">
    <form class="flex max-w-full flex-col gap-5 rounded-modal border border-line-default bg-bg-surface px-8 py-7 shadow-2"
      :class="byNote ? 'w-[920px]' : 'w-[640px]'" @submit.prevent="start">
      <div class="flex flex-col gap-1">
        <h1 class="m-0 text-[26px] font-bold">{{ t('shift.openTitle') }}</h1>
        <span class="text-[15px] text-ink-500">{{ t('shift.openMeta', { device: device.device?.name ?? '', staff: session.staff?.name ?? '', when: `${formatLongDate(openedAt)}, ${formatTime(openedAt)}` }) }}</span>
      </div>

      <Banner v-if="!device.rate" tone="danger" icon="alert" role="alert">{{ t('errors.noRate') }}</Banner>

      <div v-if="lastLeft" class="flex items-center gap-3 rounded-card bg-bg-surface2 px-4 py-3.5 text-[14px]">
        <Icon name="info" :size="18" class="text-ink-500" />
        <span class="flex-1">{{ t('shift.lastLeft', { amount: lastLeft }) }}</span>
        <Btn size="sm" @click="sameAmount">{{ t('shift.sameAmount') }}</Btn>
      </div>

      <div v-if="!byNote" class="grid grid-cols-2 gap-4">
        <MoneyField v-model="usd" currency="usd" :label="t('shift.dollars')" />
        <MoneyField v-model="khr" currency="khr" :label="t('shift.riel')" />
      </div>
      <div v-else class="flex items-start gap-3.5">
        <NoteCounter v-model="usdNotes" currency="usd" :title="t('shift.usd')" />
        <NoteCounter v-model="khrNotes" currency="khr" :title="t('shift.khr')" />
      </div>

      <div class="num flex justify-between text-[14px]">
        <span class="text-ink-500">{{ t('shift.float') }}</span>
        <span class="font-semibold">{{ t('shift.floatTotal', { total: formatUsd(total), rate: formatKhr(device.rate) }) }}</span>
      </div>

      <Btn class="justify-start" :icon="byNote ? 'edit' : 'list'" @click="byNote = !byNote">
        {{ byNote ? t('shift.enterTotals') : t('shift.countByNote') }}
      </Btn>
      <Banner v-if="error" tone="danger" icon="alert" role="alert">{{ error }}</Banner>
      <Btn type="submit" variant="primary" size="xl" :loading="busy">{{ t('shift.start') }}</Btn>
    </form>
  </div>
</template>
