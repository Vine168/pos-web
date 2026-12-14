import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { Order, Shift, SyncOperation } from '@/api/types'
import { db, type OutboxEntry } from '@/db'
import { Outbox, type EnqueueInput } from '@/sync/outbox'
import { useOrders } from './orders'
import { useShift } from './shift'

/**
 * Connection + the outbox. Online is quiet; offline is amber and counts
 * what waits; only a refused sale asks staff to act (sync log).
 */
export const useSync = defineStore('sync', () => {
  const online = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
  const syncing = ref(false)
  const pending = ref(0)
  const failed = ref(0)
  const blocked = ref(0)
  const lastSyncAt = ref<string | null>(null)
  let timer: ReturnType<typeof setInterval> | undefined

  const waiting = computed(() => pending.value + blocked.value + failed.value)
  const state = computed<'online' | 'offline' | 'syncing' | 'failed'>(() =>
    failed.value > 0 ? 'failed' : !online.value ? 'offline' : syncing.value && pending.value > 0 ? 'syncing' : 'online',
  )

  const outbox = new Outbox(
    db,
    {
      send: async (ops: SyncOperation[]) => {
        try {
          const results = await api.sync(ops)
          markOnline()
          return results
        } catch (e) {
          if (e instanceof ApiError && e.isNetwork) online.value = false
          throw e
        }
      },
    },
    {
      confirmed: (entry: OutboxEntry, data: unknown) => applyConfirmed(entry, data),
      changed: () => void refreshCounts(),
    },
  )

  async function applyConfirmed(entry: OutboxEntry, data: unknown): Promise<void> {
    const orders = useOrders()
    if (entry.op === 'order.save' || entry.op === 'order.void') await orders.applyServer(data as Order)
    else if (entry.op === 'payment.create') {
      const order = (data as { order?: Order }).order
      if (order) await orders.applyServer(order)
      else if (entry.order_id) void orders.fetch(entry.order_id)
    } else if (entry.op === 'refund.create' && entry.order_id) void orders.fetch(entry.order_id)
    else if (entry.op === 'shift.open' || entry.op === 'shift.close') useShift().applyServer(data as Shift)
    lastSyncAt.value = new Date().toISOString()
  }

  async function refreshCounts(): Promise<void> {
    const c = await outbox.counts()
    pending.value = c.pending
    failed.value = c.failed
    blocked.value = c.blocked
  }

  function markOnline(): void {
    online.value = true
  }

  function markOffline(): void {
    online.value = false
  }

  async function flush(force = false): Promise<void> {
    if (syncing.value && !force) return
    syncing.value = true
    try {
      const report = await outbox.flush({ force })
      if (report.unreachable) online.value = false
    } finally {
      syncing.value = false
      await refreshCounts()
    }
  }

  async function probe(): Promise<boolean> {
    try {
      await api.health()
      markOnline()
      return true
    } catch (e) {
      if (e instanceof ApiError && e.isNetwork) online.value = false
      return false
    }
  }

  function start(): void {
    void refreshCounts()
    window.addEventListener('online', () => void probe().then((ok) => (ok ? flush(true) : undefined)))
    window.addEventListener('offline', markOffline)
    clearInterval(timer)
    timer = setInterval(async () => {
      if (!online.value) await probe()
      if (online.value && pending.value > 0) await flush()
    }, 15_000)
    void probe().then(() => flush(true))
  }

  /** Queue + try now. `result` is null when it stays queued offline (still safe on the device). */
  function submit(input: EnqueueInput) {
    return outbox.submit(input).finally(() => void refreshCounts())
  }

  function enqueue(input: EnqueueInput) {
    return outbox.enqueue(input).then((seq) => {
      void flush()
      return seq
    })
  }

  async function entries(): Promise<OutboxEntry[]> {
    return db.outbox.orderBy('seq').toArray()
  }

  async function retry(seq: number, data?: Record<string, unknown>): Promise<void> {
    await outbox.retry(seq, data)
    await flush(true)
  }

  /** Staff remove a refused change; the server copy of its order is loaded back. */
  async function discard(seq: number): Promise<boolean> {
    const entry = await db.outbox.get(seq)
    const removed = await outbox.discard(seq)
    await refreshCounts()
    if (removed && entry?.order_id) await useOrders().fetch(entry.order_id).catch(() => null)
    if (removed) void flush()
    return removed
  }

  return {
    online,
    syncing,
    pending,
    failed,
    blocked,
    waiting,
    state,
    lastSyncAt,
    outbox,
    start,
    flush,
    probe,
    submit,
    enqueue,
    entries,
    retry,
    discard,
    markOnline,
    markOffline,
    refreshCounts,
  }
})
