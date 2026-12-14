<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { KitchenStatus } from '@/api/types'
import Badge, { type Tone } from '@/components/ui/Badge.vue'
import type { IconName } from '@/components/ui/icons'

/** A ticket line's kitchen progress (colour + icon + word). */
const props = withDefaults(defineProps<{ status: KitchenStatus; size?: 'sm' | 'md' }>(), { size: 'sm' })
const { t } = useI18n()

const spec = computed<{ tone: Tone; icon: IconName }>(() => {
  switch (props.status) {
    case 'sent':
    case 'preparing':
      return { tone: 'info', icon: 'flame' }
    case 'ready':
      return { tone: 'success', icon: 'check' }
    case 'served':
      return { tone: 'success', icon: 'check-circle' }
    case 'cancelled':
      return { tone: 'neutral', icon: 'x' }
    default:
      return { tone: 'neutral', icon: 'clock' }
  }
})
</script>

<template>
  <Badge :tone="spec.tone" :icon="spec.icon" :size="size">{{ t(`tables.line.${status}`) }}</Badge>
</template>
