import { defineStore } from 'pinia'
import { computed, ref, shallowRef, triggerRef } from 'vue'
import { api } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type {
  MoveItemsInput,
  Approval,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentInput,
  RefundInput,
  SaveOrderInput,
  SyncResult,
  Translated,
} from '@/api/types'
import { db, plain, type LocalOrder, type LocalPayment } from '@/db'
import { calculateTotals } from '@/core/pricing'
import { applyRounding, usdCentsToKhr } from '@/core/money'
import { useDevice } from './device'
import { useSession } from './session'
import { useSync } from './sync'

export interface OrderLineView {
  id: string
  productId: number | null
  variantId: number | null
  name: Translated
  variantName: Translated | null
  modifiers: Translated[]
  modifierIds: number[]
  qty: number
  unitCents: number
  totalCents: number
  notes: string | null
  kitchenStatus: OrderItem['kitchen_status']
}

/** One shape for an order, whether the server has it yet or not. */
export interface OrderView {
  id: string
  displayNumber: string | null
  status: OrderStatus
  source: OrderSource
  type: OrderType
  tableId: number | null
  staffId: number | null
  subtotalCents: number
  discountCents: number
  serviceCents: number
  taxCents: number
  totalCents: number
  totalKhr: number
  paidCents: number
  refundedCents: number
  dueCents: number
  dueKhr: number
  rate: number
  openedAt: string
  paidAt: string | null
  notes: string | null
  version: number | null
  synced: boolean
  lines: OrderLineView[]
  server: Order | null
  localPayments: LocalPayment[]
}

export class ApprovalNeedsOnline extends Error {}

/** "#047" → "047": screens add their own "#" (or "QR #"). */
export function plainNumber(n: string | null | undefined): string | null {
  return n ? n.replace(/^#/, '') : null
}

export interface SaveOutcome {
  order: OrderView
  /** The server answered (false = queued offline, still safe). */
  confirmed: boolean
  error: ApiError | null
}

function toApiError(r: SyncResult): ApiError {
  return new ApiError(r.message ?? 'Error', r.code ?? 'ERROR', r.status, r.errors ?? {})
}

export const useOrders = defineStore('orders', () => {
  const byId = shallowRef(new Map<string, LocalOrder>())
  const loading = ref(false)
  const loadError = ref<ApiError | null>(null)

  function put(local: LocalOrder): void {
    byId.value.set(local.id, local)
    triggerRef(byId)
  }

  async function load(): Promise<void> {
    const since = new Date(Date.now() - 3 * 86_400_000).toISOString()
    const rows = await db.orders.where('updated_at').above(since).toArray()
    byId.value = new Map(rows.map((r) => [r.id, r]))
  }

  async function applyServer(order: Order): Promise<void> {
    if (!order?.id) return
    const existing = byId.value.get(order.id) ?? (await db.orders.get(order.id))
    const pendingHere = await useSync().outbox.hasPending(order.id)
    const local: LocalOrder = {
      id: order.id,
      server: order,
      // A newer local edit still waiting keeps its draft; otherwise the server copy is the truth.
      draft: pendingHere ? (existing?.draft ?? null) : null,
      created_at: existing?.created_at ?? order.opened_at,
      updated_at: new Date().toISOString(),
      business_date: order.business_date,
      local_payments: pendingHere ? existing?.local_payments : [],
      local_number: existing?.local_number ?? null,
    }
    await db.orders.put(plain(local))
    put(local)
  }

  async function fetch(id: string): Promise<OrderView | null> {
    try {
      await applyServer(await api.order(id))
    } catch (e) {
      if (!(e instanceof ApiError) || !e.isNetwork) throw e
    }
    const local = byId.value.get(id)
    return local ? view(local) : null
  }

  /** Today's orders from the server (merged with what is on the device). */
  async function refresh(params: { source?: OrderSource; status?: OrderStatus; business_date?: string } = {}): Promise<void> {
    loading.value = true
    loadError.value = null
    try {
      const res = await api.orders({ per_page: 100, ...params })
      for (const order of res.data) await applyServer(order)
      useSync().markOnline()
    } catch (e) {
      loadError.value = e instanceof ApiError ? e : new ApiError(String(e), 'ERROR', 0)
    } finally {
      loading.value = false
    }
  }

  function view(local: LocalOrder): OrderView {
    const device = useDevice()
    const s = local.server
    const d = local.draft
    const localPayments = local.local_payments ?? []
    const localPaid = localPayments.reduce((a, p) => a + p.applied_usd_cents, 0)

    if (s && !d) {
      const lines = (s.items ?? []).map<OrderLineView>((i) => ({
        id: i.id,
        productId: i.product_id,
        variantId: i.variant_id,
        name: i.name,
        variantName: i.variant_name,
        modifiers: i.modifiers.map((m) => m.name),
        modifierIds: i.modifiers.map((m) => m.modifier_id).filter((x): x is number => x !== null),
        qty: i.qty,
        unitCents: i.unit_price_usd_cents + i.modifiers_usd_cents,
        totalCents: i.total_usd_cents,
        notes: i.notes,
        kitchenStatus: i.kitchen_status,
      }))
      const due = Math.max(0, s.due_usd_cents - localPaid)
      return {
        id: s.id,
        displayNumber: plainNumber(s.display_number),
        status: localPaid > 0 && due === 0 ? 'paid' : s.status,
        source: s.source,
        type: s.type,
        tableId: s.table_id,
        staffId: s.staff_id,
        subtotalCents: s.subtotal_usd_cents,
        discountCents: s.discount_usd_cents,
        serviceCents: s.service_usd_cents,
        taxCents: s.tax_usd_cents,
        totalCents: s.total_usd_cents,
        totalKhr: s.total_khr,
        paidCents: s.paid_usd_cents + localPaid,
        refundedCents: s.refunded_usd_cents,
        dueCents: due,
        dueKhr: localPaid ? applyRounding(usdCentsToKhr(due, s.exchange_rate), s.khr_rounding) : s.due_khr,
        rate: s.exchange_rate,
        openedAt: s.opened_at,
        paidAt: s.paid_at,
        notes: s.notes,
        version: s.version,
        synced: localPayments.length === 0,
        lines,
        server: s,
        localPayments,
      }
    }

    // Not on the server yet (or a newer edit waits): price it from the catalog, like the server will.
    const draft = d ?? { id: local.id, items: [] }
    const lines = draft.items.map<OrderLineView>((i) => {
      const p = i.product_id ? device.productById.get(i.product_id) : undefined
      const variant = p?.variants.find((v) => v.id === i.variant_id) ?? null
      const mods = (i.modifier_ids ?? [])
        .map((id) => {
          for (const g of device.modifierGroups.values()) {
            const m = g.modifiers.find((x) => x.id === id)
            if (m) return m
          }
          return null
        })
        .filter((m): m is NonNullable<typeof m> => !!m)
      const serverLine = s?.items?.find((x) => x.id === i.id)
      const unit = i.price_override && i.unit_price_usd_cents != null
        ? i.unit_price_usd_cents
        : (p?.price_usd_cents ?? serverLine?.unit_price_usd_cents ?? 0) + (variant?.price_delta_usd_cents ?? 0)
      const modsCents = mods.reduce((a, m) => a + m.price_usd_cents, 0)
      return {
        id: i.id,
        productId: i.product_id,
        variantId: i.variant_id ?? null,
        name: p?.name ?? serverLine?.name ?? {},
        variantName: variant?.name ?? null,
        modifiers: mods.map((m) => m.name),
        modifierIds: mods.map((m) => m.id),
        qty: i.qty,
        unitCents: unit + modsCents,
        totalCents: (unit + modsCents) * i.qty,
        notes: i.notes ?? null,
        kitchenStatus: serverLine?.kitchen_status ?? (draft.send_to_kitchen ? 'sent' : 'pending'),
      }
    })
    const rate = s?.exchange_rate ?? device.rate
    const totals = calculateTotals(
      lines.map((l) => ({ unitPriceCents: l.unitCents, modifiersCents: 0, qty: l.qty })),
      draft.discount ?? null,
      { ...device.pricing, rate },
    )
    totals.lineTotalCents.forEach((t, idx) => (lines[idx]!.totalCents = t))
    const serverPaid = s?.paid_usd_cents ?? 0
    const due = Math.max(0, totals.totalCents - serverPaid - localPaid)
    return {
      id: local.id,
      displayNumber: plainNumber(s?.display_number ?? local.local_number ?? null),
      status: due === 0 && totals.totalCents > 0 && localPaid + serverPaid > 0 ? 'paid' : (s?.status ?? (draft.send_to_kitchen ? 'sent' : 'open')),
      source: s?.source ?? 'pos',
      type: draft.type ?? s?.type ?? 'takeaway',
      tableId: draft.table_id ?? s?.table_id ?? null,
      staffId: s?.staff_id ?? useSession().staff?.id ?? null,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      serviceCents: totals.serviceCents,
      taxCents: totals.taxCents,
      totalCents: totals.totalCents,
      totalKhr: totals.totalKhr,
      paidCents: serverPaid + localPaid,
      refundedCents: s?.refunded_usd_cents ?? 0,
      dueCents: due,
      dueKhr: applyRounding(usdCentsToKhr(due, rate), device.rounding),
      rate,
      openedAt: draft.opened_at ?? local.created_at,
      paidAt: s?.paid_at ?? null,
      notes: draft.notes ?? null,
      version: s?.version ?? null,
      synced: false,
      lines,
      server: s,
      localPayments,
    }
  }

  const views = computed(() => [...byId.value.values()].map(view).sort((a, b) => b.openedAt.localeCompare(a.openedAt)))

  function get(id: string): OrderView | null {
    const local = byId.value.get(id)
    return local ? view(local) : null
  }

  async function storeDraft(input: SaveOrderInput, localNumber?: string | null): Promise<LocalOrder> {
    const existing = byId.value.get(input.id) ?? (await db.orders.get(input.id))
    const now = new Date().toISOString()
    const local: LocalOrder = {
      id: input.id,
      server: existing?.server ?? null,
      draft: input,
      created_at: existing?.created_at ?? input.opened_at ?? now,
      updated_at: now,
      business_date: existing?.business_date ?? null,
      local_payments: existing?.local_payments ?? [],
      local_number: existing?.local_number ?? localNumber ?? null,
    }
    await db.orders.put(plain(local))
    put(local)
    return local
  }

  /**
   * Save the whole order: IndexedDB first, then the server. Changes that need a
   * manager (approval) are never stored with the PIN: they go online only.
   */
  async function save(input: SaveOrderInput & { approval?: Approval | null }): Promise<SaveOutcome> {
    const sync = useSync()
    const { approval, ...rest } = input
    if (approval) return sendWithApproval('order.save', rest.id, { ...rest, approval })

    const previous = byId.value.get(rest.id)
    const pending = await sync.outbox.hasPending(rest.id)
    const data: SaveOrderInput = { ...rest, version: !pending && previous?.server ? previous.server.version : null }
    const local = await storeDraft(data)
    const v = view(local)
    const { seq, result } = await sync.submit({
      op: 'order.save',
      order_id: rest.id,
      data: data as unknown as Record<string, unknown>,
      label: { display_number: v.displayNumber, total_usd_cents: v.totalCents },
    })
    if (result && result.status >= 200 && result.status < 300) {
      return { order: get(rest.id)!, confirmed: true, error: null }
    }
    if (result) {
      // Refused while staff are at the cart: they fix it and save again, so the
      // refused copy must not stay queued (it would hold the next save back).
      await sync.outbox.discard(seq)
      await sync.refreshCounts()
      if (previous?.server) await applyServer(previous.server)
    }
    return { order: get(rest.id)!, confirmed: false, error: result ? toApiError(result) : null }
  }

  /** Online-only change carrying a manager PIN (void, refund, big discount, price override). */
  async function sendWithApproval(op: 'order.save' | 'order.void' | 'refund.create', orderId: string, data: Record<string, unknown>): Promise<SaveOutcome> {
    const sync = useSync()
    await sync.flush(true)
    if (await sync.outbox.hasPending(orderId)) throw new ApprovalNeedsOnline()
    let results: SyncResult[]
    try {
      results = await api.sync([{ op, order_id: orderId, data }])
      sync.markOnline()
    } catch (e) {
      if (e instanceof ApiError && e.isNetwork) {
        sync.markOffline()
        throw new ApprovalNeedsOnline()
      }
      throw e
    }
    const r = results[0]!
    if (r.status >= 200 && r.status < 300) {
      if (op === 'refund.create') await fetch(orderId).catch(() => null)
      else await applyServer(r.data as Order)
      return { order: get(orderId)!, confirmed: true, error: null }
    }
    throw toApiError(r)
  }

  /** Cash / other payment through the outbox (works offline). */
  async function pay(orderId: string, input: PaymentInput, local: Omit<LocalPayment, 'id' | 'created_at' | 'method'>): Promise<{ confirmed: boolean; error: ApiError | null }> {
    const sync = useSync()
    const existing = byId.value.get(orderId)
    if (existing) {
      const record: LocalPayment = { id: input.id, method: input.method as LocalPayment['method'], created_at: new Date().toISOString(), ...local }
      const updated: LocalOrder = {
        ...existing,
        local_payments: [...(existing.local_payments ?? []).filter((p) => p.id !== input.id), record],
        updated_at: new Date().toISOString(),
      }
      await db.orders.put(plain(updated))
      put(updated)
    }
    const v = get(orderId)
    const { result } = await sync.submit({
      op: 'payment.create',
      order_id: orderId,
      data: input as unknown as Record<string, unknown>,
      label: { display_number: v?.displayNumber, total_usd_cents: local.applied_usd_cents, method: input.method },
    })
    if (result && result.status >= 200 && result.status < 300) {
      // The payment is done; a failed refresh only means the screen updates later.
      await fetch(orderId).catch(() => null)
      return { confirmed: true, error: null }
    }
    if (result) {
      // Refused: the payment did not happen. Take it off the order.
      const again = byId.value.get(orderId)
      if (again) {
        const updated = { ...again, local_payments: (again.local_payments ?? []).filter((p) => p.id !== input.id) }
        await db.orders.put(plain(updated))
        put(updated)
      }
      return { confirmed: false, error: toApiError(result) }
    }
    return { confirmed: false, error: null }
  }

  /** The whole order as a save request (server lines kept as they are). */
  function inputFrom(order: OrderView, extra: Partial<SaveOrderInput> = {}): SaveOrderInput {
    const d = order.server?.discount ?? null
    return {
      id: order.id,
      type: order.type,
      table_id: order.tableId,
      notes: order.notes,
      opened_at: order.openedAt,
      discount: d ? { type: d.type, value: d.value, reason: d.reason ?? null } : null,
      items: order.lines
        .filter((l) => l.productId !== null && l.kitchenStatus !== 'cancelled')
        .map((l) => ({ id: l.id, product_id: l.productId!, variant_id: l.variantId, qty: l.qty, modifier_ids: l.modifierIds, notes: l.notes })),
      ...extra,
    }
  }

  /** Accept a QR / waiter order as it is and send it to the kitchen. */
  async function sendToKitchen(orderId: string): Promise<SaveOutcome> {
    const order = get(orderId)
    if (!order) throw new ApiError('Order not found', 'ORDER_NOT_FOUND', 404)
    return save(inputFrom(order, { send_to_kitchen: true }))
  }

  /**
   * Merge tables / split a bill by item (online only): whole lines move to
   * `target_order_id` or a new order. Both orders come back from the server.
   */
  async function moveItems(sourceId: string, body: Omit<MoveItemsInput, 'version'>): Promise<{ source: OrderView; target: OrderView }> {
    const sync = useSync()
    await sync.flush(true)
    const pending = await Promise.all([sourceId, body.target_order_id].filter((x): x is string => !!x).map((id) => sync.outbox.hasPending(id)))
    if (pending.some(Boolean)) throw new ApprovalNeedsOnline()
    let result: { data: Order; target: Order }
    try {
      result = await api.moveItems(sourceId, { ...body, version: get(sourceId)?.version ?? null })
      sync.markOnline()
    } catch (e) {
      if (e instanceof ApiError && e.isNetwork) {
        sync.markOffline()
        throw new ApprovalNeedsOnline()
      }
      throw e
    }
    await applyServer(result.data)
    await applyServer(result.target)
    return { source: get(result.data.id)!, target: get(result.target.id)! }
  }

  function voidOrder(orderId: string, reason: string, approval: Approval | null) {
    return sendWithApproval('order.void', orderId, { reason, ...(approval ? { approval } : {}) })
  }

  function refund(orderId: string, input: RefundInput) {
    return sendWithApproval('refund.create', orderId, input as unknown as Record<string, unknown>)
  }

  /** Something changed on another device (realtime): refresh it if we hold it or care. */
  async function onRemoteChange(id: string, version: number | null): Promise<void> {
    const local = byId.value.get(id)
    if (local?.server && version !== null && local.server.version >= version && local.server.status !== 'open') return
    await fetch(id)
  }

  return {
    byId,
    views,
    loading,
    loadError,
    load,
    refresh,
    fetch,
    get,
    view,
    applyServer,
    storeDraft,
    save,
    inputFrom,
    sendToKitchen,
    pay,
    voidOrder,
    moveItems,
    refund,
    onRemoteChange,
  }
})
