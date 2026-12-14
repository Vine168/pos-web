<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import QtyStepper from '@/components/ui/QtyStepper.vue'
import { formatKhr, formatUsd } from '@/core/money'
import { countKhr, countUsdCents, KHR_NOTES, USD_NOTES, type NoteCounts } from '@/core/shift'

/** POS-Shift: one card per currency, a 52px row per note with a 44px stepper and the line total. */
const props = defineProps<{ currency: 'usd' | 'khr'; title: string }>()
const counts = defineModel<NoteCounts>({ required: true })
const { t } = useI18n()

const notes = computed<readonly number[]>(() => (props.currency === 'usd' ? USD_NOTES : KHR_NOTES))
const fmt = (note: number, n = 1) => (props.currency === 'usd' ? formatUsd(note * n * 100, { whole: true }) : formatKhr(note * n))
const total = computed(() => (props.currency === 'usd' ? formatUsd(countUsdCents(counts.value)) : formatKhr(countKhr(counts.value))))

function set(note: number, n: number) {
  counts.value = { ...counts.value, [note]: Math.max(0, n) }
}
</script>

<template>
  <section class="flex min-w-0 flex-1 flex-col rounded-card border border-line-default bg-bg-surface px-[18px] py-4" :aria-label="title">
    <div class="flex items-center justify-between pb-1.5">
      <span class="text-[17px] font-semibold">{{ title }}</span>
      <slot name="badge" />
    </div>
    <div v-for="note in notes" :key="note" class="flex h-[52px] items-center gap-3 border-b border-neutral-soft">
      <span class="num w-24 text-[16px] font-semibold">{{ fmt(note) }}</span>
      <QtyStepper :qty="counts[note] ?? 0" :height="44"
        :decrease-label="`${t('common.decrease')} ${fmt(note)}`" :increase-label="`${t('common.increase')} ${fmt(note)}`"
        @dec="set(note, (counts[note] ?? 0) - 1)" @inc="set(note, (counts[note] ?? 0) + 1)" />
      <span class="num flex-1 text-right text-ink-500">{{ fmt(note, counts[note] ?? 0) }}</span>
    </div>
    <div class="num flex justify-between pt-3 text-[18px] font-bold">
      <span>{{ t('shift.counted') }}</span>
      <span>{{ total }}</span>
    </div>
  </section>
</template>
