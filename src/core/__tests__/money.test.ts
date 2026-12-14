import { describe, expect, it } from 'vitest'
import {
  allocate,
  divide,
  formatKhr,
  formatMoney,
  formatUsd,
  parseKhrInput,
  parseUsdInput,
  toRiel,
  usdCentsToKhr,
} from '../money'

describe('formatting', () => {
  it('formats USD with cents and a real minus sign', () => {
    expect(formatUsd(350)).toBe('$3.50')
    expect(formatUsd(0)).toBe('$0.00')
    expect(formatUsd(123456)).toBe('$1,234.56')
    expect(formatUsd(-100)).toBe('−$1.00')
    expect(formatUsd(1000, { whole: true })).toBe('$10')
    expect(formatUsd(1050, { whole: true })).toBe('$10.50')
  })

  it('formats riel with groups and no decimals', () => {
    expect(formatKhr(14000)).toBe('៛14,000')
    expect(formatKhr(-8000)).toBe('−៛8,000')
    expect(formatKhr(0)).toBe('៛0')
  })

  it('shows USD first and riel rounded to the shop unit', () => {
    expect(formatMoney(350, 4000)).toBe('$3.50 · ៛14,000')
    expect(formatMoney(825, 4000)).toBe('$8.25 · ៛33,000')
    // 1.23 × 4,100 = 5,043 → ៛5,000 at the default ៛100
    expect(formatMoney(123, 4100)).toBe('$1.23 · ៛5,000')
    expect(formatMoney(123, 4100, { unit: 500, mode: 'half_up' })).toBe('$1.23 · ៛5,000')
    expect(formatMoney(123, 4100, { unit: 1000, mode: 'up' })).toBe('$1.23 · ៛6,000')
  })

  it('rejects floats so money never becomes one', () => {
    expect(() => formatUsd(3.5)).toThrow(RangeError)
  })
})

describe('rounding', () => {
  it('matches the backend half-up / up / down rules, sign aware', () => {
    expect(divide(5, 2)).toBe(3)
    expect(divide(-5, 2)).toBe(-3)
    expect(divide(5, 2, 'down')).toBe(2)
    expect(divide(4, 3, 'up')).toBe(2)
    expect(divide(4, -2)).toBe(-2)
  })

  it('rounds riel to the nearest unit', () => {
    expect(toRiel(825, 4000)).toBe(33000)
    expect(toRiel(101, 4050)).toBe(4100) // 4,090.5 → 4,100
    expect(toRiel(149, 4000, { unit: 500, mode: 'half_up' })).toBe(6000) // 5,960
    expect(toRiel(149, 4000, { unit: 500, mode: 'down' })).toBe(5500)
    expect(usdCentsToKhr(101, 4050)).toBe(4091)
  })

  it('allocates without losing a cent', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33])
    expect(allocate(-100, [1, 1, 1])).toEqual([-34, -33, -33])
    expect(allocate(83, [400, 250, 175]).reduce((a, b) => a + b)).toBe(83)
  })
})

describe('keypad input', () => {
  it('parses USD and riel', () => {
    expect(parseUsdInput('8.25')).toBe(825)
    expect(parseUsdInput('10')).toBe(1000)
    expect(parseUsdInput('10.')).toBe(1000)
    expect(parseUsdInput('0.5')).toBe(50)
    expect(parseUsdInput('1.234')).toBeNull()
    expect(parseKhrInput('35,000')).toBe(35000)
    expect(parseKhrInput('12a')).toBeNull()
  })
})
