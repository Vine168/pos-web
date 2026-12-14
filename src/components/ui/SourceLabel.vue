<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Icon from './Icon.vue'
import type { OrderSource } from '@/api/types'

/** Order source, same everywhere: POS (store, outline) · Waiter (user, outline) · QR (qr, brand-soft). */
defineProps<{ source: OrderSource; detail?: string | null; dark?: boolean }>()
const { t } = useI18n()
const icon = { pos: 'store', waiter: 'user', qr: 'qr' } as const
</script>

<template>
  <span class="inline-flex h-6 flex-none items-center gap-[5px] rounded-badge border px-2 text-[12px] font-semibold whitespace-nowrap"
    :class="source === 'qr' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line-strong bg-bg-surface text-ink-900'">
    <Icon :name="icon[source]" :size="13" />{{ t(`source.${source}`) }}<span v-if="detail" class="font-medium">· {{ detail }}</span>
  </span>
</template>
