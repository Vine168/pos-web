<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import Icon from '@/components/ui/Icon.vue'
import { useSync } from '@/stores/sync'

/** Same spot on every screen. Online is quiet; offline amber; syncing info; only a refused sale is red. */
const sync = useSync()
const { t } = useI18n()
const route = useRoute()

const label = computed(() => {
  switch (sync.state) {
    case 'failed':
      return t('connection.failed', { n: sync.failed }, sync.failed)
    case 'offline':
      return sync.waiting > 0 ? t('connection.offlineQueued', { n: sync.waiting }) : t('connection.offline')
    case 'syncing':
      return t('connection.syncing', { n: sync.pending })
    default:
      return t('connection.online')
  }
})
</script>

<template>
  <RouterLink :to="{ name: route.meta.waiter ? 'waiter-sync' : 'sync-log' }" role="status" aria-live="polite"
    class="inline-flex h-8 flex-none items-center gap-1.5 rounded-pill px-3 text-[13px] font-semibold whitespace-nowrap no-underline"
    :class="{
      online: 'border border-line-default bg-bg-surface text-neutral-soft-text hover:text-neutral-soft-text',
      offline: 'bg-warning-soft text-warning-text hover:text-warning-text',
      syncing: 'bg-info-soft text-info-text hover:text-info-text',
      failed: 'bg-danger-soft text-danger-text hover:text-danger-text',
    }[sync.state]">
    <span v-if="sync.state === 'online'" class="size-2 rounded-full bg-success-fill" />
    <Icon v-else-if="sync.state === 'offline'" name="cloud-off" :size="16" />
    <Icon v-else-if="sync.state === 'syncing'" name="sync" :size="16" class="animate-spin [animation-duration:2s]" />
    <Icon v-else name="x-circle" :size="14" />
    {{ label }}
  </RouterLink>
</template>
