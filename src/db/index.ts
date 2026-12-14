import Dexie, { type EntityTable } from 'dexie'
import type { Order, SaveOrderInput, SyncOpName } from '@/api/types'

/** One queued change for the server (POST /sync). Never deleted until the server confirms it. */
export interface OutboxEntry {
  seq?: number
  op: SyncOpName
  order_id: string | null
  shift_id: string | null
  data: Record<string, unknown>
  created_at: string
  attempts: number
  /** pending: will be sent · failed: the server refused it, staff must act · blocked: waits for an earlier failed change. */
  state: 'pending' | 'failed' | 'blocked'
  next_attempt_at: number
  error: { status: number; code: string; message: string; errors?: Record<string, string[]> } | null
  /** Shown in the sync log while the order is not on the server yet. */
  label: { display_number?: string | null; total_usd_cents?: number; method?: string | null } | null
}

/** Orders this device has seen or made. `server` is the last copy the server returned. */
export interface LocalOrder {
  id: string
  server: Order | null
  /** The order as the POS last saved it (sent, or waiting in the outbox). */
  draft: SaveOrderInput | null
  created_at: string
  updated_at: string
  /** Business date the device used offline (until the server's copy arrives). */
  business_date: string | null
  /** Payments taken while the order was not on the server yet (cash, offline). */
  local_payments?: LocalPayment[]
  /** Pickup / display number shown before the server assigns one. */
  local_number?: string | null
}

export interface LocalPayment {
  id: string
  method: 'cash' | 'card' | 'other'
  applied_usd_cents: number
  tendered_usd_cents: number
  tendered_khr: number
  change_usd_cents: number
  change_khr: number
  created_at: string
}

export interface StaffSession {
  staff_id: number
  token: string
  /** PBKDF2 of the PIN, so a staff member who signed in online here can unlock offline. */
  verifier: string
  salt: string
  iterations: number
  started_at: string
}

export interface KeyValue {
  key: string
  value: unknown
}

export class PosDatabase extends Dexie {
  kv!: EntityTable<KeyValue, 'key'>
  outbox!: EntityTable<OutboxEntry, 'seq'>
  orders!: EntityTable<LocalOrder, 'id'>
  staffSessions!: EntityTable<StaffSession, 'staff_id'>

  constructor(name = 'pos') {
    super(name)
    this.version(1).stores({
      kv: 'key',
      outbox: '++seq, state, order_id, shift_id',
      orders: 'id, updated_at, business_date',
      staffSessions: 'staff_id',
    })
  }
}

export const db = new PosDatabase()

export async function kvGet<T>(key: string, database: PosDatabase = db): Promise<T | undefined> {
  return (await database.kv.get(key))?.value as T | undefined
}

/**
 * A plain copy for IndexedDB: Vue's reactive proxies can't be stored
 * (DataCloneError). Everything we store is JSON data.
 */
export function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export async function kvSet(key: string, value: unknown, database: PosDatabase = db): Promise<void> {
  await database.kv.put({ key, value: plain(value) })
}

export async function kvDelete(key: string, database: PosDatabase = db): Promise<void> {
  await database.kv.delete(key)
}
