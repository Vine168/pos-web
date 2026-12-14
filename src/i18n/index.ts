import { createI18n } from 'vue-i18n'
import en from './en'
import km from './km'
import type { Translated } from '@/api/types'

export type Locale = 'km' | 'en'
export const LOCALES: Locale[] = ['km', 'en']
const KEY = 'pos.locale'

function initialLocale(): Locale {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
  return saved === 'en' || saved === 'km' ? saved : 'km'
}

export const i18n = createI18n({
  legacy: false,
  locale: initialLocale(),
  fallbackLocale: 'en',
  messages: { km, en },
  // Khmer has no plural forms: always use the single message.
  pluralRules: { km: () => 0 },
})

export function setLocale(locale: Locale): void {
  i18n.global.locale.value = locale
  localStorage.setItem(KEY, locale)
  document.documentElement.lang = locale
}

export function currentLocale(): Locale {
  return i18n.global.locale.value as Locale
}

/** A translated field (`{en, km}`) in the current language, falling back to the other. */
export function tr(value: Translated | null | undefined, locale: Locale = currentLocale()): string {
  if (!value) return ''
  return value[locale] || value.en || value.km || Object.values(value).find((v) => !!v) || ''
}

/** The other language, shown beneath product names. Empty when it is the same text. */
export function trOther(value: Translated | null | undefined, locale: Locale = currentLocale()): string {
  if (!value) return ''
  const other = locale === 'km' ? value.en : value.km
  return other && other !== tr(value, locale) ? other : ''
}
