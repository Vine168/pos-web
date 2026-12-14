import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PosDatabase } from '@/db'
import { Outbox, backoffDelay, type SyncTransport } from '../outbox'
import type { SyncOperation, SyncResult } from '@/api/types'

/** An idempotent fake of POST /api/v1/sync: same id twice = same record, never a duplicate. */
class FakeServer {
  orders = new Map<string, { id: string; version: number; items: unknown[] }>()
  payments = new Map<string, { id: string; order_id: string }>()
  calls = 0
  /** network: request lost before the server · lostReply: processed, but the answer never arrives. */
  mode: 'ok' | 'network' | 'lostReply' | 'serverError' = 'ok'
  refuse: ((op: SyncOperation) => SyncResult | null) | null = null

  transport: SyncTransport = {
    send: async (operations) => {
      this.calls++
      if (this.mode === 'network') throw Object.assign(new Error('offline'), { status: 0 })
      if (this.mode === 'serverError') throw Object.assign(new Error('down'), { status: 503 })
      const results = operations.map((op, index) => this.apply(op, index))
      if (this.mode === 'lostReply') throw Object.assign(new Error('timeout'), { status: 0 })
      return results
    },
  }

  apply(op: SyncOperation, index: number): SyncResult {
    const refused = this.refuse?.(op)
    if (refused) return { ...refused, index }
    if (op.op === 'order.save') {
      const id = op.data.id as string
      const existing = this.orders.get(id)
      const order = { id, version: (existing?.version ?? 0) + 1, items: op.data.items as unknown[] }
      this.orders.set(id, order)
      return { index, op: op.op, status: existing ? 200 : 201, data: order }
    }
    if (op.op === 'payment.create') {
      if (!this.orders.has(op.order_id!)) return { index, op: op.op, status: 404, code: 'NOT_FOUND', message: 'Not found' }
      const id = op.data.id as string
      const created = !this.payments.has(id)
      this.payments.set(id, { id, order_id: op.order_id! })
      return { index, op: op.op, status: created ? 201 : 200, data: { id } }
    }
    return { index, op: op.op, status: 200, data: {} }
  }
}

let db: PosDatabase
let server: FakeServer
let clock: number
let confirmed: string[]

function outbox(): Outbox {
  return new Outbox(
    db,
    server.transport,
    { confirmed: (e) => void confirmed.push(`${e.op}:${(e.data.id as string) ?? ''}`) },
    () => clock,
  )
}

function sale(id: string) {
  return { op: 'order.save' as const, order_id: id, data: { id, items: [{ id: `${id}-l1`, product_id: 1, qty: 1 }] } }
}

function cash(orderId: string, id: string) {
  return { op: 'payment.create' as const, order_id: orderId, data: { id, method: 'cash', tendered_usd_cents: 1000 } }
}

beforeEach(() => {
  db = new PosDatabase(`test-${Math.random()}`)
  server = new FakeServer()
  clock = 1_000_000
  confirmed = []
})

afterEach(async () => {
  await db.delete()
})

describe('outbox', () => {
  it('syncs a sale made offline exactly once', async () => {
    const box = outbox()
    server.mode = 'network'
    await box.enqueue(sale('o1'))
    await box.enqueue(cash('o1', 'p1'))

    const offline = await box.flush()
    expect(offline.unreachable).toBe(true)
    expect(await db.outbox.count()).toBe(2) // nothing lost

    // The server gets the batch, but its answer is lost on the way back.
    server.mode = 'lostReply'
    clock += 120_000
    await box.flush()
    expect(server.orders.size).toBe(1)
    expect(await db.outbox.count()).toBe(2) // not confirmed, so kept

    // Back online: resending returns the same records, never duplicates.
    server.mode = 'ok'
    clock += 120_000
    const report = await box.flush()
    expect(report.confirmed).toBe(2)
    expect(await db.outbox.count()).toBe(0)
    expect(server.orders.size).toBe(1)
    expect(server.payments.size).toBe(1)
    expect(confirmed).toEqual(['order.save:o1', 'payment.create:p1'])

    // Nothing is sent twice after confirmation.
    const calls = server.calls
    await box.flush({ force: true })
    expect(server.calls).toBe(calls)
  })

  it('replaces a waiting save of the same order instead of queueing both', async () => {
    const box = outbox()
    await box.enqueue(sale('o1'))
    await box.enqueue({ ...sale('o1'), data: { id: 'o1', items: [] } })
    expect(await db.outbox.count()).toBe(1)
    expect((await db.outbox.toArray())[0]!.data.items).toEqual([])
  })

  it('keeps a refused change for staff and holds back what depends on it', async () => {
    const box = outbox()
    server.refuse = (op) =>
      op.op === 'order.save' && op.data.id === 'bad'
        ? { index: 0, op: op.op, status: 422, code: 'VALIDATION_FAILED', message: 'Price changed', errors: { 'items.0.unit_price_usd_cents': ['Price changed'] } }
        : null
    await box.enqueue(sale('bad'))
    await box.enqueue(cash('bad', 'p-bad'))
    await box.enqueue(sale('good'))

    const report = await box.flush()
    expect(report.failed).toBe(1)
    expect(server.orders.has('good')).toBe(true)
    const left = await db.outbox.orderBy('seq').toArray()
    expect(left.map((e) => e.state)).toEqual(['failed', 'blocked'])
    expect(left[0]!.error?.code).toBe('VALIDATION_FAILED')
    expect(server.payments.size).toBe(0) // the payment never failed on its own

    // Staff fixes it (e.g. accepts the new price): both go through, once.
    server.refuse = null
    await box.retry(left[0]!.seq!, { id: 'bad', items: [] })
    await box.flush()
    expect(await db.outbox.count()).toBe(0)
    expect(server.payments.size).toBe(1)
  })

  it('removes only refused changes, and releases what they held back', async () => {
    const box = outbox()
    server.refuse = (op) => (op.op === 'order.save' && op.data.id === 'bad' ? { index: 0, op: op.op, status: 422, code: 'ITEM_SOLD_OUT', message: 'Sold out' } : null)
    server.mode = 'network'
    const pendingSeq = await box.enqueue(sale('later'))
    expect(await box.discard(pendingSeq)).toBe(false) // still waiting: may yet reach the server
    server.mode = 'ok'
    await box.flush()

    const failedSeq = (await box.submit(sale('bad'))).seq
    // Saved again from the cart: queued behind the refused one.
    server.refuse = null
    const again = await box.enqueue({ ...sale('bad'), data: { id: 'bad', items: [] } })
    expect((await db.outbox.get(again))!.state).toBe('blocked')

    expect(await box.discard(failedSeq)).toBe(true)
    expect((await db.outbox.get(again))!.state).toBe('pending')
    await box.flush()
    expect(await db.outbox.count()).toBe(0)
    expect(server.orders.get('bad')!.items).toEqual([])
  })

  it('backs off after network errors but a forced flush retries now', async () => {
    const box = outbox()
    server.mode = 'serverError'
    await box.enqueue(sale('o1'))
    await box.flush()
    const [entry] = await db.outbox.toArray()
    expect(entry!.attempts).toBe(1)
    expect(entry!.next_attempt_at).toBeGreaterThan(clock)

    server.mode = 'ok'
    const early = await box.flush()
    expect(early.sent).toBe(0)
    const forced = await box.flush({ force: true })
    expect(forced.confirmed).toBe(1)
  })

  it('submit returns the server answer online and null when offline', async () => {
    const box = outbox()
    const online = await box.submit(sale('o1'))
    expect(online.result?.status).toBe(201)

    server.mode = 'network'
    const offline = await box.submit(sale('o2'))
    expect(offline.result).toBeNull()
    expect(await db.outbox.count()).toBe(1)
  })

  it('waits longer after each failure, up to a minute', () => {
    const mid = () => 0.5
    expect(backoffDelay(1, mid)).toBe(1000)
    expect(backoffDelay(3, mid)).toBe(4000)
    expect(backoffDelay(20, mid)).toBe(60000)
  })
})
