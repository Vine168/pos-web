import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { tableState, type TableState } from '@/core/tables'
import { useDevice } from './device'
import { useOrders, type OrderView } from './orders'

const BILL_KEY = 'pos.billPrinted'

function readBills(): Record<string, number | null> {
  try {
    return JSON.parse(localStorage.getItem(BILL_KEY) ?? '{}') as Record<string, number | null>
  } catch {
    return {}
  }
}

/**
 * Floor view: each table's open orders (from the orders on this device, so it
 * works offline) and its state. "Bill printed" is remembered on this device for
 * the order version it was printed for; adding items clears it.
 */
export const useTables = defineStore('tables', () => {
  const orders = useOrders()
  const device = useDevice()
  const bills = ref<Record<string, number | null>>(readBills())
  watch(bills, (b) => localStorage.setItem(BILL_KEY, JSON.stringify(b)), { deep: true })

  const openByTable = computed(() => {
    const map = new Map<number, OrderView[]>()
    for (const o of orders.views) {
      if (!o.tableId || (o.status !== 'open' && o.status !== 'sent')) continue
      map.set(o.tableId, [...(map.get(o.tableId) ?? []), o])
    }
    for (const list of map.values()) list.sort((a, b) => a.openedAt.localeCompare(b.openedAt))
    return map
  })

  const floors = computed(() => {
    const names = new Map<string, { name: string | null; all: number; busy: number }>()
    for (const t of device.tables) {
      const key = t.floor ?? ''
      const f = names.get(key) ?? { name: t.floor, all: 0, busy: 0 }
      f.all++
      if (openByTable.value.has(t.id)) f.busy++
      names.set(key, f)
    }
    return [...names.values()]
  })

  function ordersOf(tableId: number): OrderView[] {
    return openByTable.value.get(tableId) ?? []
  }

  function billPrinted(order: OrderView): boolean {
    return order.id in bills.value && bills.value[order.id] === order.version
  }

  function state(tableId: number): TableState {
    const list = ordersOf(tableId)
    return tableState(list, (id) => {
      const o = list.find((x) => x.id === id)
      return !!o && billPrinted(o)
    })
  }

  function markBill(order: OrderView): void {
    const open = new Set(orders.views.filter((o) => o.status === 'open' || o.status === 'sent').map((o) => o.id))
    const next: Record<string, number | null> = {}
    for (const [id, v] of Object.entries(bills.value)) if (open.has(id)) next[id] = v
    next[order.id] = order.version
    bills.value = next
  }

  return { floors, ordersOf, state, billPrinted, markBill }
})
