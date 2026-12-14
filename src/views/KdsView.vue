<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { KitchenStatus, KitchenTicket, KitchenTicketItem } from '@/api/types'
import Icon from '@/components/ui/Icon.vue'
import SourceLabel from '@/components/ui/SourceLabel.vue'
import { chime, unlockAudio } from '@/core/chime'
import { formatTime } from '@/core/format'
import { KDS_LATE_MIN, KDS_NEW_MIN, KDS_OVERDUE_MIN, KDS_RECALL_MS, activeTickets, averageMinutes, ticketAge, type TicketAge } from '@/core/kds'
import { tr, trOther } from '@/i18n'
import { bus } from '@/realtime/bus'
import { useDevice } from '@/stores/device'
import { useToast } from '@/stores/toast'

/**
 * KDS (1920×1080, dark, 6 columns): tickets oldest first, coloured by age.
 * Tap an item = ready (tap again to undo); Bump = the whole ticket is ready and
 * leaves this screen (the waiter / pickup screen takes over); Recall brings the
 * last bumped ticket back for 5 minutes. Keeps the last tickets when offline.
 */
const BUMPED_KEY = 'kds.bumped'
const { t } = useI18n()
const device = useDevice()
const toast = useToast()

const tickets = ref<KitchenTicket[]>([])
const lastOkAt = ref<number | null>(null)
const offline = ref(false)
const now = ref(Date.now())
const soundOn = ref(false)
const bumped = ref<Set<string>>(new Set(JSON.parse(localStorage.getItem(BUMPED_KEY) ?? '[]') as string[]))
const lastBump = ref<{ orderId: string; name: string; at: number } | null>(null)
let seen: Set<string> | null = null
let poll: ReturnType<typeof setInterval> | undefined
let clock: ReturnType<typeof setInterval> | undefined

watch(bumped, (b) => localStorage.setItem(BUMPED_KEY, JSON.stringify([...b].slice(-200))), { deep: true })

async function load() {
  try {
    const list = await api.kitchenTickets()
    const ids = new Set(list.flatMap((tk) => tk.items.filter((i) => i.kitchen_status === 'sent').map((i) => i.id)))
    if (seen && [...ids].some((id) => !seen!.has(id))) chime()
    seen = ids
    tickets.value = list
    // Forget bumps of tickets that are gone (served or closed).
    const present = new Set(list.map((tk) => tk.order_id))
    if ([...bumped.value].some((id) => !present.has(id))) bumped.value = new Set([...bumped.value].filter((id) => present.has(id)))
    lastOkAt.value = Date.now()
    offline.value = false
  } catch (e) {
    if (e instanceof ApiError && !e.isNetwork) toast.show(e.firstError(), { tone: 'danger', icon: 'alert' })
    offline.value = true
  }
}

const offOrder = bus.on('order.created', () => void load())
const offUpdate = bus.on('order.updated', () => void load())
const offKitchen = bus.on('kitchen.updated', () => void load())
onMounted(() => {
  void load()
  poll = setInterval(load, 15_000)
  clock = setInterval(() => (now.value = Date.now()), 1000)
})
onBeforeUnmount(() => {
  clearInterval(poll)
  clearInterval(clock)
  offOrder()
  offUpdate()
  offKitchen()
})

const visible = computed(() => activeTickets(tickets.value, bumped.value))
const avg = computed(() => averageMinutes(visible.value.map((tk) => tk.sent_at), now.value))
const offlineMin = computed(() => (lastOkAt.value ? Math.max(1, Math.round((now.value - lastOkAt.value) / 60_000)) : 1))
const canRecall = computed(() => !!lastBump.value && now.value - lastBump.value.at < KDS_RECALL_MS)

function title(tk: KitchenTicket): string {
  return tk.table?.name ?? tk.display_number
}
function elapsed(tk: KitchenTicket): string {
  if (!tk.sent_at) return ''
  const s = Math.max(0, Math.floor((now.value - new Date(tk.sent_at).getTime()) / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
const age = (tk: KitchenTicket): TicketAge => ticketAge(tk.sent_at, now.value)
const ageLabel: Record<TicketAge, string | null> = { new: 'kds.new', normal: null, late: 'kds.late', overdue: 'kds.overdue' }
function options(i: KitchenTicketItem): string {
  return [i.variant_name ? tr(i.variant_name) : null, ...i.modifiers.map((m) => tr(m.name)), i.notes].filter(Boolean).join(' · ')
}

async function setStatus(items: KitchenTicketItem[], status: Exclude<KitchenStatus, 'pending' | 'cancelled'>): Promise<boolean> {
  const before = items.map((i) => i.kitchen_status)
  items.forEach((i) => (i.kitchen_status = status))
  try {
    await api.kitchenStatus(items.map((i) => i.id), status)
    return true
  } catch (e) {
    items.forEach((i, n) => (i.kitchen_status = before[n]!))
    toast.show(e instanceof ApiError && !e.isNetwork ? e.firstError() : t('errors.network'), { tone: 'danger', icon: 'alert' })
    return false
  }
}

function toggle(i: KitchenTicketItem) {
  void setStatus([i], i.kitchen_status === 'ready' ? 'preparing' : 'ready')
}

async function bump(tk: KitchenTicket) {
  const open = tk.items.filter((i) => i.kitchen_status !== 'ready')
  if (open.length && !(await setStatus(open, 'ready'))) return
  bumped.value = new Set([...bumped.value, tk.order_id])
  lastBump.value = { orderId: tk.order_id, name: title(tk), at: Date.now() }
}

async function recall() {
  const last = lastBump.value
  if (!last) return
  const next = new Set(bumped.value)
  next.delete(last.orderId)
  bumped.value = next
  lastBump.value = null
  const tk = tickets.value.find((x) => x.order_id === last.orderId)
  if (tk) await setStatus(tk.items.filter((i) => i.kitchen_status === 'ready'), 'preparing')
}

function enableSound() {
  unlockAudio()
  soundOn.value = true
}
</script>

<template>
  <div class="flex h-dvh flex-col bg-kds-bg text-kds-text" @pointerdown.once="enableSound">
    <header class="flex h-20 flex-none items-center gap-6 border-b border-kds-line px-6">
      <span class="text-[24px] font-bold">{{ t('kds.title') }}</span>
      <span class="text-[18px] text-kds-muted">{{ device.tenant?.name }} · {{ device.branch?.name }}</span>
      <div role="tablist" class="ml-4 flex gap-2">
        <span role="tab" aria-selected="true" class="flex h-[52px] items-center rounded-control bg-kds-text px-5 text-[18px] font-semibold text-kds-bg">{{ t('kds.allStations') }}</span>
      </div>
      <span class="flex-1" />
      <button v-if="!soundOn" type="button" class="flex h-[52px] items-center gap-2 rounded-control border-2 border-kds-late px-4 text-[16px] font-semibold text-kds-late" @click="enableSound">
        <Icon name="bell" :size="18" />{{ t('kds.tapToStart') }}
      </button>
      <span class="num text-[18px] text-kds-muted">{{ t('kds.openAvg', { n: visible.length, m: avg }) }}</span>
      <span class="inline-flex h-10 items-center gap-2 rounded-pill bg-kds-raised px-3.5 text-[16px] font-semibold">
        <span class="size-2.5 rounded-full" :class="offline ? 'bg-kds-late' : 'bg-kds-ready'" />{{ offline ? t('status.offline') : t('connection.online') }}
      </span>
      <button type="button" :disabled="!canRecall" class="flex h-[52px] items-center gap-2 rounded-control bg-kds-raised px-5 text-[18px] font-semibold disabled:opacity-40" @click="recall">
        <Icon name="refund" :size="20" />{{ t('kds.recall') }}
      </button>
      <span class="num text-[30px] font-bold">{{ formatTime(now) }}</span>
    </header>

    <div v-if="offline" role="alert" class="mx-6 mt-4 flex items-center gap-4 rounded-card border-2 border-kds-late bg-kds-card px-5 py-3">
      <Icon name="cloud-off" :size="28" class="text-kds-late" />
      <div class="flex flex-1 flex-col">
        <span class="text-[20px] font-bold">{{ t('kds.offlineTitle', { n: offlineMin }) }}</span>
        <span class="text-[16px] text-kds-muted">{{ t('kds.offlineBody') }}</span>
      </div>
      <button type="button" class="h-[52px] rounded-control bg-kds-raised px-5 text-[18px] font-semibold" @click="load">{{ t('common.retry') }}</button>
    </div>

    <div v-if="visible.length === 0" class="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <Icon name="check-circle" :size="64" class="text-kds-ready" />
      <span class="text-[32px] font-bold">{{ t('kds.caughtUp') }}</span>
      <span class="text-[18px] text-kds-muted">
        {{ t('kds.caughtUpHelp') }}<template v-if="lastBump"> {{ t('kds.lastBumped', { name: lastBump.name, time: formatTime(lastBump.at) }) }}</template>
      </span>
      <button v-if="canRecall" type="button" class="mt-2 flex h-[60px] items-center gap-2 rounded-control bg-kds-raised px-6 text-[18px] font-semibold" @click="recall">
        <Icon name="refund" :size="20" />{{ t('kds.recallTicket') }}
      </button>
    </div>
    <div v-else class="grid min-h-0 flex-1 grid-cols-6 content-start items-start gap-4 overflow-y-auto px-6 py-5">
      <article v-for="tk in visible" :key="tk.order_id" class="flex flex-col overflow-hidden rounded-[14px] bg-kds-card"
        :class="age(tk) === 'overdue' ? 'border-[3px] border-kds-overdue' : age(tk) === 'late' ? 'border-[3px] border-kds-late' : age(tk) === 'new' ? 'border-[3px] border-kds-new' : 'border border-kds-line'">
        <div class="flex flex-col gap-1 px-4 py-3"
          :class="age(tk) === 'overdue' ? 'bg-kds-overdue text-kds-bg' : age(tk) === 'late' ? 'bg-kds-late text-kds-bg' : 'bg-kds-raised text-kds-text'">
          <div class="flex items-center justify-between gap-2">
            <span class="truncate text-[30px] font-bold">{{ title(tk) }}</span>
            <span class="num text-[30px] font-bold">{{ elapsed(tk) }}</span>
          </div>
          <div class="flex items-center justify-between gap-2 text-[15px]">
            <span class="flex min-w-0 items-center gap-2">
              <SourceLabel :source="tk.source" class="!h-7 !text-[14px]" />
              <span class="truncate">{{ tk.table ? tk.display_number : t(tk.type === 'takeaway' ? 'kds.takeaway' : `orderType.${tk.type}`) }}</span>
            </span>
            <span v-if="ageLabel[age(tk)]" class="flex items-center gap-1.5 text-[16px] font-bold tracking-[.04em]" :class="age(tk) === 'new' && 'text-kds-new'">
              <Icon :name="age(tk) === 'new' ? 'bell' : 'clock'" :size="16" />{{ t(ageLabel[age(tk)]!) }}
            </span>
          </div>
        </div>
        <div v-if="tk.notes" class="border-b border-kds-line px-4 py-2 text-[17px] font-semibold text-kds-late">{{ tk.notes }}</div>
        <button v-for="i in tk.items" :key="i.id" type="button" :aria-pressed="i.kitchen_status === 'ready'"
          class="flex w-full items-start gap-3 border-b border-kds-line px-4 py-3 text-left" @click="toggle(i)">
          <span v-if="i.kitchen_status === 'ready'" class="flex size-8 flex-none items-center justify-center rounded-full bg-kds-ready text-kds-bg"><Icon name="check" :size="18" /></span>
          <span v-else class="size-8 flex-none rounded-full border-2 border-kds-ring" />
          <span class="num w-[34px] text-[24px] font-bold" :class="i.kitchen_status === 'ready' && 'text-kds-dim line-through'">{{ i.qty }}</span>
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="text-[21px] leading-[1.3] font-semibold" :class="i.kitchen_status === 'ready' && 'text-kds-dim line-through'">{{ tr(i.name) }}</span>
            <span class="km text-[16px]" :class="i.kitchen_status === 'ready' ? 'text-kds-dim line-through' : 'text-kds-muted'">{{ trOther(i.name) }}</span>
            <span v-if="options(i)" class="text-[17px] font-semibold text-kds-late">{{ options(i) }}</span>
          </span>
        </button>
        <div class="p-3">
          <button type="button" class="flex h-16 w-full items-center justify-center gap-2 rounded-[12px] bg-kds-text text-[20px] font-semibold text-kds-bg" @click="bump(tk)">
            <Icon name="check" :size="22" />{{ t('kds.bump') }}
          </button>
        </div>
      </article>
    </div>

    <footer class="flex h-12 flex-none items-center gap-7 border-t border-kds-line px-6 text-[15px] text-kds-muted">
      <span class="flex items-center gap-2"><Icon name="bell" :size="16" class="text-kds-new" />{{ t('kds.legendNew', { n: KDS_NEW_MIN }) }}</span>
      <span class="flex items-center gap-2"><Icon name="clock" :size="16" class="text-kds-late" />{{ t('kds.legendLate', { n: KDS_LATE_MIN }) }}</span>
      <span class="flex items-center gap-2"><Icon name="clock" :size="16" class="text-kds-overdue" />{{ t('kds.legendOverdue', { n: KDS_OVERDUE_MIN }) }}</span>
      <span class="flex items-center gap-2">{{ t('kds.legendSource') }} <SourceLabel source="pos" /> <SourceLabel source="waiter" /> <SourceLabel source="qr" /></span>
      <span class="flex-1" />
      <span>{{ t('kds.legendHint') }}</span>
    </footer>
  </div>
</template>
