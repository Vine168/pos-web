import { describe, expect, it } from 'vitest'
import type { KitchenStatus } from '@/api/types'
import { equalShares, tableState } from '../tables'

const order = (id: string, ...statuses: KitchenStatus[]) => ({ id, lines: statuses.map((kitchenStatus) => ({ kitchenStatus })) })

describe('tableState', () => {
  it('is free without orders and seated before anything is sent', () => {
    expect(tableState([])).toBe('free')
    expect(tableState([order('a')])).toBe('seated')
    expect(tableState([order('a', 'pending', 'cancelled')])).toBe('seated')
  })

  it('is in the kitchen while anything is being made', () => {
    expect(tableState([order('a', 'served', 'preparing')])).toBe('kitchen')
    expect(tableState([order('a', 'served'), order('b', 'sent')])).toBe('kitchen')
  })

  it('is served when what was sent is ready or served', () => {
    expect(tableState([order('a', 'ready', 'served', 'pending')])).toBe('served')
  })

  it('shows a printed bill first', () => {
    expect(tableState([order('a', 'sent')], (id) => id === 'a')).toBe('bill')
  })
})

describe('equalShares', () => {
  it('adds up exactly, leftover cents go first', () => {
    expect(equalShares(1000, 3)).toEqual([334, 333, 333])
    expect(equalShares(2310, 4)).toEqual([578, 578, 577, 577])
    expect(equalShares(500, 1)).toEqual([500])
    expect(equalShares(2, 4)).toEqual([1, 1, 0, 0])
  })

  it('never splits into fewer than one share', () => {
    expect(equalShares(700, 0)).toEqual([700])
  })

  it('sums to the total for many splits', () => {
    for (let total = 0; total < 3000; total += 37) {
      for (let n = 1; n <= 8; n++) expect(equalShares(total, n).reduce((a, b) => a + b, 0)).toBe(total)
    }
  })
})
