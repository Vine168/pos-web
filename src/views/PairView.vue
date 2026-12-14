<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { api } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { DeviceSetupStart, DeviceType } from '@/api/types'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import TextField from '@/components/ui/TextField.vue'
import type { IconName } from '@/components/ui/icons'
import LanguageSwitch from '@/components/shell/LanguageSwitch.vue'
import { startDevice } from '@/app/boot'
import { home } from '@/router'
import { useDevice } from '@/stores/device'
import { useNavigatorOnline } from '@/composables/useOnline'

/**
 * ONB-Device: an owner or manager signs in on the device once, then picks the
 * branch, what the device is and its name. A pairing code made in the back
 * office still works for people who should not sign in on the device.
 */
const { t } = useI18n()
const device = useDevice()
const router = useRouter()
const online = useNavigatorOnline()

type Stage = 'signin' | 'setup' | 'code'
const stage = ref<Stage>('signin')
const busy = ref(false)
const error = ref<string | null>(null)

const login = ref('')
const password = ref('')
const setup = ref<DeviceSetupStart | null>(null)

const branchId = ref<number | null>(null)
const type = ref<DeviceType>('pos')
const name = ref('')

const code = ref('')

/** Paired earlier but the first download did not finish (offline). */
const needsDownload = computed(() => device.paired && !device.data)
const TYPES: DeviceType[] = ['pos', 'customer_display', 'kitchen', 'waiter']
const typeIcon: Record<DeviceType, IconName> = { pos: 'store', customer_display: 'monitor', kitchen: 'flame', waiter: 'phone' }

function message(e: unknown): string {
  if (!(e instanceof ApiError)) return t('errors.generic')
  if (e.isNetwork) return t('pair.needsOnline')
  if (e.code === 'SETUP_TOKEN_INVALID') return t('pair.setupExpired')
  return e.firstError()
}

function go(next: Stage) {
  stage.value = next
  error.value = null
}

/** "Register 2": the type's name and the next number in the chosen branch. */
function suggestedName(ty: DeviceType): string {
  const count = setup.value?.branches.find((b) => b.id === branchId.value)?.devices_count ?? 0
  return `${t(`pair.types.${ty}`)} ${count + 1}`
}

async function signIn() {
  error.value = null
  if (!login.value.trim() || !password.value) return
  busy.value = true
  try {
    setup.value = await api.setupSignIn(login.value.trim(), password.value)
    password.value = ''
    branchId.value = setup.value.branches[0]?.id ?? null
    type.value = 'pos'
    name.value = suggestedName('pos')
    go('setup')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}

function pick(next: { branch?: number; type?: DeviceType }) {
  // Keep a name the person typed; replace only our own suggestion.
  const wasSuggested = !name.value.trim() || name.value === suggestedName(type.value)
  if (next.branch !== undefined) branchId.value = next.branch
  if (next.type) type.value = next.type
  if (wasSuggested) name.value = suggestedName(type.value)
}

async function createDevice() {
  error.value = null
  if (!setup.value || branchId.value === null) return
  if (!name.value.trim()) {
    error.value = t('pair.nameRequired')
    return
  }
  busy.value = true
  try {
    await device.setUp({ setup_token: setup.value.setup_token, branch_id: branchId.value, type: type.value, name: name.value.trim() })
    await finish()
  } catch (e) {
    if (e instanceof ApiError && e.code === 'SETUP_TOKEN_INVALID') {
      setup.value = null
      go('signin')
    }
    error.value = message(e)
  } finally {
    busy.value = false
  }
}

function format(value: string): string {
  const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  return raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw
}

async function pairWithCode() {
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
    error.value = message(e)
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

function submit() {
  if (needsDownload.value) return retryDownload()
  if (stage.value === 'signin') return signIn()
  if (stage.value === 'setup') return createDevice()
  return pairWithCode()
}

const heading = computed(() => (stage.value === 'signin' && !needsDownload.value
  ? { title: t('pair.signInTitle'), lead: t('pair.signInLead') }
  : { title: t('pair.title'), lead: t('pair.subtitle') }))
</script>

<template>
  <div class="flex min-h-dvh items-center justify-center bg-bg-app p-6">
    <form class="flex w-[760px] max-w-full flex-col gap-[22px] rounded-modal border border-line-default bg-bg-surface px-9 py-8 shadow-2" @submit.prevent="submit">
      <div class="flex items-start gap-4">
        <div class="flex flex-1 flex-col gap-1.5">
          <span v-if="stage === 'setup' && setup && !needsDownload" class="text-[14px] text-ink-500">{{ t('pair.signedInAs', { name: setup.user.name, shop: setup.tenant.name }) }}</span>
          <h1 class="m-0 text-[26px] font-bold">{{ heading.title }}</h1>
          <span class="text-[15px] text-ink-700">{{ heading.lead }}</span>
        </div>
        <LanguageSwitch />
      </div>

      <Banner v-if="!online" tone="warning" icon="cloud-off" role="alert">{{ t('pair.needsOnline') }}</Banner>

      <Banner v-if="needsDownload" tone="info" icon="download" role="status">
        {{ t('pair.downloadPending') }}
        <span v-if="error" class="mt-1 block font-semibold">{{ error }}</span>
      </Banner>

      <!-- 1 · Owner or manager signs in -->
      <template v-else-if="stage === 'signin'">
        <TextField v-model="login" :label="t('pair.login')" :help="t('pair.loginHelp')" autocomplete="username" />
        <TextField v-model="password" :label="t('pair.password')" type="password" autocomplete="current-password" :error="error" />
      </template>

      <!-- 2 · Branch, type and name -->
      <template v-else-if="stage === 'setup' && setup">
        <div class="flex flex-col gap-2.5">
          <span id="pair-branch" class="text-[14px] font-semibold">{{ t('pair.branch') }}</span>
          <div role="radiogroup" aria-labelledby="pair-branch" class="grid grid-cols-2 gap-2.5">
            <button v-for="b in setup.branches" :key="b.id" type="button" role="radio" :aria-checked="branchId === b.id"
              class="flex h-16 items-center gap-3 rounded-control px-4 text-left"
              :class="branchId === b.id ? 'border-2 border-brand-600 bg-brand-50 text-brand-700' : 'border border-line-strong bg-bg-surface text-ink-900'"
              @click="pick({ branch: b.id })">
              <Icon name="store" :size="20" />
              <span class="flex flex-col">
                <span class="text-[16px] font-semibold">{{ b.name }}</span>
                <span class="text-[12px] text-ink-500">{{ t('pair.devices', b.devices_count) }}</span>
              </span>
            </button>
          </div>
        </div>

        <div class="flex flex-col gap-2.5">
          <span id="pair-type" class="text-[14px] font-semibold">{{ t('pair.deviceIs') }}</span>
          <div role="radiogroup" aria-labelledby="pair-type" class="grid grid-cols-4 gap-2.5">
            <button v-for="ty in TYPES" :key="ty" type="button" role="radio" :aria-checked="type === ty"
              class="flex flex-col gap-2 rounded-[14px] p-4 text-left text-ink-900"
              :class="type === ty ? 'border-2 border-brand-600 bg-brand-25' : 'border border-line-strong bg-bg-surface'"
              @click="pick({ type: ty })">
              <Icon :name="typeIcon[ty]" :size="22" :class="type === ty ? 'text-brand-600' : 'text-ink-700'" />
              <span class="font-semibold">{{ t(`pair.types.${ty}`) }}</span>
              <span class="text-[13px] text-ink-500">{{ t(`pair.types.${ty}Help`) }}</span>
            </button>
          </div>
        </div>

        <TextField v-model="name" :label="t('pair.deviceName')" :help="t('pair.deviceNameHelp')" :maxlength="64" :error="error" />
      </template>

      <!-- Pairing code made in the back office -->
      <template v-else>
        <label class="flex flex-col gap-1.5">
          <span class="text-[14px] font-semibold">{{ t('pair.codeLabel') }}</span>
          <input :value="code" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" maxlength="9"
            placeholder="K7PQ-M3XA" :aria-invalid="error ? true : undefined"
            class="num h-16 w-full rounded-card border bg-bg-surface px-4 text-[28px] font-semibold tracking-[0.18em] text-ink-900 uppercase outline-none focus:border-brand-600 focus:ring-[3px] focus:ring-brand-100"
            :class="error ? 'border-danger-fill' : 'border-line-strong'" @input="code = format(($event.target as HTMLInputElement).value)" />
          <span v-if="error" role="alert" class="flex items-center gap-1.5 text-[13px] text-danger-text"><Icon name="alert" :size="14" />{{ error }}</span>
          <span v-else class="text-[13px] text-ink-500">{{ t('pair.codeHelp') }}</span>
        </label>
        <span class="text-[13px] text-ink-500">{{ t('pair.typeFromOffice') }}</span>
      </template>

      <div class="flex items-center justify-between gap-4">
        <span v-if="stage === 'setup' || needsDownload" class="text-[13px] text-ink-500">{{ t('pair.downloading') }}</span>
        <Btn v-else-if="stage === 'signin'" variant="ghost" size="sm" @click="go('code')">{{ t('pair.useCode') }}</Btn>
        <Btn v-else variant="ghost" size="sm" @click="go('signin')">{{ t('pair.useSignIn') }}</Btn>
        <Btn type="submit" variant="primary" class="min-w-[200px]" :loading="busy" :disabled="!online">
          {{ needsDownload ? t('pair.retryDownload') : stage === 'signin' ? t('pair.signIn') : t('pair.submit') }}
        </Btn>
      </div>
    </form>
  </div>
</template>
