<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import type { IconName } from '@/components/ui/icons'
import LanguageSwitch from '@/components/shell/LanguageSwitch.vue'
import { startDevice } from '@/app/boot'
import { home } from '@/router'
import { useDevice } from '@/stores/device'
import { useNavigatorOnline } from '@/composables/useOnline'

/**
 * ONB-Device, adapted: the owner creates the device (branch, type, name) in the
 * back office, which gives a one-time pairing code. This screen takes the code
 * and downloads the menu for offline use.
 */
const { t } = useI18n()
const device = useDevice()
const router = useRouter()

const code = ref('')
const busy = ref(false)
const error = ref<string | null>(null)
const online = useNavigatorOnline()

/** Paired earlier but the first download did not finish (offline). */
const needsDownload = computed(() => device.paired && !device.data)
const typeIcon: Record<string, IconName> = { pos: 'store', customer_display: 'monitor', kitchen: 'flame' }

function format(value: string): string {
  const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  return raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw
}

async function submit() {
  error.value = null
  if (code.value.replace('-', '').length < 6) {
    error.value = t('pair.codeHelp')
    return
  }
  busy.value = true
  try {
    await device.pair(code.value)
    await finish()
  } catch (e) {
    error.value = e instanceof ApiError ? (e.isNetwork ? t('pair.needsOnline') : e.firstError()) : t('errors.generic')
  } finally {
    busy.value = false
  }
}

async function retryDownload() {
  busy.value = true
  error.value = null
  try {
    await device.refresh(true)
    await finish()
  } catch (e) {
    error.value = e instanceof ApiError && e.isNetwork ? t('pair.needsOnline') : t('errors.generic')
  } finally {
    busy.value = false
  }
}

async function finish() {
  await startDevice()
  await router.replace(home())
}
</script>

<template>
  <div class="flex min-h-dvh items-center justify-center bg-bg-app p-6">
    <form class="flex w-[760px] max-w-full flex-col gap-[22px] rounded-modal border border-line-default bg-bg-surface px-9 py-8 shadow-2" @submit.prevent="needsDownload ? retryDownload() : submit()">
      <div class="flex items-start gap-4">
        <div class="flex flex-1 flex-col gap-1.5">
          <h1 class="m-0 text-[26px] font-bold">{{ t('pair.title') }}</h1>
          <span class="text-[15px] text-ink-700">{{ t('pair.subtitle') }}</span>
        </div>
        <LanguageSwitch />
      </div>

      <Banner v-if="!online" tone="warning" icon="cloud-off" role="alert">{{ t('pair.needsOnline') }}</Banner>

      <template v-if="!needsDownload">
        <label class="flex flex-col gap-1.5">
          <span class="text-[14px] font-semibold">{{ t('pair.codeLabel') }}</span>
          <input :value="code" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" maxlength="9"
            placeholder="K7PQ-M3XA" :aria-invalid="error ? true : undefined"
            class="num h-16 w-full rounded-card border bg-bg-surface px-4 text-[28px] font-semibold tracking-[0.18em] text-ink-900 uppercase outline-none focus:border-brand-600 focus:ring-[3px] focus:ring-brand-100"
            :class="error ? 'border-danger-fill' : 'border-line-strong'" @input="code = format(($event.target as HTMLInputElement).value)" />
          <span v-if="error" role="alert" class="flex items-center gap-1.5 text-[13px] text-danger-text"><Icon name="alert" :size="14" />{{ error }}</span>
          <span v-else class="text-[13px] text-ink-500">{{ t('pair.codeHelp') }}</span>
        </label>
        <div class="flex flex-col gap-2.5">
          <span class="text-[14px] font-semibold">{{ t('pair.deviceIs') }}</span>
          <div class="grid grid-cols-3 gap-2.5">
            <div v-for="type in ['pos', 'customer_display', 'kitchen'] as const" :key="type"
              class="flex flex-col gap-2 rounded-[14px] border border-line-strong bg-bg-surface p-4">
              <Icon :name="typeIcon[type]!" :size="22" class="text-brand-600" />
              <span class="font-semibold">{{ t(`pair.types.${type}`) }}</span>
              <span class="text-[13px] text-ink-500">{{ t(`pair.types.${type}Help`) }}</span>
            </div>
          </div>
          <span class="text-[13px] text-ink-500">{{ t('pair.typeFromOffice') }}</span>
        </div>
      </template>
      <Banner v-else tone="info" icon="download" role="status">
        {{ t('pair.downloadPending') }}
        <span v-if="error" class="mt-1 block font-semibold">{{ error }}</span>
      </Banner>

      <div class="flex items-center justify-between gap-4">
        <span class="text-[13px] text-ink-500">{{ t('pair.downloading') }}</span>
        <Btn type="submit" variant="primary" class="min-w-[200px]" :loading="busy" :disabled="!online">
          {{ needsDownload ? t('pair.retryDownload') : t('pair.submit') }}
        </Btn>
      </div>
    </form>
  </div>
</template>
