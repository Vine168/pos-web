<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import LanguageSwitch from '@/components/shell/LanguageSwitch.vue'
import { formatShortDate, formatTime } from '@/core/format'
import { useDevice } from '@/stores/device'
import { useSession } from '@/stores/session'
import { useSettings } from '@/stores/settings'
import { useSync } from '@/stores/sync'
import { useToast } from '@/stores/toast'

/** More: this device's settings and tools (language, sync log, menu, printing, customer display, lock). */
const { t } = useI18n()
const router = useRouter()
const route = useRoute()
/** The waiter phone shows the same screen without printing and the customer display. */
const waiter = computed(() => !!route.meta.waiter)
const device = useDevice()
const session = useSession()
const settings = useSettings()
const sync = useSync()
const toast = useToast()
const version = __APP_VERSION__
const refreshFailed = ref(false)

const downloaded = computed(() =>
  device.lastRefreshAt ? t('more.lastSync', { when: `${formatShortDate(device.lastRefreshAt)} ${formatTime(device.lastRefreshAt)}` }) : '',
)

async function refreshMenu() {
  refreshFailed.value = false
  try {
    await device.refresh(true)
    toast.show(t('more.refreshed'), { icon: 'check' })
  } catch {
    refreshFailed.value = true
    toast.show(t('more.refreshFailed'), { tone: 'danger', icon: 'cloud-off' })
  }
}

function openDisplay() {
  window.open(router.resolve({ name: 'cfd' }).href, 'pos-cfd', 'popup')
}

async function lock() {
  await session.lock()
  void router.replace({ name: 'lock' })
}
</script>

<template>
  <div class="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 min-[700px]:px-7">
    <span class="text-[24px] font-bold">{{ t('more.title') }}</span>

    <div class="grid grid-cols-1 items-start gap-4" :class="!waiter && 'min-[700px]:grid-cols-2'">
      <section class="flex flex-col gap-3 rounded-card border border-line-default bg-bg-surface p-5">
        <span class="text-[13px] font-semibold text-ink-500">{{ t('more.device') }}</span>
        <div class="flex flex-col gap-0.5">
          <span class="text-[18px] font-bold">{{ device.device?.name }}</span>
          <span class="text-[14px] text-ink-500">{{ device.tenant?.name }} · {{ device.branch?.name }}</span>
        </div>
        <div class="flex items-center justify-between gap-3 border-t border-neutral-soft pt-3">
          <span class="font-semibold">{{ t('more.language') }}</span>
          <LanguageSwitch />
        </div>
        <div class="flex items-center justify-between gap-3 border-t border-neutral-soft pt-3">
          <span class="text-[13px] text-ink-500">{{ t('more.version', { v: version }) }}</span>
          <Btn icon="lock" @click="lock">{{ t('more.lock') }}</Btn>
        </div>
      </section>

      <section class="flex flex-col gap-3 rounded-card border border-line-default bg-bg-surface p-5">
        <span class="text-[13px] font-semibold text-ink-500">{{ t('more.syncLog') }}</span>
        <div class="flex items-center gap-3">
          <StatusBadge v-if="sync.failed > 0" status="failed" :label="t('more.failedCount', { n: sync.failed }, sync.failed)" />
          <StatusBadge v-else-if="!sync.online" status="offline" :label="t('more.waitingCount', { n: sync.waiting }, sync.waiting)" />
          <StatusBadge v-else-if="sync.waiting > 0" status="syncing" :label="t('more.waitingCount', { n: sync.waiting }, sync.waiting)" />
          <StatusBadge v-else status="synced" />
        </div>
        <span class="text-[13px] text-ink-500">{{ t('more.neverDeleted') }}</span>
        <div class="flex flex-wrap gap-2.5">
          <Btn icon="list" @click="router.push({ name: waiter ? 'waiter-sync' : 'sync-log' })">{{ t('more.syncLog') }}</Btn>
          <Btn icon="sync" :loading="sync.syncing" :disabled="!sync.online" @click="sync.flush(true)">{{ t('more.syncNow') }}</Btn>
        </div>
      </section>

      <section class="flex flex-col gap-3 rounded-card border border-line-default bg-bg-surface p-5">
        <span class="text-[13px] font-semibold text-ink-500">{{ t('more.menu') }}</span>
        <span class="text-[14px]">{{ downloaded }}</span>
        <span v-if="refreshFailed" class="flex items-center gap-1.5 text-[13px] text-danger-text"><Icon name="cloud-off" :size="16" />{{ t('more.refreshFailed') }}</span>
        <Btn icon="download" class="self-start" :loading="device.refreshing" :disabled="!sync.online" @click="refreshMenu">{{ t('more.refreshMenu') }}</Btn>
      </section>

      <section v-if="!waiter" class="flex flex-col gap-3 rounded-card border border-line-default bg-bg-surface p-5">
        <span class="text-[13px] font-semibold text-ink-500">{{ t('more.printer') }}</span>
        <label class="flex min-h-12 cursor-pointer items-center gap-3">
          <input v-model="settings.settings.autoPrintReceipt" type="checkbox" class="size-[22px] accent-brand-600" />
          <span class="flex flex-col">
            <span class="font-semibold">{{ t('more.autoPrint') }}</span>
            <span class="text-[13px] text-ink-500">{{ t('more.autoPrintHelp') }}</span>
          </span>
        </label>
        <span class="text-[13px] text-ink-500">{{ t('more.printerHelp') }}</span>
      </section>

      <section v-if="!waiter" class="flex flex-col gap-3 rounded-card border border-line-default bg-bg-surface p-5">
        <span class="text-[13px] font-semibold text-ink-500">{{ t('more.customerDisplay') }}</span>
        <span class="text-[14px]">{{ t('more.customerDisplayHelp') }}</span>
        <Btn icon="monitor" class="self-start" @click="openDisplay">{{ t('more.openDisplay') }}</Btn>
      </section>
    </div>
  </div>
</template>
