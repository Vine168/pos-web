import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { Shift } from '@/api/types'
import { kvGet, kvSet } from '@/db'
import { uuid } from '@/core/uuid'
import { useDevice } from './device'
import { useSession } from './session'
import { useSync } from './sync'

const KEY = 'shift.current'
const LAST_KEY = 'shift.lastClosed'

/** The drawer shift on this device (one at a time). Opening works offline. */
export const useShift = defineStore('shift', () => {
  const current = ref<Shift | null>(null)
  const lastClosed = ref<Shift | null>(null)
  const loaded = ref(false)

  const isOpen = computed(() => current.value?.status === 'open')

  async function load(): Promise<void> {
    current.value = (await kvGet<Shift>(KEY)) ?? null
    lastClosed.value = (await kvGet<Shift>(LAST_KEY)) ?? null
    loaded.value = true
  }

  /** Ask the server (expected cash right now). Keeps the local copy when offline. */
  async function refresh(): Promise<void> {
    try {
      const shift = await api.currentShift()
      const sync = useSync()
      // An open/close still waiting in the outbox is newer than the server's view.
      if (shift === null && current.value && (await sync.outbox.counts()).pending + (await sync.outbox.counts()).blocked > 0) return
      current.value = shift
      await kvSet(KEY, shift)
    } catch (e) {
      if (!(e instanceof ApiError) || !e.isNetwork) throw e
    }
  }

  function applyServer(shift: Shift): void {
    if (!shift) return
    if (shift.status === 'closed') {
      lastClosed.value = shift
      void kvSet(LAST_KEY, shift)
      if (current.value?.id === shift.id) {
        current.value = null
        void kvSet(KEY, null)
      }
    } else {
      current.value = shift
      void kvSet(KEY, shift)
    }
  }

  async function open(usdCents: number, khr: number): Promise<void> {
    const device = useDevice()
    const staff = useSession().staff
    const id = uuid()
    const openedAt = new Date().toISOString()
    const local: Shift = {
      id,
      branch_id: device.branch?.id ?? 0,
      device_id: device.device?.id ?? 0,
      opened_by: staff?.id ?? 0,
      closed_by: null,
      business_date: openedAt.slice(0, 10),
      status: 'open',
      opening_cash_usd_cents: usdCents,
      opening_cash_khr: khr,
      expected_cash_usd_cents: usdCents,
      expected_cash_khr: khr,
      counted_cash_usd_cents: null,
      counted_cash_khr: null,
      variance_usd_cents: null,
      variance_khr: null,
      variance_total_usd_cents: null,
      exchange_rate: device.rate,
      variance_note: null,
      opened_at: openedAt,
      closed_at: null,
    }
    current.value = local
    await kvSet(KEY, local)
    const { result } = await useSync().submit({
      op: 'shift.open',
      shift_id: id,
      data: { id, opening_cash_usd_cents: usdCents, opening_cash_khr: khr, opened_at: openedAt },
    })
    if (result && result.status >= 400) {
      current.value = null
      await kvSet(KEY, null)
      if (result.code === 'SHIFT_ALREADY_OPEN') await refresh()
      throw new ApiError(result.message ?? 'Error', result.code ?? 'ERROR', result.status, result.errors ?? {})
    }
  }

  async function close(countedUsdCents: number, countedKhr: number, note: string | null): Promise<Shift | null> {
    const shift = current.value
    if (!shift) return null
    const { result } = await useSync().submit({
      op: 'shift.close',
      shift_id: shift.id,
      data: { counted_cash_usd_cents: countedUsdCents, counted_cash_khr: countedKhr, variance_note: note || null },
    })
    if (result && result.status >= 400) {
      throw new ApiError(result.message ?? 'Error', result.code ?? 'ERROR', result.status, result.errors ?? {})
    }
    const closed: Shift = (result?.data as Shift | undefined) ?? {
      ...shift,
      status: 'closed',
      counted_cash_usd_cents: countedUsdCents,
      counted_cash_khr: countedKhr,
      variance_note: note,
      closed_at: new Date().toISOString(),
    }
    applyServer({ ...closed, status: 'closed' })
    return closed
  }

  async function cashMovement(type: 'in' | 'out', usdCents: number, khr: number, reason: string): Promise<void> {
    const shift = current.value
    if (!shift) return
    const id = uuid()
    const { result } = await useSync().submit({
      op: 'cash_movement.create',
      shift_id: shift.id,
      data: { id, type, amount_usd_cents: usdCents, amount_khr: khr, reason },
    })
    if (result && result.status >= 400) {
      throw new ApiError(result.message ?? 'Error', result.code ?? 'ERROR', result.status, result.errors ?? {})
    }
    void refresh()
  }

  return { current, lastClosed, loaded, isOpen, load, refresh, applyServer, open, close, cashMovement }
})
