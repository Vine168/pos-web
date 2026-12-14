<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import type { Payment } from '@/api/types'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import QrCode from '@/components/ui/QrCode.vue'
import Spinner from '@/components/ui/Spinner.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { formatCountdown, formatTime } from '@/core/format'
import { formatKhr, formatUsd } from '@/core/money'
import { uuid } from '@/core/uuid'
import { bus } from '@/realtime/bus'
import { useCustomerDisplay } from '@/stores/customerDisplay'
import { useDevice } from '@/stores/device'
import { useOrders, type OrderView } from '@/stores/orders'
import { useSync } from '@/stores/sync'

/**
 * POS-KHQR: a QR for the amount due. Paid comes only from the bank (Reverb
 * `payment.confirmed`, with polling as a backup) — never from staff.
 */
const props = defineProps<{ order: OrderView }>()
const emit = defineEmits<{ paid: [payment: Payment]; payCash: []; cancel: [] }>()
const { t } = useI18n()
const device = useDevice()
const orders = useOrders()
const sync = useSync()
const cfd = useCustomerDisplay()

type State = 'creating' | 'waiting' | 'expired' | 'failed' | 'offline'
const state = ref<State>('creating')
const payment = shallowRef<Payment | null>(null)
const checking = ref(false)
const failMessage = ref<string | null>(null)
const now = ref(Date.now())
let poll: ReturnType<typeof setInterval> | undefined
let tick: ReturnType<typeof setInterval> | undefined
let stopBus: (() => void) | undefined

const inRiel = computed(() => payment.value?.currency === 'khr')
const amountUsd = computed(() => payment.value?.amount_usd_cents ?? props.order.dueCents)
const amountKhr = computed(() => (inRiel.value ? (payment.value?.amount_khr ?? props.order.dueKhr) : props.order.dueKhr))
const expiresAt = computed(() => (payment.value?.expires_at ? new Date(payment.value.expires_at).getTime() : null))
const createdAt = computed(() => (payment.value?.created_at ? new Date(payment.value.created_at).getTime() : now.value))
const left = computed(() => (expiresAt.value ? Math.max(0, expiresAt.value - now.value) : 0))
const share = computed(() => (expiresAt.value ? Math.min(1, left.value / Math.max(1, expiresAt.value - createdAt.value)) : 1))

async function create(currency: 'usd' | 'khr' = 'usd') {
  stop()
  state.value = 'creating'
  failMessage.value = null
  // The order must be on the server first (it may have been saved offline).
  await sync.flush(true)
  if (!sync.online || (await sync.outbox.hasPending(props.order.id))) {
    state.value = 'offline'
    return
  }
  try {
    const res = await api.createPayment(props.order.id, { id: uuid(), method: 'khqr', currency })
    await orders.applyServer(res.order)
    payment.value = res.data
    if (res.data.status === 'confirmed') return emit('paid', res.data)
    state.value = 'waiting'
    cfd.khqr(props.order, res.data.qr_payload ?? '', { usdCents: res.data.amount_usd_cents, khr: res.data.amount_khr || props.order.dueKhr, inRiel: currency === 'khr' }, res.data.expires_at)
    start()
  } catch (e) {
    const err = e instanceof ApiError ? e : null
    if (err?.isNetwork) {
      sync.markOffline()
      state.value = 'offline'
    } else {
      state.value = 'failed'
      failMessage.value = err?.code === 'PAYMENT_METHOD_NOT_SUPPORTED' || err?.code === 'PAYMENT_GATEWAY_NOT_CONFIGURED' ? t('pay.khqrNotSetUp') : (err?.message ?? null)
    }
  }
}

function apply(p: Payment) {
  payment.value = p
  if (p.status === 'confirmed') {
    stop()
    emit('paid', p)
  } else if (p.status === 'failed') {
    stop()
    state.value = 'failed'
  } else if (p.status === 'expired' || (expiresAt.value !== null && Date.now() > expiresAt.value + 5_000)) {
    stop()
    state.value = 'expired'
  }
}

async function refresh(force = false) {
  const p = payment.value
  if (!p) return
  try {
    apply(force ? await api.checkPayment(p.id) : await api.payment(p.id))
  } catch {
    // Offline for a moment: keep waiting, the bank still confirms on the server.
  }
}

async function checkNow() {
  checking.value = true
  await refresh(true)
  checking.value = false
}

function start() {
  poll = setInterval(() => void refresh(), 3_000)
  tick = setInterval(() => {
    now.value = Date.now()
    if (expiresAt.value && now.value > expiresAt.value) void refresh()
  }, 1_000)
  stopBus = bus.on('payment.confirmed', ({ payment: p }) => {
    if (p.id === payment.value?.id) void refresh()
  })
}

function stop() {
  clearInterval(poll)
  clearInterval(tick)
  stopBus?.()
  stopBus = undefined
}

onMounted(() => void create())
onBeforeUnmount(stop)
</script>

<template>
  <div class="flex min-w-0 flex-1 items-center justify-center gap-7 overflow-y-auto px-8 py-6">
    <template v-if="state === 'waiting' || state === 'creating'">
      <div class="flex w-[360px] flex-col overflow-hidden rounded-modal bg-bg-surface shadow-2">
        <div class="relative flex h-14 items-center justify-center bg-khqr-header text-[22px] font-bold tracking-[0.04em] text-white">
          KHQR
          <span class="absolute right-0 -bottom-[18px] size-0 border-t-[18px] border-l-[24px] border-t-khqr-header border-l-transparent" />
        </div>
        <div class="flex flex-col gap-0.5 px-7 pt-[22px] pb-2.5">
          <span class="text-[14px] font-semibold text-ink-700 uppercase">{{ device.tenant?.name }} · {{ device.branch?.name }}</span>
          <span class="num text-[34px] font-bold">{{ inRiel ? formatKhr(amountKhr) : formatUsd(amountUsd) }}</span>
          <span class="num text-[15px] text-ink-500">≈ {{ inRiel ? formatUsd(amountUsd) : formatKhr(amountKhr) }}</span>
        </div>
        <div class="mx-7 my-1.5 border-t-2 border-dashed border-line-default" />
        <div class="flex justify-center px-7 pt-4 pb-[26px]">
          <div v-if="state === 'creating' || !payment?.qr_payload" class="flex size-[280px] flex-col items-center justify-center gap-3 text-ink-500">
            <Spinner tone="dark" /><span class="text-[14px]">{{ t('khqr.creating') }}</span>
          </div>
          <QrCode v-else :value="payment.qr_payload" :size="280" :label="t('khqr.label')" class="text-ink-900" />
        </div>
      </div>
      <div class="flex w-[340px] flex-col gap-[18px]">
        <div role="status" aria-live="polite" class="flex flex-col gap-2.5">
          <StatusBadge status="waiting" :label="t('khqr.waiting')" size="lg" class="self-start" />
          <span class="text-[24px] leading-snug font-bold">{{ t('khqr.ask') }}</span>
          <span class="text-[15px] leading-normal text-ink-700">{{ t('khqr.explain') }}</span>
        </div>
        <div v-if="expiresAt" class="flex flex-col gap-1.5">
          <div class="num flex justify-between text-[14px]"><span class="text-ink-500">{{ t('khqr.expiresIn') }}</span><span class="font-semibold">{{ formatCountdown(left) }}</span></div>
          <div class="h-1.5 overflow-hidden rounded-full bg-line-default" role="progressbar" :aria-valuenow="Math.round(share * 100)" aria-valuemin="0" aria-valuemax="100">
            <div class="h-full bg-warning-fill transition-[width] duration-1000" :style="{ width: `${share * 100}%` }" />
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <Btn class="justify-start" icon="sync" :disabled="state === 'creating'" @click="create(inRiel ? 'usd' : 'khr')">
            {{ inRiel ? t('khqr.newInUsd', { amount: formatUsd(order.dueCents) }) : t('khqr.newInRiel', { amount: formatKhr(order.dueKhr) }) }}
          </Btn>
          <Btn class="justify-start" icon="cash" @click="emit('payCash')">{{ t('khqr.payCashInstead') }}</Btn>
          <Btn class="justify-start !text-danger-strong" variant="ghost" icon="x" @click="emit('cancel')">{{ t('khqr.cancel') }}</Btn>
        </div>
        <span class="text-[13px] leading-normal text-ink-500">
          {{ t('khqr.checkPrompt') }}
          <button type="button" class="font-semibold text-brand-600 underline-offset-2 hover:underline" :disabled="checking || !payment" @click="checkNow">{{ checking ? t('khqr.checking') : t('khqr.checkNow') }}</button>
        </span>
      </div>
    </template>

    <div v-else class="flex h-[300px] w-[420px] flex-col items-center justify-center gap-3 rounded-card border border-line-default bg-bg-surface p-6 text-center" role="alert">
      <span class="flex size-16 items-center justify-center rounded-full" :class="state === 'expired' ? 'bg-warning-soft text-warning-fill' : 'bg-danger-soft text-danger-fill'">
        <Icon :name="state === 'expired' ? 'clock' : state === 'offline' ? 'cloud-off' : 'x-circle'" :size="30" />
      </span>
      <span class="text-[22px] font-bold">{{ state === 'expired' ? t('khqr.expiredTitle') : t('khqr.failedTitle') }}</span>
      <span class="text-[14px] text-ink-700">{{ state === 'expired' ? t('khqr.expiredBody') : state === 'offline' ? t('khqr.offlineBody') : (failMessage ?? t('khqr.failedBody')) }}</span>
      <div class="flex w-full gap-2">
        <Btn class="flex-1" :variant="state === 'expired' ? 'secondary' : 'primary'" @click="emit('payCash')">{{ t('khqr.payCash') }}</Btn>
        <Btn class="flex-1" :variant="state === 'expired' ? 'primary' : 'secondary'" icon="sync" @click="create()">{{ state === 'expired' ? t('khqr.newQr') : t('common.retry') }}</Btn>
      </div>
      <span v-if="payment?.confirmed_at" class="text-[13px] text-ink-500">{{ t('khqr.confirmedAt', { time: formatTime(payment.confirmed_at) }) }}</span>
    </div>
  </div>
</template>
