/**
 * Money math for the POS. Mirrors pos-backend app/Services/Money exactly so the
 * totals shown offline match what the server calculates. Integers only:
 * USD in cents, KHR in whole riel. Never use floats for money.
 */

export type RoundingMode = 'half_up' | 'up' | 'down'

export interface KhrRounding {
  unit: number
  mode: RoundingMode
}

export const DEFAULT_ROUNDING: KhrRounding = { unit: 100, mode: 'half_up' }

const MINUS = '−'

function assertInt(...values: number[]): void {
  for (const v of values) {
    if (!Number.isSafeInteger(v)) throw new RangeError(`Money amounts must be safe integers, got ${v}`)
  }
}

/** Integer division with the backend's rounding rules (sign-aware). */
export function divide(numerator: number, denominator: number, mode: RoundingMode = 'half_up'): number {
  assertInt(numerator, denominator)
  if (denominator === 0) throw new RangeError('Division by zero.')
  if (denominator < 0) {
    numerator = -numerator
    denominator = -denominator
  }
  const sign = numerator < 0 ? -1 : 1
  const absolute = Math.abs(numerator)
  const quotient = Math.floor(absolute / denominator)
  const remainder = absolute % denominator
  const roundAway =
    mode === 'down' ? false : mode === 'up' ? remainder > 0 : remainder >= denominator - remainder
  return (quotient + (roundAway ? 1 : 0)) * sign
}

export function roundToUnit(amount: number, unit: number, mode: RoundingMode = 'half_up'): number {
  if (unit <= 0) throw new RangeError('Rounding unit must be positive.')
  return divide(amount, unit, mode) * unit
}

export function applyRounding(riel: number, rounding: KhrRounding = DEFAULT_ROUNDING): number {
  return roundToUnit(riel, rounding.unit, rounding.mode)
}

export function percentage(amount: number, basisPoints: number, mode: RoundingMode = 'half_up'): number {
  return divide(amount * basisPoints, 10_000, mode)
}

/** Exact conversion (no note rounding). */
export function usdCentsToKhr(usdCents: number, rate: number, mode: RoundingMode = 'half_up'): number {
  return divide(usdCents * rate, 100, mode)
}

export function khrToUsdCents(riel: number, rate: number, mode: RoundingMode = 'half_up'): number {
  return divide(riel * 100, rate, mode)
}

/** USD cents → riel rounded to the shop's rounding unit (default ៛100). */
export function toRiel(usdCents: number, rate: number, rounding: KhrRounding = DEFAULT_ROUNDING): number {
  return applyRounding(usdCentsToKhr(usdCents, rate), rounding)
}

/** Split an amount by weights; leftovers go to the largest remainders (stable). */
export function allocate(amount: number, weights: number[]): number[] {
  if (weights.length === 0) throw new RangeError('Allocation needs at least one weight.')
  const total = weights.reduce((a, b) => a + b, 0)
  if (weights.some((w) => w < 0)) throw new RangeError('Allocation weights cannot be negative.')
  if (total === 0) throw new RangeError('Allocation needs at least one positive weight.')
  const sign = amount < 0 ? -1 : 1
  const absolute = Math.abs(amount)
  const parts = weights.map((w) => Math.floor((absolute * w) / total))
  const remainders = weights.map((w) => (absolute * w) % total)
  let left = absolute - parts.reduce((a, b) => a + b, 0)
  const order = remainders.map((_, i) => i).sort((a, b) => remainders[b]! - remainders[a]! || a - b)
  for (let i = 0; left > 0; i++, left--) parts[order[i]!]! += 1
  return parts.map((p) => p * sign)
}

const groups = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** `$3.50`, `−$1.00`. */
export function formatUsd(cents: number, { whole = false }: { whole?: boolean } = {}): string {
  assertInt(cents)
  const sign = cents < 0 ? MINUS : ''
  const abs = Math.abs(cents)
  const dollars = groups.format(Math.floor(abs / 100))
  if (whole && abs % 100 === 0) return `${sign}$${dollars}`
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`
}

/** `៛14,000`, `−៛8,000`. */
export function formatKhr(riel: number): string {
  assertInt(riel)
  const sign = riel < 0 ? MINUS : ''
  return `${sign}៛${groups.format(Math.abs(riel))}`
}

/** `$3.50 · ៛14,000` — USD first, riel rounded to the shop's unit. */
export function formatMoney(usdCents: number, rate: number, rounding: KhrRounding = DEFAULT_ROUNDING): string {
  return `${formatUsd(usdCents)} · ${formatKhr(toRiel(usdCents, rate, rounding))}`
}

/** `$1 = ៛4,000` */
export function formatRate(rate: number): string {
  return `$1 = ${formatKhr(rate)}`
}

/** Parses keypad input like "8.25" or "12" into cents; null when invalid. */
export function parseUsdInput(input: string): number | null {
  const clean = input.replace(/[,$\s]/g, '').replace(MINUS, '-')
  const m = /^(-?)(\d{1,9})(?:\.(\d{0,2}))?$/.exec(clean)
  if (!m) return null
  const cents = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'))
  return m[1] === '-' ? -cents : cents
}

export function parseKhrInput(input: string): number | null {
  const clean = input.replace(/[,៛\s]/g, '')
  if (!/^\d{1,12}$/.test(clean)) return null
  return Number(clean)
}

/** "8.25" for an input field. */
export function centsToInput(cents: number): string {
  const abs = Math.abs(cents)
  return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}
