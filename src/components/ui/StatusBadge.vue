<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import tokens from '../../../design/tokens.json'
import Badge, { type Tone } from './Badge.vue'
import type { IconName } from './icons'

/** Status = colour + icon + word, from tokens.json `status`. */
export type Status = keyof typeof tokens.status | 'sent' | 'partlyRefunded' | 'expired' | 'waiting' | 'uploading'

const props = withDefaults(defineProps<{ status: Status; size?: 'sm' | 'md' | 'lg'; label?: string }>(), { size: 'md' })
const { t } = useI18n()

const iconMap: Record<string, IconName> = {
  'check-circle': 'check-circle',
  clock: 'clock',
  'x-circle': 'x-circle',
  refund: 'refund',
  'cloud-off': 'cloud-off',
  sync: 'sync',
  check: 'check',
  alert: 'alert',
  x: 'x',
}
const extra: Record<string, { tone: Tone; icon: IconName }> = {
  sent: { tone: 'info', icon: 'flame' },
  partlyRefunded: { tone: 'neutral', icon: 'refund' },
  expired: { tone: 'warning', icon: 'clock' },
  waiting: { tone: 'warning', icon: 'clock' },
  uploading: { tone: 'info', icon: 'sync' },
}

const spec = computed(() => {
  const s = (tokens.status as Record<string, { tone: string; icon: string }>)[props.status]
  return s ? { tone: s.tone as Tone, icon: iconMap[s.icon] ?? 'info' } : extra[props.status]!
})
</script>

<template>
  <Badge :tone="spec.tone" :icon="spec.icon" :size="size">{{ label ?? t(`status.${status}`) }}</Badge>
</template>
