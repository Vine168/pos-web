<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Avatar from '@/components/ui/Avatar.vue'
import Icon from '@/components/ui/Icon.vue'
import ConnectionPill from './ConnectionPill.vue'
import { useDevice } from '@/stores/device'
import { useSession } from '@/stores/session'
import { useShift } from '@/stores/shift'
import { formatTime } from '@/core/format'

/** 60px top bar: shop · branch, register · shift, connection pill, staff menu. */
const emit = defineEmits<{ lock: []; signOut: [] }>()
const { t } = useI18n()
const device = useDevice()
const session = useSession()
const shift = useShift()
const menu = ref(false)

const subtitle = computed(() =>
  shift.current
    ? t('top.register', { device: device.device?.name ?? '', time: formatTime(shift.current.opened_at) })
    : t('top.noShift', { device: device.device?.name ?? '' }),
)
</script>

<template>
  <header class="flex h-[60px] flex-none items-center gap-3 border-b border-line-default bg-bg-surface px-5">
    <div class="flex min-w-0 flex-col leading-tight">
      <span class="truncate text-[15px] font-semibold">{{ device.tenant?.name }} · {{ device.branch?.name }}</span>
      <span class="truncate text-[12px] text-ink-500">{{ subtitle }}</span>
    </div>
    <slot />
    <div class="flex-1" />
    <ConnectionPill />
    <div v-if="session.staff" class="relative">
      <button type="button" class="flex h-10 items-center gap-2 rounded-sm border border-line-strong bg-bg-surface pr-2.5 pl-1.5 text-[14px] font-semibold hover:bg-bg-surface2"
        :aria-expanded="menu" aria-haspopup="menu" @click="menu = !menu">
        <Avatar :name="session.staff.name" />{{ session.staff.name }}
        <Icon name="chevron-down" :size="16" />
      </button>
      <div v-if="menu" class="fixed inset-0 z-30" @click="menu = false" />
      <div v-if="menu" role="menu" class="absolute top-12 right-0 z-40 flex w-56 flex-col rounded-card border border-line-default bg-bg-surface p-1.5 shadow-2">
        <span class="px-3 pt-1.5 pb-2 text-[13px] text-ink-500">{{ t(`lock.roles.${session.staff.role}`) }}</span>
        <button type="button" role="menuitem" class="flex h-12 items-center gap-2.5 rounded-sm px-3 text-left font-medium hover:bg-bg-surface2"
          @click="menu = false; emit('lock')"><Icon name="lock" :size="18" />{{ t('rail.lock') }}</button>
        <button type="button" role="menuitem" class="flex h-12 items-center gap-2.5 rounded-sm px-3 text-left font-medium text-danger-strong hover:bg-danger-soft"
          @click="menu = false; emit('signOut')"><Icon name="x-circle" :size="18" />{{ t('common.signOut') }}</button>
      </div>
    </div>
  </header>
</template>
