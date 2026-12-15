import { describe, expect, it } from 'vitest'
import type { Branch, TenantSettings } from '@/api/types'
import { receiptFooter, receiptLocale, receiptNames, receiptSettings } from '../receipt'

const tenant = (receipt?: TenantSettings['receipt']) => ({ receipt }) as TenantSettings

describe('receipt template', () => {
  it('falls back to the defaults for an older server', () => {
    expect(receiptSettings(tenant()).paper_width).toBe(58)
    expect(receiptSettings(tenant({ paper_width: 80, show_rate: false }))).toMatchObject({ paper_width: 80, show_rate: false, show_riel: true })
  })

  it('picks the words and names from the receipt language', () => {
    expect(receiptLocale(receiptSettings(tenant({ language: 'en' })))).toBe('en')
    expect(receiptLocale(receiptSettings(tenant({ language: 'km_en' })))).toBe('km')
    expect(receiptNames(receiptSettings(tenant({ language: 'km_en' })), 'en')).toEqual({ first: 'en', both: true })
    expect(receiptNames(receiptSettings(tenant({ language: 'km' })), 'en')).toEqual({ first: 'km', both: false })
  })

  it('lets a branch footer replace the shop footer', () => {
    const settings = receiptSettings(tenant({ footer: 'Shop footer' }))
    expect(receiptFooter(settings, { receipt_footer: 'Branch footer' } as Branch)).toBe('Branch footer')
    expect(receiptFooter(settings, { receipt_footer: null } as Branch)).toBe('Shop footer')
  })
})
