/**
 * Order totals, mirroring pos-backend OrderCalculator. Used to show totals
 * instantly (and offline); the server's numbers replace them once it answers.
 */
import { allocate, applyRounding, divide, percentage, usdCentsToKhr, type KhrRounding } from './money'

export type DiscountType = 'percent' | 'amount'

export interface OrderDiscount {
  type: DiscountType
  /** Basis points for percent (1000 = 10%), USD cents for amount. */
  value: number
  reason?: string | null
}

export interface PricingLine {
  unitPriceCents: number
  modifiersCents: number
  qty: number
}

export interface PricingSettings {
  serviceChargeBp: number
  taxRateBp: number
  taxInclusive: boolean
  rate: number
  rounding: KhrRounding
}

export interface OrderTotals {
  subtotalCents: number
  discountCents: number
  serviceCents: number
  taxCents: number
  totalCents: number
  totalKhr: number
  lineGrossCents: number[]
  lineTotalCents: number[]
}

export function lineGross(line: PricingLine): number {
  if (line.qty < 1) throw new RangeError('Quantity must be at least 1.')
  return (line.unitPriceCents + line.modifiersCents) * line.qty
}

export function discountAmount(discount: OrderDiscount | null | undefined, subtotalCents: number): number {
  if (!discount) return 0
  return discount.type === 'percent'
    ? percentage(subtotalCents, discount.value)
    : Math.min(discount.value, subtotalCents)
}

/** The discount as basis points of the subtotal (for the cashier limit). */
export function discountBasisPoints(discount: OrderDiscount, subtotalCents: number): number {
  if (discount.type === 'percent') return discount.value
  return subtotalCents === 0 ? 0 : divide(discountAmount(discount, subtotalCents) * 10_000, subtotalCents)
}

export function calculateTotals(
  lines: PricingLine[],
  discount: OrderDiscount | null | undefined,
  s: PricingSettings,
): OrderTotals {
  const gross = lines.map(lineGross)
  const subtotal = gross.reduce((a, b) => a + b, 0)
  const discountCents = discountAmount(discount, subtotal)
  const lineDiscounts =
    discountCents === 0 || subtotal === 0 ? gross.map(() => 0) : allocate(discountCents, gross)
  const net = subtotal - discountCents
  const service = percentage(net, s.serviceChargeBp)
  const taxable = net + service
  const tax = s.taxInclusive
    ? divide(taxable * s.taxRateBp, 10_000 + s.taxRateBp)
    : percentage(taxable, s.taxRateBp)
  const total = s.taxInclusive ? taxable : taxable + tax
  return {
    subtotalCents: subtotal,
    discountCents,
    serviceCents: service,
    taxCents: tax,
    totalCents: total,
    totalKhr: applyRounding(usdCentsToKhr(total, s.rate), s.rounding),
    lineGrossCents: gross,
    lineTotalCents: gross.map((g, i) => g - lineDiscounts[i]!),
  }
}

/** A cashier may give up to the shop limit; more needs a manager. */
export function discountNeedsApproval(
  discount: OrderDiscount | null | undefined,
  subtotalCents: number,
  cashierLimitBp: number,
  isManager: boolean,
): boolean {
  if (!discount || isManager) return false
  return discountBasisPoints(discount, subtotalCents) > cashierLimitBp
}
