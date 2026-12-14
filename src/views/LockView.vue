<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import type { Staff } from '@/api/types'
import ConnectionPill from '@/components/shell/ConnectionPill.vue'
import LanguageSwitch from '@/components/shell/LanguageSwitch.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import Kbd from '@/components/ui/Kbd.vue'
import PinDots from '@/components/ui/PinDots.vue'
import Spinner from '@/components/ui/Spinner.vue'
import { usePinEntry } from '@/composables/usePinEntry'
import { useNow } from '@/composables/useNow'
import { formatLongDate, formatTime } from '@/core/format'
import { unlockAudio } from '@/core/chime'
import { disconnectRealtime } from '@/realtime/echo'
import { home } from '@/router'
import { useDevice } from '@/stores/device'
import { OfflineUnlockError, useSession } from '@/stores/session'
import { useShift } from '@/stores/shift'
import { useSync } from '@/stores/sync'

/** PIN-Lock: clock + "Who's working?" grid on the left, 460px PIN pad on the right. */
const { t } = useI18n()
const device = useDevice()
const session = useSession()
const shift = useShift()
const sync = useSync()
const router = useRouter()
const now = useNow(10_000)

const selected = ref<Staff | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)
const shopMenu = ref(false)
const confirmUnpair = ref(false)

// Kitchen staff don't sign in on a till (BO-Staff); kitchen screens need no PIN.
const people = computed(() => device.staff.filter((s) => s.role !== 'kitchen'))
const backOffice = import.meta.env.VITE_BACK_OFFICE_URL || '/office'

const pin = usePinEntry(async (value) => {
  if (!selected.value) return
  busy.value = true
  error.value = null
  try {
    await session.signIn(selected.value, value, sync.online)
    unlockAudio()
    if (session.token) void shift.refresh().catch(() => {})
    await router.replace(home())
  } catch (e) {
    if (e instanceof OfflineUnlockError) {
      error.value = e.reason === 'locked' ? t('lock.locked') : e.reason === 'wrong-pin' ? t('lock.wrongPin') : t('lock.offlineFirstTime')
    } else if (e instanceof ApiError) {
      error.value = e.code === 'INVALID_PIN' ? t('lock.wrongPin') : e.code === 'STAFF_LOCKED' ? t('lock.locked') : e.firstError()
    } else {
      error.value = t('errors.generic')
    }
    pin.fail()
  } finally {
    busy.value = false
  }
})

function pick(person: Staff) {
  selected.value = person
  error.value = null
  pin.clear()
}

function onKey(e: KeyboardEvent) {
  if (selected.value && !busy.value && !confirmUnpair.value) pin.onKeydown(e)
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

async function unpair() {
  confirmUnpair.value = false
  disconnectRealtime()
  await device.forget()
  await router.replace({ name: 'pair' })
}
</script>

<template>
  <div class="flex min-h-dvh bg-bg-app">
    <div class="flex min-w-0 flex-1 flex-col gap-7 px-14 py-12">
      <div class="flex items-start justify-between gap-4">
        <div class="flex flex-col gap-1">
          <span class="num text-[56px] leading-none font-bold">{{ formatTime(now) }}</span>
          <span class="text-[16px] text-ink-500">{{ formatLongDate(now) }}</span>
        </div>
        <div class="flex items-center gap-3">
          <LanguageSwitch />
          <ConnectionPill />
        </div>
      </div>

      <div class="relative self-start">
        <button type="button" class="flex h-[52px] items-center gap-2.5 rounded-control border border-line-strong bg-bg-surface px-5 font-semibold hover:bg-bg-surface2"
          :aria-expanded="shopMenu" aria-haspopup="menu" @click="shopMenu = !shopMenu">
          <Icon name="store" :size="20" />{{ device.tenant?.name }} · {{ device.branch?.name }}
          <span class="font-medium text-ink-500">· {{ device.device?.name }}</span>
          <Icon name="chevron-down" :size="18" />
        </button>
        <div v-if="shopMenu" class="fixed inset-0 z-30" @click="shopMenu = false" />
        <div v-if="shopMenu" role="menu" class="absolute top-14 left-0 z-40 w-72 rounded-card border border-line-default bg-bg-surface p-1.5 shadow-2">
          <button type="button" role="menuitem" class="flex h-12 w-full items-center gap-2.5 rounded-sm px-3 text-left font-medium text-danger-strong hover:bg-danger-soft"
            @click="shopMenu = false; confirmUnpair = true"><Icon name="x-circle" :size="18" />{{ t('lock.unpair') }}</button>
        </div>
      </div>

      <div class="flex flex-col gap-3">
        <span class="text-[18px] font-semibold">{{ t('lock.who') }}</span>
        <EmptyState v-if="people.length === 0" icon="users" :title="t('lock.noStaff')" />
        <div v-else class="grid grid-cols-3 gap-3 overflow-y-auto">
          <button v-for="p in people" :key="p.id" type="button" :aria-pressed="selected?.id === p.id"
            class="flex flex-col items-center gap-2 rounded-[14px] px-2 py-3.5"
            :class="selected?.id === p.id ? 'border-2 border-brand-600 bg-brand-25' : 'border border-line-default bg-bg-surface hover:bg-bg-surface2'"
            @click="pick(p)">
            <span class="flex size-14 items-center justify-center rounded-full text-[22px] font-bold"
              :class="selected?.id === p.id ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-700'">{{ p.name.trim().charAt(0).toUpperCase() }}</span>
            <span class="text-[15px] font-semibold">{{ p.name }}</span>
            <span class="text-[12px] text-ink-500">{{ t(`lock.roles.${p.role}`) }}</span>
          </button>
        </div>
      </div>
      <div class="flex-1" />
      <a :href="backOffice" target="_blank" rel="noopener" class="text-[14px]">{{ t('lock.ownerLink') }}</a>
    </div>

    <div class="flex w-[460px] flex-none flex-col items-center justify-center gap-[22px] border-l border-line-default bg-bg-surface p-10">
      <div class="flex flex-col items-center gap-1 text-center">
        <span class="text-[24px] font-bold">{{ selected ? t('lock.hi', { name: selected.name }) : t('lock.who') }}</span>
        <span class="text-[15px] text-ink-500">{{ selected ? t('lock.enterPin') : t('lock.pickYourName') }}</span>
      </div>
      <div class="flex h-[18px] items-center">
        <Spinner v-if="busy" tone="dark" />
        <PinDots v-else :filled="pin.value.value.length" :length="Math.max(4, pin.value.value.length)" :shake="pin.shake.value" />
      </div>
      <span v-if="error" role="alert" class="flex min-h-5 items-center gap-1.5 text-center text-[14px] font-medium text-danger-text"><Icon name="alert" :size="16" />{{ error }}</span>
      <div class="grid w-[340px] grid-cols-3 gap-2.5" :class="(!selected || busy) && 'pointer-events-none opacity-50'" :aria-disabled="!selected || busy">
        <Kbd v-for="d in ['1', '2', '3', '4', '5', '6', '7', '8', '9']" :key="d" :height="72" class="text-[28px]" @click="pin.press(d)">{{ d }}</Kbd>
        <span />
        <Kbd :height="72" class="text-[28px]" @click="pin.press('0')">0</Kbd>
        <Kbd :height="72" :label="t('common.delete')" @click="pin.back()"><Icon name="backspace" :size="26" /></Kbd>
      </div>
      <span v-if="!sync.online" class="text-center text-[13px] text-ink-500">{{ t('lock.offlineFirstTime') }}</span>
      <span v-else-if="!shift.isOpen" class="text-center text-[13px] text-ink-500">{{ t('lock.shiftNotOpen') }}</span>
    </div>

    <ConfirmDialog v-if="confirmUnpair" :title="t('lock.unpair')" :body="sync.waiting > 0 ? t('lock.unpairWaiting', { n: sync.waiting }) : t('lock.unpairConfirm')"
      :confirm="sync.waiting > 0 ? t('more.syncNow') : t('lock.unpair')" :cancel="t('common.cancel')" :danger="sync.waiting === 0"
      @confirm="sync.waiting > 0 ? sync.flush(true) : unpair()" @cancel="confirmUnpair = false" />
  </div>
</template>
