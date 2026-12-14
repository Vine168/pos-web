import { currentLocale } from '@/i18n'

function intlLocale(): string {
  return currentLocale() === 'km' ? 'km-KH' : 'en-GB'
}

/** 06:57 */
export function formatTime(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined) return ''
  return new Intl.DateTimeFormat(intlLocale(), { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))
}

/** Sunday, 13 December */
export function formatLongDate(value: string | number | Date): string {
  return new Intl.DateTimeFormat(intlLocale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(value))
}

/** 13 Dec */
export function formatShortDate(value: string | number | Date): string {
  return new Intl.DateTimeFormat(intlLocale(), { day: 'numeric', month: 'short' }).format(new Date(value))
}

/** Whole minutes between two instants (never negative). */
export function minutesBetween(from: string | number | Date, to: number = Date.now()): number {
  return Math.max(0, Math.floor((to - new Date(from).getTime()) / 60_000))
}

/** 4:59 */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
