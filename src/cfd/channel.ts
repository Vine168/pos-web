import type { Translated } from '@/api/types'
import { listenWhisper, whisper } from '@/realtime/echo'

/** What the customer display shows. Sent by the register on every change. */
export type CfdState =
  | { mode: 'idle'; shop: string; shopKm?: string }
  | {
      mode: 'order' | 'khqr' | 'paid'
      shop: string
      shopKm?: string
      number: string | null
      type: string
      lines: { qty: number; name: Translated; detail: string; totalCents: number }[]
      totalCents: number
      totalKhr: number
      khqr?: { payload: string; amountLabel: string; expiresAt: string | null }
      pickup?: string | null
    }

export interface CfdMessage {
  registerId: number
  at: number
  state: CfdState
}

const NAME = 'pos-cfd'
const local = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(NAME) : null

/**
 * Register → customer display. Same browser (second window on a dual-screen
 * register): BroadcastChannel. Separate device on the branch: a Reverb whisper.
 */
export function publishCfd(message: CfdMessage): void {
  local?.postMessage(message)
  whisper('cfd', message)
  try {
    localStorage.setItem(NAME, JSON.stringify(message))
  } catch {
    // storage full / private mode: live channels still work
  }
}

export function subscribeCfd(handler: (m: CfdMessage) => void): () => void {
  const onLocal = (e: MessageEvent<CfdMessage>) => handler(e.data)
  local?.addEventListener('message', onLocal)
  const stopWhisper = listenWhisper('cfd', (p) => handler(p as CfdMessage))
  const last = localStorage.getItem(NAME)
  if (last) {
    try {
      handler(JSON.parse(last) as CfdMessage)
    } catch {
      // ignore a corrupt copy
    }
  }
  return () => {
    local?.removeEventListener('message', onLocal)
    stopWhisper()
  }
}
