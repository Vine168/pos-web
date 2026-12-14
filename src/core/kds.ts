/** Kitchen display timing (spec: NEW under 2 min, LATE from 10, OVERDUE from 15). */
export const KDS_NEW_MIN = 2
export const KDS_LATE_MIN = 10
export const KDS_OVERDUE_MIN = 15
/** A bumped ticket can be recalled for 5 minutes. */
export const KDS_RECALL_MS = 5 * 60_000

export type TicketAge = 'new' | 'normal' | 'late' | 'overdue'

export function ticketAge(sentAt: string | null, now: number): TicketAge {
  if (!sentAt) return 'normal'
  const min = (now - new Date(sentAt).getTime()) / 60_000
  if (min >= KDS_OVERDUE_MIN) return 'overdue'
  if (min >= KDS_LATE_MIN) return 'late'
  if (min < KDS_NEW_MIN) return 'new'
  return 'normal'
}

interface Ticket {
  order_id: string
  items: { id: string; kitchen_status: string }[]
}

/**
 * Tickets the kitchen still works on. A ticket leaves the screen when it was
 * bumped here and everything on it is ready; new items sent later bring it back.
 */
export function activeTickets<T extends Ticket>(tickets: T[], bumped: ReadonlySet<string>): T[] {
  return tickets.filter((tk) => !(bumped.has(tk.order_id) && tk.items.every((i) => i.kitchen_status === 'ready')))
}

/** "6 open · avg 9 min": average age in whole minutes of the given send times. */
export function averageMinutes(sentAt: (string | null)[], now: number): number {
  const ages = sentAt.filter((s): s is string => !!s).map((s) => (now - new Date(s).getTime()) / 60_000)
  return ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : 0
}
