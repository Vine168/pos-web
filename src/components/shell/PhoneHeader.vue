<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import Icon from '@/components/ui/Icon.vue'
import IconBtn from '@/components/ui/IconBtn.vue'
import type { IconName } from '@/components/ui/icons'
import ConnectionPill from './ConnectionPill.vue'
import { useDevice } from '@/stores/device'

/** Phone header (POS-Phone-Sell): menu, screen title, connection pill. The menu holds the rail items. */
const emit = defineEmits<{ lock: [] }>()
const { t } = useI18n()
const route = useRoute()
const device = useDevice()
const open = ref(false)

const items = computed(() => {
  const list: { name: string; label: string; icon: IconName }[] = [{ name: 'sell', label: t('rail.sell'), icon: 'cart' }]
  if (device.hasModule('restaurant')) list.push({ name: 'tables', label: t('rail.tables'), icon: 'table' })
  list.push({ name: 'orders', label: t('rail.orders'), icon: 'list' }, { name: 'shift', label: t('rail.shift'), icon: 'cash' }, { name: 'more', label: t('rail.more'), icon: 'more' })
  return list
})
const title = computed(() => items.value.find((i) => route.meta.section === i.name)?.label ?? '')
</script>

<template>
  <header class="flex items-center gap-2.5 border-b border-line-default bg-bg-surface px-4 py-3">
    <IconBtn icon="menu" :label="t('rail.more')" variant="ghost" :size="44" :aria-expanded="open" @click="open = true" />
    <span class="flex-1 text-[17px] font-bold">{{ title }}</span>
    <ConnectionPill />
  </header>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-40 flex bg-scrim" @click.self="open = false">
      <nav class="flex w-72 flex-col gap-1 bg-bg-surface p-3 shadow-3" :aria-label="t('app.name')">
        <span class="px-3 py-2 text-[15px] font-semibold">{{ device.tenant?.name }} · {{ device.branch?.name }}</span>
        <RouterLink v-for="i in items" :key="i.name" :to="{ name: i.name }" class="flex h-12 items-center gap-3 rounded-control px-3 font-medium text-ink-900 no-underline hover:bg-bg-surface2"
          :class="route.meta.section === i.name && 'bg-brand-50 text-brand-700'" @click="open = false">
          <Icon :name="i.icon" :size="20" />{{ i.label }}
        </RouterLink>
        <div class="flex-1" />
        <button type="button" class="flex h-12 items-center gap-3 rounded-control px-3 font-medium hover:bg-bg-surface2" @click="open = false; emit('lock')">
          <Icon name="lock" :size="20" />{{ t('rail.lock') }}
        </button>
      </nav>
    </div>
  </Teleport>
</template>
