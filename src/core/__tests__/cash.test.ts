import { describe, expect, it } from 'vitest'
import { mixedChange, quickAmounts, settleCash } from '../cash'
import { DEFAULT_ROUNDING } from '../money'

const rate = 4000

describe('change calculation', () => {
  it('gives riel change for a $10 note on $8.25 (POS-Cash board)', () => {
    const s = settleCash(825, 1000, 0, rate, DEFAULT_ROUNDING)
    expect(s.settlesInFull).toBe(true)
    expect(s.changeKhr).toBe(7000)
    expect(s.changeUsdCents).toBe(0)
  })

  it('offers $1 + ៛3,000 instead of ៛7,000', () => {
    expect(mixedChange(7000, rate, DEFAULT_ROUNDING)).toEqual({ usdCents: 100, khr: 3000 })
    expect(mixedChange(3000, rate, DEFAULT_ROUNDING)).toBeNull()
    expect(mixedChange(8000, rate, DEFAULT_ROUNDING)).toBeNull()
  })

  it('takes riel against the rounded riel price', () => {
    const s = settleCash(825, 0, 35000, rate, DEFAULT_ROUNDING)
    expect(s.settlesInFull).toBe(true)
    expect(s.changeKhr).toBe(2000)
  })

  it('mixes dollars and riel', () => {
    // $5 + ៛15,000 on $8.25: ៛13,000 still due, ៛2,000 back
    const s = settleCash(825, 500, 15000, rate, DEFAULT_ROUNDING)
    expect(s.settlesInFull).toBe(true)
    expect(s.changeKhr).toBe(2000)
  })

  it('reports what is still owed when short', () => {
    const s = settleCash(825, 500, 0, rate, DEFAULT_ROUNDING)
    expect(s.settlesInFull).toBe(false)
    expect(s.shortKhr).toBe(13000)
    expect(s.shortUsdCents).toBe(325)
  })

  it('rounds odd riel change to the shop unit', () => {
    // $1.01 due, $2 paid: 99c = ៛3,960 → ៛4,000
    const s = settleCash(101, 200, 0, rate, DEFAULT_ROUNDING)
    expect(s.changeKhr).toBe(4000)
    expect(s.roundingKhr).toBe(-40)
  })

  it('gives part of the change in dollars when asked', () => {
    const s = settleCash(825, 2000, 0, rate, DEFAULT_ROUNDING, 1000)
    expect(s.changeUsdCents).toBe(1000)
    expect(s.changeKhr).toBe(7000)
  })

  it('refuses USD change above the change due', () => {
    expect(() => settleCash(825, 1000, 0, rate, DEFAULT_ROUNDING, 200)).toThrow(RangeError)
  })
})

describe('quick amounts', () => {
  it('matches the board for $8.25 · ៛33,000', () => {
    expect(quickAmounts(825, 33000)).toEqual({
      usdCents: [1000, 2000, 5000, 10000],
      khr: [35000, 40000, 50000, 100000],
    })
  })

  it('skips amounts equal to the total (that is the Exact key)', () => {
    expect(quickAmounts(1000, 40000)).toEqual({ usdCents: [2000, 5000, 10000], khr: [50000, 100000] })
  })
})
