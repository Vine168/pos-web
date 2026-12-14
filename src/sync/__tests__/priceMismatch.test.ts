import { describe, expect, it } from 'vitest'
import { newPriceData } from '../priceMismatch'

const items = [
  { id: 'a', product_id: 1, qty: 1, unit_price_usd_cents: 250 },
  { id: 'b', product_id: 2, qty: 2, unit_price_usd_cents: 300 },
  { id: 'c', product_id: 3, qty: 1, unit_price_usd_cents: 100, price_override: true },
]

describe('newPriceData', () => {
  it('drops the price only on the lines the server refused', () => {
    const out = newPriceData({
      data: { id: 'o1', items },
      error: { status: 422, code: 'PRICE_MISMATCH', message: 'x', errors: { 'items.1.unit_price_usd_cents': ['changed'] } },
    })
    const next = out.items as Record<string, unknown>[]
    expect(next[0]).toEqual(items[0])
    expect(next[1]).toMatchObject({ id: 'b', unit_price_usd_cents: null, price_override: false })
    expect(next[2]).toEqual(items[2])
    expect(out.id).toBe('o1')
  })

  it('resets every non-override line when no line is named', () => {
    const out = newPriceData({ data: { id: 'o1', items }, error: { status: 422, code: 'PRICE_MISMATCH', message: 'x' } })
    const next = out.items as Record<string, unknown>[]
    expect(next[0]!.unit_price_usd_cents).toBeNull()
    expect(next[1]!.unit_price_usd_cents).toBeNull()
    expect(next[2]).toEqual(items[2])
  })

  it('does not change the queued entry', () => {
    const data = { id: 'o1', items: [{ ...items[0]! }] }
    newPriceData({ data, error: null })
    expect(data.items[0]!.unit_price_usd_cents).toBe(250)
  })
})
