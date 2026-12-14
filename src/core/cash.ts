/**
 * Cash tender and change. Port of pos-backend app/Services/Money/CashTender so
 * the change shown on screen is the change the server records.
 */
import { applyRounding, khrToUsdCents, usdCentsToKhr, type KhrRounding } from './money'

export interface CashSettlement {
  settlesInFull: boolean
  appliedUsdCents: number
  changeUsdCents: number
  changeKhr: number
  roundingKhr: number
  shortUsdCents: number
  shortKhr: number
}

export function settleCash(
  dueUsdCents: number,
  tenderedUsdCents: number,
  tenderedKhr: number,
  rate: number,
  rounding: KhrRounding,
  changeInUsdCents = 0,
): CashSettlement {
  if (dueUsdCents < 0 || tenderedUsdCents < 0 || tenderedKhr < 0 || changeInUsdCents < 0) {
    throw new RangeError('Amounts cannot be negative.')
  }
  if (changeInUsdCents % 100 !== 0) throw new RangeError('USD change must be whole dollars.')

  if (tenderedUsdCents >= dueUsdCents) {
    const changeValue = tenderedUsdCents - dueUsdCents
    return withChange(
      dueUsdCents,
      tenderedUsdCents,
      tenderedKhr,
      applyRounding(usdCentsToKhr(changeValue, rate), rounding) + tenderedKhr,
      usdCentsToKhr(changeValue, rate) + tenderedKhr,
      changeInUsdCents,
      rate,
      rounding,
    )
  }

  const remaining = dueUsdCents - tenderedUsdCents
  const exactKhr = usdCentsToKhr(remaining, rate)
  const dueKhr = applyRounding(exactKhr, rounding)

  if (tenderedKhr < dueKhr) {
    const credited = Math.min(tenderedUsdCents + khrToUsdCents(tenderedKhr, rate), dueUsdCents - 1)
    return {
      settlesInFull: false,
      appliedUsdCents: credited,
      changeUsdCents: 0,
      changeKhr: 0,
      roundingKhr: 0,
      shortUsdCents: dueUsdCents - credited,
      shortKhr: dueKhr - tenderedKhr,
    }
  }

  return withChange(
    dueUsdCents,
    tenderedUsdCents,
    tenderedKhr,
    applyRounding(tenderedKhr - dueKhr, rounding),
    tenderedKhr - exactKhr,
    changeInUsdCents,
    rate,
    rounding,
  )
}

function withChange(
  applied: number,
  tenderedUsd: number,
  tenderedKhr: number,
  changeKhrBeforeSplit: number,
  exactChangeKhr: number,
  changeInUsdCents: number,
  rate: number,
  rounding: KhrRounding,
): CashSettlement {
  const usdChangeAsKhr = (changeInUsdCents / 100) * rate
  if (usdChangeAsKhr > changeKhrBeforeSplit || changeInUsdCents > tenderedUsd + khrToUsdCents(tenderedKhr, rate)) {
    throw new RangeError('USD change is more than the change due.')
  }
  const changeKhr = applyRounding(changeKhrBeforeSplit - usdChangeAsKhr, rounding)
  return {
    settlesInFull: true,
    appliedUsdCents: applied,
    changeUsdCents: changeInUsdCents,
    changeKhr,
    roundingKhr: exactChangeKhr - (changeKhr + usdChangeAsKhr),
    shortUsdCents: 0,
    shortKhr: 0,
  }
}

/** Riel change as whole dollars + riel (`$1 + ៛3,000`), when that uses fewer notes. */
export function mixedChange(changeKhr: number, rate: number, rounding: KhrRounding): { usdCents: number; khr: number } | null {
  const dollars = Math.floor(changeKhr / rate)
  if (dollars < 1) return null
  const khr = applyRounding(changeKhr - dollars * rate, rounding)
  if (khr <= 0) return null
  return { usdCents: dollars * 100, khr }
}

const USD_NOTES = [5, 10, 20]
const KHR_NOTES = [5_000, 10_000, 50_000]

function ceilTo(value: number, step: number): number {
  return Math.ceil(value / step) * step
}

/**
 * Quick amounts generated from the total (DS-Components): the next round
 * USD notes and riel notes at or above the amount due. 4 of each.
 */
export function quickAmounts(dueUsdCents: number, dueKhr: number): { usdCents: number[]; khr: number[] } {
  const dueDollars = dueUsdCents / 100
  const usd = new Set<number>()
  for (const step of USD_NOTES) usd.add(ceilTo(dueDollars, step))
  usd.add(50)
  usd.add(100)
  const khr = new Set<number>()
  for (const step of KHR_NOTES) khr.add(ceilTo(dueKhr, step))
  khr.add(100_000)
  return {
    usdCents: [...usd].filter((d) => d * 100 > dueUsdCents).sort((a, b) => a - b).slice(0, 4).map((d) => d * 100),
    khr: [...khr].filter((r) => r > dueKhr).sort((a, b) => a - b).slice(0, 4),
  }
}
