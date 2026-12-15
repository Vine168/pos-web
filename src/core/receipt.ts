import type { Branch, ReceiptSettings, TenantSettings } from '@/api/types'

/** Same defaults as the server (Tenant::RECEIPT_DEFAULTS). */
export const RECEIPT_DEFAULTS: ReceiptSettings = {
  paper_width: 58,
  language: 'km_en',
  show_logo: true,
  show_rate: true,
  show_riel: true,
  show_vat: true,
  show_modifiers: true,
  footer: null,
}

export function receiptSettings(tenant: TenantSettings | null | undefined): ReceiptSettings {
  return { ...RECEIPT_DEFAULTS, ...(tenant?.receipt ?? {}) }
}

/** The receipt's words: English, or Khmer (which already carries English on the total and thanks). */
export function receiptLocale(settings: ReceiptSettings): 'km' | 'en' {
  return settings.language === 'en' ? 'en' : 'km'
}

/** Which product name prints first, and whether the other one prints under it. */
export function receiptNames(settings: ReceiptSettings, namesFirst: 'km' | 'en' = 'km'): { first: 'km' | 'en'; both: boolean } {
  if (settings.language === 'en') return { first: 'en', both: false }
  if (settings.language === 'km') return { first: 'km', both: false }
  return { first: namesFirst, both: true }
}

export function receiptFooter(settings: ReceiptSettings, branch: Branch | null | undefined): string | null {
  return branch?.receipt_footer?.trim() || settings.footer?.trim() || null
}
