import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Approval, OrderType, Product, SaveOrderInput } from '@/api/types'
import type { OrderDiscount } from '@/core/pricing'
import { kvGet, kvSet } from '@/db'
import { uuid } from '@/core/uuid'
import { useOrders, type OrderView } from './orders'

export interface CartLine {
  id: string
  productId: number
  variantId: number | null
  qty: number
  modifierIds: number[]
  notes: string | null
  /** Already sent to the kitchen: can only be reduced (with a manager). */
  sent: boolean
}

export interface CartState {
  id: string
  type: OrderType
  tableId: number | null
  notes: string | null
  discount: OrderDiscount | null
  lines: CartLine[]
  openedAt: string
  /** The order exists on the server (or the outbox): saving updates it. */
  existing: boolean
}

const KEY = 'cart'

function fresh(type: OrderType = 'takeaway'): CartState {
  return { id: uuid(), type, tableId: null, notes: null, discount: null, lines: [], openedAt: new Date().toISOString(), existing: false }
}

function sameChoice(a: CartLine, b: Omit<CartLine, 'id' | 'qty' | 'sent'>): boolean {
  return (
    a.productId === b.productId &&
    a.variantId === b.variantId &&
    (a.notes ?? '') === (b.notes ?? '') &&
    a.modifierIds.length === b.modifierIds.length &&
    [...a.modifierIds].sort().every((id, i) => id === [...b.modifierIds].sort()[i])
  )
}

/** The order being built on the Sell screen. Saved to IndexedDB on every change. */
export const useCart = defineStore('cart', () => {
  const state = ref<CartState>(fresh())
  const restored = ref(false)

  async function restore(): Promise<void> {
    const saved = await kvGet<CartState>(KEY)
    if (saved?.id) state.value = saved
    restored.value = true
  }

  watch(state, (s) => void kvSet(KEY, s), { deep: true })

  function toInput(extra: Partial<SaveOrderInput> = {}): SaveOrderInput {
    const s = state.value
    return {
      id: s.id,
      type: s.type,
      table_id: s.tableId,
      notes: s.notes,
      opened_at: s.openedAt,
      discount: s.discount ? { type: s.discount.type, value: s.discount.value, reason: s.discount.reason ?? null } : null,
      items: s.lines.map((l) => ({
        id: l.id,
        product_id: l.productId,
        variant_id: l.variantId,
        qty: l.qty,
        modifier_ids: l.modifierIds,
        notes: l.notes,
      })),
      ...extra,
    }
  }

  /** The cart priced like the server will, optionally with other input (e.g. a discount being chosen). */
  function previewWith(extra: Partial<SaveOrderInput> = {}): OrderView {
    const orders = useOrders()
    const server = orders.byId.get(state.value.id)?.server ?? null
    return orders.view({
      id: state.value.id,
      server,
      draft: toInput(extra),
      created_at: state.value.openedAt,
      updated_at: state.value.openedAt,
      business_date: null,
      local_payments: [],
    })
  }

  /** Live totals: same maths as the server, from the cached catalog. */
  const preview = computed<OrderView>(() => previewWith())

  const itemCount = computed(() => state.value.lines.reduce((a, l) => a + l.qty, 0))
  const unsentCount = computed(() => state.value.lines.filter((l) => !l.sent).reduce((a, l) => a + l.qty, 0))
  const isEmpty = computed(() => state.value.lines.length === 0)
  const qtyByProduct = computed(() => {
    const m = new Map<number, number>()
    for (const l of state.value.lines) m.set(l.productId, (m.get(l.productId) ?? 0) + l.qty)
    return m
  })

  function add(product: Product, choice: { variantId?: number | null; modifierIds?: number[]; notes?: string | null; qty?: number } = {}): void {
    const line = {
      productId: product.id,
      variantId: choice.variantId ?? null,
      modifierIds: choice.modifierIds ?? [],
      notes: choice.notes?.trim() || null,
    }
    const qty = choice.qty ?? 1
    const same = state.value.lines.find((l) => !l.sent && sameChoice(l, line))
    if (same) same.qty = Math.min(999, same.qty + qty)
    else state.value.lines.push({ id: uuid(), qty, sent: false, ...line })
  }

  function replaceLine(id: string, choice: { variantId: number | null; modifierIds: number[]; notes: string | null; qty: number }): void {
    const line = state.value.lines.find((l) => l.id === id)
    if (!line || line.sent) return
    Object.assign(line, { ...choice, notes: choice.notes?.trim() || null })
  }

  function setQty(id: string, qty: number): void {
    const line = state.value.lines.find((l) => l.id === id)
    if (!line) return
    if (qty <= 0) remove(id)
    else line.qty = Math.min(999, qty)
  }

  /** Remove a line; returns an undo function. */
  function remove(id: string): () => void {
    const index = state.value.lines.findIndex((l) => l.id === id)
    if (index < 0) return () => {}
    const [line] = state.value.lines.splice(index, 1)
    return () => {
      if (line && !state.value.lines.some((l) => l.id === line.id)) state.value.lines.splice(Math.min(index, state.value.lines.length), 0, line)
    }
  }

  function setType(type: OrderType): void {
    state.value.type = type
    if (type !== 'dine_in') state.value.tableId = null
  }

  function setTable(tableId: number | null): void {
    state.value.tableId = tableId
    if (tableId) state.value.type = 'dine_in'
  }

  function setNote(notes: string | null): void {
    state.value.notes = notes?.trim() || null
  }

  function setDiscount(discount: OrderDiscount | null): void {
    state.value.discount = discount
  }

  function newOrder(type?: OrderType): void {
    state.value = fresh(type ?? (state.value.type === 'dine_in' ? 'takeaway' : state.value.type))
  }

  /** Open an existing order (table ticket, held order, QR order) for editing. */
  function loadOrder(order: OrderView): void {
    const d = order.server?.discount ?? null
    state.value = {
      id: order.id,
      type: order.type,
      tableId: order.tableId,
      notes: order.notes,
      discount: d ? { type: d.type, value: d.value, reason: d.reason ?? null } : null,
      openedAt: order.openedAt,
      existing: true,
      lines: order.lines
        .filter((l) => l.productId !== null && l.kitchenStatus !== 'cancelled')
        .map((l) => ({
          id: l.id,
          productId: l.productId!,
          variantId: l.variantId,
          qty: l.qty,
          modifierIds: l.modifierIds,
          notes: l.notes,
          sent: l.kitchenStatus !== 'pending',
        })),
    }
  }

  /** Save to the device + server. Returns the order as it now stands. */
  async function save(opts: { sendToKitchen?: boolean; approval?: Approval | null } = {}) {
    const orders = useOrders()
    const outcome = await orders.save({ ...toInput(opts.sendToKitchen ? { send_to_kitchen: true } : {}), approval: opts.approval ?? null })
    if (!outcome.error) {
      state.value.existing = true
      if (opts.sendToKitchen) state.value.lines.forEach((l) => (l.sent = true))
    }
    return outcome
  }

  return {
    state,
    restored,
    preview,
    previewWith,
    itemCount,
    unsentCount,
    isEmpty,
    qtyByProduct,
    restore,
    toInput,
    add,
    replaceLine,
    setQty,
    remove,
    setType,
    setTable,
    setNote,
    setDiscount,
    newOrder,
    loadOrder,
    save,
  }
})
