import type { OrderSummary, Payment } from '@/api/types'

export interface RealtimeEvents {
  'order.created': { order: OrderSummary }
  'order.updated': { order: OrderSummary }
  'payment.confirmed': { payment: Pick<Payment, 'id' | 'order_id' | 'method' | 'status' | 'amount_usd_cents'> & Record<string, unknown>; order?: OrderSummary }
  'kitchen.updated': Record<string, unknown>
  /** Support asked for a resync (Admin-Client "Force resync"): one device, or every device when null. */
  'device.resync': { device_id: number | null }
  /** QR menu "Call staff" / "Request bill" from a table. */
  'table.called': { kind: 'staff' | 'bill'; qr_code_id: number; table_id: number | null; place: string; at: string }
  connected: boolean
}

type Handler<T> = (payload: T) => void
const handlers = new Map<keyof RealtimeEvents, Set<Handler<never>>>()

/** Tiny event bus for branch events (Reverb) so screens can subscribe. */
export const bus = {
  on<K extends keyof RealtimeEvents>(event: K, handler: Handler<RealtimeEvents[K]>): () => void {
    const set = handlers.get(event) ?? new Set()
    set.add(handler as Handler<never>)
    handlers.set(event, set)
    return () => set.delete(handler as Handler<never>)
  },
  emit<K extends keyof RealtimeEvents>(event: K, payload: RealtimeEvents[K]): void {
    handlers.get(event)?.forEach((h) => (h as Handler<RealtimeEvents[K]>)(payload))
  },
}
