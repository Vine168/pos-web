<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Icon from '@/components/ui/Icon.vue'
import type { IconName } from '@/components/ui/icons'

/** Waiter phone (390 wide): the screen above a 4-tab bottom nav (Tables, Orders, Kitchen, More). */
const { t } = useI18n()
const tabs: { name: string; icon: IconName; label: string }[] = [
  { name: 'waiter', icon: 'table', label: 'rail.tables' },
  { name: 'waiter-orders', icon: 'list', label: 'rail.orders' },
  { name: 'waiter-kitchen', icon: 'flame', label: 'rail.kitchen' },
  { name: 'waiter-more', icon: 'more', label: 'rail.more' },
]
</script>

<template>
  <div class="mx-auto flex h-dvh max-w-[600px] flex-col bg-bg-app">
    <main class="flex min-h-0 flex-1 flex-col">
      <RouterView />
    </main>
    <nav :aria-label="t('waiter.nav')" class="grid h-16 flex-none grid-cols-4 border-t border-line-default bg-bg-surface pb-[env(safe-area-inset-bottom)]">
      <RouterLink v-for="tab in tabs" :key="tab.name" v-slot="{ isExactActive, href, navigate }" :to="{ name: tab.name }" custom>
        <a :href="href" :aria-current="isExactActive ? 'page' : undefined"
          class="flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold no-underline"
          :class="isExactActive || ($route.name === 'waiter-order' && tab.name === 'waiter') ? 'text-brand-600' : 'text-ink-500'"
          @click="navigate">
          <Icon :name="tab.icon" :size="22" />{{ t(tab.label) }}
        </a>
      </RouterLink>
    </nav>
  </div>
</template>
