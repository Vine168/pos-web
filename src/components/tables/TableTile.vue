<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/ui/Icon.vue'
import type { IconName } from '@/components/ui/icons'
import type { TableState } from '@/core/tables'

/** POS-Tables tile: colour + icon + word for the table's state, time and total underneath. */
const props = withDefaults(defineProps<{ name: string; state: TableState; meta?: string; selected?: boolean; wide?: boolean; compact?: boolean }>(), {
  meta: '',
})
const { t } = useI18n()

const LOOK: Record<TableState, { box: string; text: string; icon: IconName | null }> = {
  free: { box: 'bg-bg-surface border-line-strong', text: 'text-ink-500 font-normal', icon: null },
  seated: { box: 'bg-bg-surface2 border-ink-500', text: 'text-ink-700', icon: 'user' },
  kitchen: { box: 'bg-info-soft border-info-fill', text: 'text-info-text', icon: 'flame' },
  served: { box: 'bg-brand-50 border-brand-600', text: 'text-brand-700', icon: 'check' },
  bill: { box: 'bg-warning-soft border-warning-fill', text: 'text-warning-text', icon: 'bill' },
}
const look = computed(() => LOOK[props.state])
const label = computed(() => tableStateLabel(t, props.state))
</script>

<script lang="ts">
export function tableStateLabel(t: (k: string) => string, s: TableState): string {
  return t(`tables.${s === 'kitchen' ? 'inKitchen' : s === 'bill' ? 'billPrinted' : s}`)
}
export const TABLE_SWATCH: Record<TableState, string> = {
  free: 'bg-bg-surface border-line-strong',
  seated: 'bg-bg-surface2 border-ink-500',
  kitchen: 'bg-info-soft border-info-fill',
  served: 'bg-brand-50 border-brand-600',
  bill: 'bg-warning-soft border-warning-fill',
}
</script>

<template>
  <button type="button" :aria-pressed="selected" :aria-label="`${t('tables.title', { name })}, ${label}`"
    class="flex flex-col items-center justify-center gap-0.5 rounded-[14px]"
    :class="[look.box, selected ? 'border-[3px] !border-ink-900' : 'border-2', compact ? 'h-[88px] w-full' : wide ? 'h-24 w-[264px]' : 'h-24 w-[120px]']">
    <span class="text-[17px] font-bold text-ink-900">{{ name }}</span>
    <span class="flex items-center gap-1 text-[12px] font-semibold" :class="look.text">
      <Icon v-if="look.icon" :name="look.icon" :size="13" />{{ label }}
    </span>
    <span v-if="meta" class="num text-[12px] text-ink-700">{{ meta }}</span>
  </button>
</template>
