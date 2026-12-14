<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '@/api/endpoints'
import type { KitchenTicket } from '@/api/types'
import Icon from '@/components/ui/Icon.vue'
import QrCode from '@/components/ui/QrCode.vue'
import { subscribeCfd, type CfdMessage, type CfdState } from '@/cfd/channel'
import { formatCountdown } from '@/core/format'
import { formatKhr, formatUsd } from '@/core/money'
import { tr } from '@/i18n'
import { bus } from '@/realtime/bus'
import { useDevice } from '@/stores/device'

/**
 * CFD (1280×800, facing the customer, Khmer first with English under it):
 * the order as it is rung up, the KHQR to scan with its countdown, "Paid. Thank
 * you!" with the pickup number, and when idle the now-calling board (cafe /
 * restaurant shops) or a welcome. Fed by the register (same browser or Reverb).
 */
const PAID_MS = 8_000
const { t } = useI18n()
const device = useDevice()
const state = ref<CfdState>({ mode: 'idle', shop: device.tenant?.name ?? '' })
const registerId = ref<number | null>(null)
const now = ref(Date.now())
const tickets = ref<KitchenTicket[]>([])
let paidTimer: ReturnType<typeof setTimeout> | undefined
let clock: ReturnType<typeof setInterval> | undefined
let poll: ReturnType<typeof setInterval> | undefined

/** Both languages: Khmer first, English under it. */
const km = (key: string, named: Record<string, unknown> = {}) => t(key, named, { locale: 'km' })
const en = (key: string, named: Record<string, unknown> = {}) => t(key, named, { locale: 'en' })

function onMessage(m: CfdMessage) {
  // A customer display follows one register: the first one that talks to it
  // (or this device itself when the register opened it as a second window).
  if (registerId.value !== null && m.registerId !== registerId.value && m.state.mode === 'idle') return
  if (m.state.mode !== 'idle') registerId.value = m.registerId
  if (Date.now() - m.at > 10 * 60_000 && m.state.mode !== 'idle') return
  clearTimeout(paidTimer)
  state.value = m.state
  if (m.state.mode === 'paid') paidTimer = setTimeout(() => (state.value = { mode: 'idle', shop: state.value.shop }), PAID_MS)
}

const hasKitchen = computed(() => device.hasModule('cafe') || device.hasModule('restaurant'))
async function loadCalling() {
  if (!hasKitchen.value) return
  try {
    tickets.value = await api.kitchenTickets()
  } catch {
    // keep the last board
  }
}

let stop: (() => void) | undefined
const offKitchen = bus.on('kitchen.updated', () => void loadCalling())
onMounted(() => {
  stop = subscribeCfd(onMessage)
  clock = setInterval(() => (now.value = Date.now()), 1000)
  void loadCalling()
  poll = setInterval(loadCalling, 20_000)
})
onBeforeUnmount(() => {
  stop?.()
  offKitchen()
  clearTimeout(paidTimer)
  clearInterval(clock)
  clearInterval(poll)
})

const order = computed(() => (state.value.mode === 'idle' ? null : state.value))
const countdown = computed(() => {
  const exp = order.value?.khqr?.expiresAt
  return exp ? formatCountdown(Math.max(0, new Date(exp).getTime() - now.value)) : ''
})
/** Pickup numbers: ready (green) first, then being made (outline). Take-away / counter orders only. */
const calling = computed(() => {
  const counter = tickets.value.filter((tk) => !tk.table)
  const ready = counter.filter((tk) => tk.items.length && tk.items.every((i) => i.kitchen_status === 'ready'))
  const making = counter.filter((tk) => !ready.includes(tk))
  const num = (tk: KitchenTicket) => tk.display_number.replace(/^#/, '')
  return { ready: ready.map(num).slice(0, 8), making: making.map(num).slice(0, 8) }
})
const shopInitial = computed(() => (state.value.shopKm ?? state.value.shop).slice(0, 1))
</script>

<template>
  <div class="flex h-dvh bg-bg-surface text-ink-900">
    <!-- Order / KHQR -->
    <template v-if="order && order.mode !== 'paid'">
      <section class="flex min-w-0 flex-1 flex-col gap-2 bg-bg-surface2 px-12 py-10">
        <div class="mb-3 flex items-center gap-3">
          <span class="km flex size-11 items-center justify-center rounded-[12px] bg-ink-900 font-bold text-white">{{ shopInitial }}</span>
          <div class="flex flex-col">
            <span class="text-[20px] font-bold">{{ order.shop }}</span>
            <span v-if="order.shopKm" class="km text-[15px] text-ink-500">{{ order.shopKm }}</span>
          </div>
        </div>
        <span class="text-[15px] text-ink-500">{{ en('cfd.orderMeta', { number: order.number ? `#${order.number}` : '', type: en(`orderType.${order.type}`) }) }}</span>
        <div class="min-h-0 flex-1 overflow-hidden">
          <div v-for="(l, i) in order.lines" :key="i" class="flex gap-4 border-b border-line-default py-4">
            <span class="num w-7 text-[20px] font-semibold">{{ l.qty }}×</span>
            <div class="flex min-w-0 flex-1 flex-col">
              <span class="km truncate text-[20px] font-semibold">{{ tr(l.name, 'km') }}</span>
              <span class="truncate text-[16px] text-ink-700">{{ tr(l.name, 'en') }}</span>
              <span v-if="l.detail" class="truncate text-[14px] text-ink-500">{{ l.detail }}</span>
            </div>
            <span class="num text-[20px] font-semibold">{{ formatUsd(l.totalCents) }}</span>
          </div>
        </div>
        <div class="flex items-baseline justify-between">
          <span class="km text-[24px] font-semibold">{{ km('common.total') }} · {{ en('common.total') }}</span>
          <span class="num text-[40px] font-bold">{{ formatUsd(order.totalCents) }}</span>
        </div>
        <div class="flex justify-end"><span class="num text-[24px] font-semibold text-ink-700">{{ formatKhr(order.totalKhr) }}</span></div>
      </section>

      <section v-if="order.mode === 'khqr' && order.khqr" class="flex w-[560px] flex-none flex-col items-center justify-center gap-6 p-8">
        <div class="flex flex-col items-center gap-0.5">
          <span class="km text-[30px] font-bold">{{ km('cfd.scanToPay') }}</span>
          <span class="text-[20px] text-ink-700">{{ en('cfd.scanToPay') }}</span>
        </div>
        <div class="w-[400px] overflow-hidden rounded-[20px] border border-line-default bg-bg-surface shadow-2">
          <div class="flex h-[60px] items-center justify-center bg-khqr-header text-[24px] font-bold tracking-[.04em] text-white">KHQR</div>
          <div class="flex items-baseline justify-between px-7 pt-[18px] pb-1">
            <span class="font-semibold text-ink-700 uppercase">{{ order.shop }}</span>
            <span class="num text-[30px] font-bold">{{ order.khqr.amountLabel }}</span>
          </div>
          <div class="flex justify-center px-[50px] pt-4 pb-[30px]">
            <QrCode :value="order.khqr.payload" :size="300" :label="en('cfd.scanToPay')" />
          </div>
        </div>
        <span class="inline-flex h-9 items-center gap-1.5 rounded-pill bg-warning-soft px-4 text-[16px] font-semibold text-warning-text">
          <Icon name="clock" :size="16" /><span class="km">{{ km('cfd.waiting') }}</span> · {{ en('cfd.waiting') }}<template v-if="countdown"> · <span class="num">{{ countdown }}</span></template>
        </span>
      </section>
    </template>

    <!-- Paid -->
    <section v-else-if="order && order.mode === 'paid'" class="flex flex-1 flex-col items-center justify-center gap-3 bg-success-fill text-white">
      <span class="flex size-[72px] items-center justify-center rounded-full bg-white text-success-fill"><Icon name="check" :size="40" /></span>
      <span class="km text-[34px] font-bold">{{ km('cfd.paidThanks') }}</span>
      <span class="text-[20px]">{{ en('cfd.paidThanks') }}</span>
      <span v-if="order.pickup" class="num text-[18px] opacity-90">{{ en('cfd.pickup') }} <b class="text-[26px]">{{ order.pickup }}</b></span>
    </section>

    <!-- Idle: now calling (kitchen shops) or welcome -->
    <section v-else class="flex flex-1 flex-col justify-between bg-ink-900 px-8 py-7 text-white">
      <div class="flex justify-between">
        <span class="text-[20px] font-bold">{{ state.shop }}</span>
        <span v-if="state.shopKm" class="km text-[16px] opacity-80">{{ state.shopKm }}</span>
      </div>
      <div v-if="hasKitchen && (calling.ready.length || calling.making.length)" class="flex flex-col gap-3">
        <span class="text-[14px] font-semibold tracking-[.06em] opacity-75">{{ en('cfd.nowCalling') }} · <span class="km">{{ km('cfd.nowCalling') }}</span></span>
        <div class="num flex flex-wrap gap-3">
          <span v-for="n in calling.ready" :key="`r${n}`" class="rounded-[12px] bg-success-fill px-[18px] text-[56px] font-bold">{{ n }}</span>
          <span v-for="n in calling.making" :key="`m${n}`" class="rounded-[12px] border-2 border-ink-600 px-[18px] text-[56px] font-bold text-line-strong">{{ n }}</span>
        </div>
      </div>
      <div v-else class="flex flex-col items-center gap-2 text-center">
        <span class="km text-[48px] font-bold">{{ km('cfd.welcome') }}</span>
        <span class="text-[28px] opacity-80">{{ en('cfd.welcome') }}</span>
      </div>
      <span class="text-[15px] opacity-75">{{ hasKitchen && (calling.ready.length || calling.making.length) ? en('cfd.callingHelp') : '' }}</span>
    </section>
  </div>
</template>
