import { describe, expect, it } from 'vitest'
import { activeTickets, averageMinutes, ticketAge } from '../kds'

const now = Date.parse('2026-12-14T10:00:00Z')
const ago = (min: number) => new Date(now - min * 60_000).toISOString()

describe('ticketAge', () => {
  it('follows the spec thresholds', () => {
    expect(ticketAge(ago(1), now)).toBe('new')
    expect(ticketAge(ago(2), now)).toBe('normal')
    expect(ticketAge(ago(9.9), now)).toBe('normal')
    expect(ticketAge(ago(10), now)).toBe('late')
    expect(ticketAge(ago(15), now)).toBe('overdue')
    expect(ticketAge(null, now)).toBe('normal')
  })
})

describe('activeTickets', () => {
  const t = (id: string, ...s: string[]) => ({ order_id: id, items: s.map((kitchen_status, i) => ({ id: `${id}${i}`, kitchen_status })) })

  it('hides a bumped ticket only while everything on it is ready', () => {
    const list = [t('a', 'ready', 'ready'), t('b', 'ready', 'sent'), t('c', 'ready')]
    expect(activeTickets(list, new Set(['a', 'b'])).map((x) => x.order_id)).toEqual(['b', 'c'])
  })
})

describe('averageMinutes', () => {
  it('rounds the mean age', () => {
    expect(averageMinutes([ago(4), ago(10), null], now)).toBe(7)
    expect(averageMinutes([], now)).toBe(0)
  })
})
