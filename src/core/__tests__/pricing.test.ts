import { describe, expect, it } from 'vitest'
import { calculateTotals, discountNeedsApproval, type PricingSettings } from '../pricing'
import { countKhr, countUsdCents, variance } from '../shift'

const settings: PricingSettings = {
  serviceChargeBp: 0,
  taxRateBp: 1000,
  taxInclusive: true,
  rate: 4000,
  rounding: { unit: 100, mode: 'half_up' },
}

const cart = [
  { unitPriceCents: 175, modifiersCents: 25, qty: 2 },
  { unitPriceCents: 225, modifiersCents: 25, qty: 1 },
  { unitPriceCents: 175, modifiersCents: 0, qty: 1 },
]

describe('order totals', () => {
  it('adds lines with modifiers (POS-Sell board: $8.25)', () => {
    const t = calculateTotals(cart, null, settings)
    expect(t.subtotalCents).toBe(825)
    expect(t.totalCents).toBe(825)
    expect(t.totalKhr).toBe(33000)
    expect(t.taxCents).toBe(75) // VAT 10% included
  })

  it('applies a 10% discount (POS-Discount board: −$0.83, $7.42, ៛29,700)', () => {
    const t = calculateTotals(cart, { type: 'percent', value: 1000 }, settings)
    expect(t.discountCents).toBe(83)
    expect(t.totalCents).toBe(742)
    expect(t.totalKhr).toBe(29700)
    expect(t.lineTotalCents.reduce((a, b) => a + b)).toBe(742)
  })

  it('adds service and exclusive tax on top', () => {
    const t = calculateTotals([{ unitPriceCents: 2200, modifiersCents: 0, qty: 1 }], null, {
      ...settings,
      serviceChargeBp: 500,
      taxRateBp: 0,
      taxInclusive: false,
    })
    expect(t.serviceCents).toBe(110)
    expect(t.totalCents).toBe(2310) // POS-Tables board: $23.10
    expect(t.totalKhr).toBe(92400)
  })

  it('caps an amount discount at the subtotal', () => {
    const t = calculateTotals([{ unitPriceCents: 100, modifiersCents: 0, qty: 1 }], { type: 'amount', value: 500 }, settings)
    expect(t.totalCents).toBe(0)
  })
})

describe('discount limit', () => {
  it('lets a cashier give up to the limit', () => {
    expect(discountNeedsApproval({ type: 'percent', value: 1000 }, 825, 1000, false)).toBe(false)
  })

  it('asks for a manager above the limit', () => {
    expect(discountNeedsApproval({ type: 'percent', value: 1500 }, 825, 1000, false)).toBe(true)
    // $1 off $8.25 = 12.12%
    expect(discountNeedsApproval({ type: 'amount', value: 100 }, 825, 1000, false)).toBe(true)
  })

  it('never asks a signed-in manager', () => {
    expect(discountNeedsApproval({ type: 'percent', value: 5000 }, 825, 1000, true)).toBe(false)
  })
})

describe('shift variance', () => {
  it('counts notes', () => {
    expect(countUsdCents({ 100: 1, 50: 1, 20: 1, 10: 1, 5: 1, 1: 1 })).toBe(18600)
    expect(countKhr({ 50000: 5, 20000: 4, 10000: 5, 5000: 4, 2000: 3, 1000: 3, 500: 2, 100: 0 })).toBe(410000)
  })

  it('allows a small short without a note (POS-Shift board: short ៛2,000 = −$0.50)', () => {
    const v = variance(18600, 412000, 18600, 410000, 4000)
    expect(v.khr).toBe(-2000)
    expect(v.totalUsdCents).toBe(-50)
    expect(v.needsNote).toBe(false)
  })

  it('needs a note over $1 either way', () => {
    expect(variance(18600, 0, 18450, 0, 4000).needsNote).toBe(true)
    expect(variance(0, 0, 0, 4400, 4000).needsNote).toBe(true)
    expect(variance(0, 0, 100, 0, 4000).needsNote).toBe(false)
  })
})
