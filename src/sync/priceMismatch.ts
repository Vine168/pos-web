import type { OutboxEntry } from '@/db'

const FIELD = /^items\.(\d+)\.unit_price_usd_cents$/

/**
 * A sale refused with PRICE_MISMATCH (the menu price changed while it waited
 * offline): the same save without the tablet's price on the refused lines, so
 * the server charges the current menu price. Other lines are left as they were.
 * When the server named no line, every line that isn't a manager override is reset.
 */
export function newPriceData(entry: Pick<OutboxEntry, 'data' | 'error'>): Record<string, unknown> {
  const refused = new Set(
    Object.keys(entry.error?.errors ?? {})
      .map((k) => FIELD.exec(k)?.[1])
      .filter((i): i is string => i !== undefined)
      .map(Number),
  )
  const items = Array.isArray(entry.data.items) ? (entry.data.items as Record<string, unknown>[]) : []
  return {
    ...entry.data,
    items: items.map((item, i) => {
      const reset = refused.size > 0 ? refused.has(i) : item.price_override !== true
      return reset ? { ...item, unit_price_usd_cents: null, price_override: false } : item
    }),
  }
}
