import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { chime } from '@/core/chime'
import { useOrders, type OrderView } from './orders'

const REMINDER_MS = 60_000
const COLLAPSE_MS = 8_000

/**
 * QR menu orders waiting for staff (manual accept): an open order from the QR
 * menu with nothing sent to the kitchen yet. One chime + card when it arrives,
 * the card collapses to a badge after 8 s, a reminder chime every 60 s.
 */
export const useQr = defineStore('qr', () => {
  const orders = useOrders()
  /** Ids of cards showing right now (newest first). */
  const cards = ref<string[]>([])
  let reminder: ReturnType<typeof setInterval> | undefined
  const timers = new Map<string, ReturnType<typeof setTimeout>>()

  const waiting = computed<OrderView[]>(() =>
    orders.views
      .filter((o) => o.source === 'qr' && o.status === 'open' && o.lines.length > 0 && o.lines.every((l) => l.kitchenStatus === 'pending'))
      .sort((a, b) => a.openedAt.localeCompare(b.openedAt)),
  )
  const accepted = computed<OrderView[]>(() =>
    orders.views.filter(
      (o) =>
        o.source === 'qr' &&
        (o.status === 'open' || o.status === 'sent' || o.status === 'paid') &&
        o.lines.some((l) => l.kitchenStatus === 'sent' || l.kitchenStatus === 'preparing'),
    ),
  )
  const newCount = computed(() => waiting.value.length)

  function arrived(id: string): void {
    if (!cards.value.includes(id)) cards.value = [id, ...cards.value]
    chime()
    clearTimeout(timers.get(id))
    timers.set(id, setTimeout(() => dismiss(id), COLLAPSE_MS))
    startReminder()
  }

  function dismiss(id: string): void {
    cards.value = cards.value.filter((x) => x !== id)
    clearTimeout(timers.get(id))
    timers.delete(id)
  }

  function startReminder(): void {
    if (reminder) return
    reminder = setInterval(() => {
      if (waiting.value.length > 0) chime()
      else {
        clearInterval(reminder)
        reminder = undefined
      }
    }, REMINDER_MS)
  }

  return { cards, waiting, accepted, newCount, arrived, dismiss }
})
