/**
 * The outbox: every sale, payment, refund and shift change is written to
 * IndexedDB first and sent with POST /api/v1/sync. Rules:
 *  - an entry is deleted only after the server confirms it (2xx);
 *  - resending is safe: every record has a client UUID and the server is idempotent;
 *  - order is kept per order / shift: a refused change blocks the ones after it;
 *  - network errors and 5xx retry with backoff; 4xx needs a person (sync log).
 */
import { plain, type PosDatabase, type OutboxEntry } from '@/db'
import type { SyncOperation, SyncResult } from '@/api/types'

export interface SyncTransport {
  send(operations: SyncOperation[]): Promise<SyncResult[]>
}

export interface OutboxHooks {
  /** A change the server accepted, with the record it returned. */
  confirmed?(entry: OutboxEntry, data: unknown): Promise<void> | void
  /** Something changed (counts, states) — refresh the UI. */
  changed?(): void
}

export interface FlushReport {
  sent: number
  confirmed: number
  failed: number
  /** The request did not reach the server (offline or server down). */
  unreachable: boolean
}

export type EnqueueInput = Pick<OutboxEntry, 'op' | 'data'> &
  Partial<Pick<OutboxEntry, 'order_id' | 'shift_id' | 'label'>>

const BATCH = 50
const MAX_DELAY_MS = 60_000

export function backoffDelay(attempts: number, random = Math.random): number {
  const base = Math.min(1000 * 2 ** Math.max(0, attempts - 1), MAX_DELAY_MS)
  return Math.round(base * (0.8 + random() * 0.4))
}

function isTransient(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500
}

function subjectOf(e: Pick<OutboxEntry, 'order_id' | 'shift_id'>): string | null {
  return e.order_id ? `order:${e.order_id}` : e.shift_id ? `shift:${e.shift_id}` : null
}

export class Outbox {
  private flushing: Promise<FlushReport> | null = null
  private inFlight = new Set<number>()
  private waiters = new Map<number, ((r: SyncResult | null) => void)[]>()

  constructor(
    private readonly db: PosDatabase,
    private readonly transport: SyncTransport,
    private readonly hooks: OutboxHooks = {},
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Queue a change. Saving the same order again while the previous save is
   * still waiting replaces it (a save always carries the whole order).
   */
  async enqueue(input: EnqueueInput): Promise<number> {
    const entry: OutboxEntry = {
      op: input.op,
      order_id: input.order_id ?? null,
      shift_id: input.shift_id ?? null,
      data: plain(input.data),
      label: input.label ? plain(input.label) : null,
      created_at: new Date(this.now()).toISOString(),
      attempts: 0,
      state: 'pending',
      next_attempt_at: 0,
      error: null,
    }

    const seq = await this.db.transaction('rw', this.db.outbox, async () => {
      if (entry.op === 'order.save' && entry.order_id) {
        const forOrder = await this.db.outbox.where('order_id').equals(entry.order_id).sortBy('seq')
        const last = forOrder.at(-1)
        if (last?.seq !== undefined && last.op === 'order.save' && last.state !== 'failed' && !this.inFlight.has(last.seq)) {
          await this.db.outbox.update(last.seq, { data: entry.data, label: entry.label ?? last.label, state: last.state })
          return last.seq
        }
        if (forOrder.some((e) => e.state === 'failed' || e.state === 'blocked')) entry.state = 'blocked'
      } else {
        const subject = subjectOf(entry)
        if (subject) {
          const related = entry.order_id
            ? await this.db.outbox.where('order_id').equals(entry.order_id).toArray()
            : await this.db.outbox.where('shift_id').equals(entry.shift_id!).toArray()
          if (related.some((e) => e.state === 'failed' || e.state === 'blocked')) entry.state = 'blocked'
        }
      }
      return (await this.db.outbox.add(entry)) as number
    })
    this.hooks.changed?.()
    return seq
  }

  /** Is anything for this order still waiting to reach the server? */
  async hasPending(orderId: string): Promise<boolean> {
    return (await this.db.outbox.where('order_id').equals(orderId).count()) > 0
  }

  async counts(): Promise<{ pending: number; failed: number; blocked: number }> {
    const all = await this.db.outbox.toArray()
    return {
      pending: all.filter((e) => e.state === 'pending').length,
      failed: all.filter((e) => e.state === 'failed').length,
      blocked: all.filter((e) => e.state === 'blocked').length,
    }
  }

  /** Resolves with the server's answer for this entry (null if it is still waiting after a flush). */
  waitFor(seq: number): Promise<SyncResult | null> {
    return new Promise((resolve) => {
      const list = this.waiters.get(seq) ?? []
      list.push(resolve)
      this.waiters.set(seq, list)
    })
  }

  private settle(seq: number, result: SyncResult | null): void {
    const list = this.waiters.get(seq)
    if (!list) return
    this.waiters.delete(seq)
    for (const resolve of list) resolve(result)
  }

  /**
   * Queue a change and try to send it right away. `result` is the server's
   * answer, or null when it stays queued (offline): the sale is still safe.
   */
  async submit(input: EnqueueInput): Promise<{ seq: number; result: SyncResult | null }> {
    const seq = await this.enqueue(input)
    const waiting = this.waitFor(seq)
    await this.flush({ force: true })
    // A flush that was already running may have finished without this entry.
    if (this.waiters.has(seq)) await this.flush({ force: true })
    this.settle(seq, null)
    return { seq, result: await waiting }
  }

  /** Send what is due. Only one flush runs at a time; callers share it. */
  flush(options: { force?: boolean } = {}): Promise<FlushReport> {
    if (this.flushing) return this.flushing
    this.flushing = this.run(options.force ?? false).finally(() => {
      this.flushing = null
    })
    return this.flushing
  }

  private async run(force: boolean): Promise<FlushReport> {
    const report: FlushReport = { sent: 0, confirmed: 0, failed: 0, unreachable: false }
    // Each entry is tried at most once per flush (a forced flush must not spin on a 5xx).
    const tried = new Set<number>()

    for (;;) {
      const now = this.now()
      const due = (await this.db.outbox.where('state').equals('pending').sortBy('seq')).filter(
        (e) => !tried.has(e.seq!) && (force || e.next_attempt_at <= now),
      )
      // Keep order per subject: a waiting earlier change holds back later ones.
      const all = await this.db.outbox.orderBy('seq').toArray()
      const held = new Set<string>()
      const batch: OutboxEntry[] = []
      const dueSeqs = new Set(due.map((e) => e.seq))
      for (const e of all) {
        const subject = subjectOf(e)
        if (subject && held.has(subject)) continue
        if (!dueSeqs.has(e.seq)) {
          if (subject) held.add(subject)
          continue
        }
        batch.push(e)
        if (batch.length >= BATCH) break
      }
      if (batch.length === 0) break

      const ops: SyncOperation[] = batch.map((e) => ({
        op: e.op,
        order_id: e.order_id,
        shift_id: e.shift_id,
        data: e.data,
      }))
      batch.forEach((e) => {
        this.inFlight.add(e.seq!)
        tried.add(e.seq!)
      })
      let results: SyncResult[]
      try {
        report.sent += batch.length
        results = await this.transport.send(ops)
      } catch (error) {
        const status = (error as { status?: number }).status ?? 0
        await this.retryLater(batch)
        batch.forEach((e) => this.inFlight.delete(e.seq!))
        if (isTransient(status)) {
          report.unreachable = true
          batch.forEach((e) => this.settle(e.seq!, null))
          break
        }
        // The whole request was refused (e.g. 401/422 on the envelope): try again later.
        batch.forEach((e) => this.settle(e.seq!, null))
        break
      }

      const failedSubjects = new Set<string>()
      for (let i = 0; i < batch.length; i++) {
        const entry = batch[i]!
        const result = results[i] ?? { index: i, op: entry.op, status: 0, code: 'NO_RESULT', message: 'No result' }
        const subject = subjectOf(entry)
        this.inFlight.delete(entry.seq!)

        if (subject && failedSubjects.has(subject)) {
          // An earlier change for the same order/shift failed in this batch:
          // this one only failed because of it.
          await this.db.outbox.update(entry.seq!, { state: 'blocked', attempts: entry.attempts + 1 })
          this.settle(entry.seq!, null)
          continue
        }

        if (result.status >= 200 && result.status < 300) {
          await this.db.outbox.delete(entry.seq!)
          report.confirmed++
          await this.hooks.confirmed?.(entry, result.data)
          this.settle(entry.seq!, result)
        } else if (isTransient(result.status)) {
          if (subject) failedSubjects.add(subject)
          await this.retryLater([entry])
          this.settle(entry.seq!, null)
        } else {
          if (subject) failedSubjects.add(subject)
          report.failed++
          await this.db.outbox.update(entry.seq!, {
            state: 'failed',
            attempts: entry.attempts + 1,
            error: {
              status: result.status,
              code: result.code ?? 'ERROR',
              message: result.message ?? '',
              errors: result.errors,
            },
          })
          await this.blockFollowers(entry)
          this.settle(entry.seq!, result)
        }
      }
      this.hooks.changed?.()
    }

    this.hooks.changed?.()
    return report
  }

  private async retryLater(entries: OutboxEntry[]): Promise<void> {
    const now = this.now()
    await this.db.transaction('rw', this.db.outbox, async () => {
      for (const e of entries) {
        const fresh = await this.db.outbox.get(e.seq!)
        if (!fresh) continue
        const attempts = fresh.attempts + 1
        await this.db.outbox.update(e.seq!, { attempts, next_attempt_at: now + backoffDelay(attempts) })
      }
    })
  }

  private async blockFollowers(entry: OutboxEntry): Promise<void> {
    const subject = subjectOf(entry)
    if (!subject) return
    const followers = entry.order_id
      ? await this.db.outbox.where('order_id').equals(entry.order_id).toArray()
      : await this.db.outbox.where('shift_id').equals(entry.shift_id!).toArray()
    for (const f of followers) {
      if (f.seq! > entry.seq! && f.state === 'pending') await this.db.outbox.update(f.seq!, { state: 'blocked' })
    }
  }

  /** Staff fixed the cause (or want to try again): send it, and what it was holding back. */
  async retry(seq: number, data?: Record<string, unknown>): Promise<void> {
    const entry = await this.db.outbox.get(seq)
    if (!entry) return
    await this.db.transaction('rw', this.db.outbox, async () => {
      await this.db.outbox.update(seq, {
        state: 'pending',
        error: null,
        next_attempt_at: 0,
        ...(data ? { data: plain(data) } : {}),
      })
      const followers = entry.order_id
        ? await this.db.outbox.where('order_id').equals(entry.order_id).toArray()
        : entry.shift_id
          ? await this.db.outbox.where('shift_id').equals(entry.shift_id).toArray()
          : []
      for (const f of followers) {
        if (f.seq! > seq && f.state === 'blocked') await this.db.outbox.update(f.seq!, { state: 'pending', next_attempt_at: 0 })
      }
    })
    this.hooks.changed?.()
  }

  /**
   * Remove a change the server refused (staff fixed it another way, or saved
   * the order again from the cart). What it was holding back is released.
   * Only failed entries can be removed: anything else may still reach the server.
   */
  async discard(seq: number): Promise<boolean> {
    const entry = await this.db.outbox.get(seq)
    if (!entry || entry.state !== 'failed') return false
    await this.db.transaction('rw', this.db.outbox, async () => {
      await this.db.outbox.delete(seq)
      const related = entry.order_id
        ? await this.db.outbox.where('order_id').equals(entry.order_id).sortBy('seq')
        : entry.shift_id
          ? await this.db.outbox.where('shift_id').equals(entry.shift_id).sortBy('seq')
          : []
      for (const f of related) {
        if (f.state === 'failed') break
        if (f.state === 'blocked') await this.db.outbox.update(f.seq!, { state: 'pending', next_attempt_at: 0 })
      }
    })
    this.hooks.changed?.()
    return true
  }
}
