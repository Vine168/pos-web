import type { KitchenStatus } from '@/api/types'

/** POS-Tables states, in the order the legend shows them. */
export const TABLE_STATES = ['free', 'seated', 'kitchen', 'served', 'bill'] as const
export type TableState = (typeof TABLE_STATES)[number]

interface TableOrder {
  id: string
  lines: { kitchenStatus: KitchenStatus }[]
}

/**
 * One table's state from its open orders:
 * free (no order) · seated (nothing sent yet) · kitchen (something being made)
 * · served (everything sent is ready or served) · bill (a bill was printed).
 */
export function tableState(orders: TableOrder[], billPrinted: (orderId: string) => boolean = () => false): TableState {
  if (orders.length === 0) return 'free'
  if (orders.some((o) => billPrinted(o.id))) return 'bill'
  const lines = orders.flatMap((o) => o.lines).filter((l) => l.kitchenStatus !== 'cancelled')
  if (lines.some((l) => l.kitchenStatus === 'sent' || l.kitchenStatus === 'preparing')) return 'kitchen'
  if (lines.some((l) => l.kitchenStatus === 'ready' || l.kitchenStatus === 'served')) return 'served'
  return 'seated'
}

/**
 * Splits `totalCents` into `parts` shares that add up exactly; the first
 * shares take the leftover cents (e.g. $10.00 / 3 → $3.34, $3.33, $3.33).
 */
export function equalShares(totalCents: number, parts: number): number[] {
  const n = Math.max(1, Math.floor(parts))
  const base = Math.floor(totalCents / n)
  const extra = totalCents - base * n
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0))
}
