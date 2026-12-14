<script setup lang="ts">
import { computed } from 'vue'
import { formatKhr, formatUsd } from '@/core/money'

/** `$8.25 ៛33,000` — USD leads, riel follows in the secondary colour, same line. */
const props = withDefaults(
  defineProps<{ usd: number; khr?: number | null; size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero'; stacked?: boolean; inverse?: boolean }>(),
  { size: 'md' },
)
const s = computed(
  () =>
    ({
      sm: ['text-[16px] font-semibold', 'text-[13px] font-medium'],
      md: ['text-[20px] font-semibold', 'text-[15px] font-medium'],
      lg: ['text-[24px] font-bold', 'text-[17px] font-medium'],
      xl: ['text-[26px] font-bold', 'text-[18px] font-medium'],
      hero: ['text-[40px] font-bold leading-tight', 'text-[22px] font-medium'],
    })[props.size],
)
</script>

<template>
  <span class="num inline-flex items-baseline whitespace-nowrap" :class="stacked ? 'flex-col items-end gap-0' : 'gap-2'">
    <span :class="[s[0], inverse ? 'text-white' : 'text-ink-900']">{{ formatUsd(usd) }}</span>
    <span v-if="khr !== undefined && khr !== null" :class="[s[1], inverse ? 'text-white/85' : 'text-ink-500']">{{ formatKhr(khr) }}</span>
  </span>
</template>
