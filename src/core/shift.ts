/** Drawer counting and the close-shift variance rule (pos-backend CloseShift). */
import { khrToUsdCents } from './money'

/** Notes counted at close (POS-Shift board). USD in dollars, KHR in riel. */
export const USD_NOTES = [100, 50, 20, 10, 5, 1] as const
export const KHR_NOTES = [50_000, 20_000, 10_000, 5_000, 2_000, 1_000, 500, 100] as const

/** A variance above this needs a note (backend pos.variance_note_threshold_usd_cents). */
export const VARIANCE_NOTE_THRESHOLD_USD_CENTS = 100

export type NoteCounts = Record<number, number>

export function countUsdCents(counts: NoteCounts): number {
  return USD_NOTES.reduce((sum, note) => sum + (counts[note] ?? 0) * note * 100, 0)
}

export function countKhr(counts: NoteCounts): number {
  return KHR_NOTES.reduce((sum, note) => sum + (counts[note] ?? 0) * note, 0)
}

export interface Variance {
  usdCents: number
  khr: number
  /** Both currencies at the shift's rate, in USD cents. */
  totalUsdCents: number
  needsNote: boolean
}

export function variance(
  expectedUsdCents: number,
  expectedKhr: number,
  countedUsdCents: number,
  countedKhr: number,
  rate: number,
  thresholdCents = VARIANCE_NOTE_THRESHOLD_USD_CENTS,
): Variance {
  const usdCents = countedUsdCents - expectedUsdCents
  const khr = countedKhr - expectedKhr
  const totalUsdCents = usdCents + khrToUsdCents(khr, rate)
  return { usdCents, khr, totalUsdCents, needsNote: Math.abs(totalUsdCents) > thresholdCents }
}
