<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import Icon from '@/components/ui/Icon.vue'
import type { IconName } from '@/components/ui/icons'
import { useDevice } from '@/stores/device'
import { useQr } from '@/stores/qr'

/** 72px left rail: Sell, Tables (restaurant), Orders, Shift, More, and Lock at the bottom. */
const emit = defineEmits<{ lock: [] }>()
const { t } = useI18n()
const device = useDevice()
const qr = useQr()
const route = useRoute()

const items = computed(() => {
  const list: { name: string; label: string; icon: IconName; badge?: number }[] = [{ name: 'sell', label: t('rail.sell'), icon: 'cart' }]
  if (device.hasModule('restaurant')) list.push({ name: 'tables', label: t('rail.tables'), icon: 'table' })
  list.push({ name: 'orders', label: t('rail.orders'), icon: 'list', badge: qr.newCount || undefined })
  list.push({ name: 'shift', label: t('rail.shift'), icon: 'cash' })
  list.push({ name: 'more', label: t('rail.more'), icon: 'more' })
  return list
})

function active(name: string): boolean {
  return route.matched.some((r) => r.meta.section === name)
}
</script>

<template>
  <nav :aria-label="t('app.name')" class="flex w-[72px] flex-none flex-col items-center gap-1.5 border-r border-line-default bg-bg-surface py-3">
    <div class="mb-2.5 flex size-10 items-center justify-center rounded-control bg-brand-600 text-[18px] font-bold text-white" aria-hidden="true">P</div>
    <RouterLink v-for="item in items" :key="item.name" :to="{ name: item.name }" :aria-current="active(item.name) ? 'page' : undefined"
      class="relative flex size-[60px] flex-col items-center justify-center gap-1 rounded-card text-[12px] no-underline"
      :class="active(item.name) ? 'bg-brand-50 font-semibold text-brand-700 hover:text-brand-700' : 'font-medium text-ink-600 hover:bg-bg-surface2 hover:text-ink-900'">
      <Icon :name="item.icon" :size="22" />
      <span class="max-w-full truncate px-0.5">{{ item.label }}</span>
      <span v-if="item.badge" class="num absolute top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-fill px-1 text-[11px] font-bold text-white">{{ item.badge }}</span>
    </RouterLink>
    <div class="flex-1" />
    <button type="button" :aria-label="t('rail.lock')" :title="t('rail.lock')"
      class="flex h-[52px] w-[60px] items-center justify-center rounded-card text-ink-600 hover:bg-bg-surface2" @click="emit('lock')">
      <Icon name="lock" :size="22" />
    </button>
  </nav>
</template>
