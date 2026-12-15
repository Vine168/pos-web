import Echo from 'laravel-echo'
import Pusher from 'pusher-js'
import { API_BASE } from '@/api/client'
import { bus, type RealtimeEvents } from './bus'

let echo: Echo<'reverb'> | null = null
let channelName: string | null = null

const EVENTS: (keyof RealtimeEvents)[] = ['order.created', 'order.updated', 'payment.confirmed', 'kitchen.updated', 'device.resync', 'table.called']

/**
 * Branch channel `private-tenant.{t}.branch.{b}` on Laravel Reverb, authorised
 * with the device token. Polling stays the backup when the socket is down.
 */
export function connectRealtime(opts: { deviceToken: string; tenantId: number; branchId: number }): void {
  const key = import.meta.env.VITE_REVERB_APP_KEY
  if (!key) return
  disconnectRealtime()
  const scheme = import.meta.env.VITE_REVERB_SCHEME ?? (location.protocol === 'https:' ? 'https' : 'http')
  const port = Number(import.meta.env.VITE_REVERB_PORT ?? (scheme === 'https' ? 443 : 80))
  ;(window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher
  echo = new Echo({
    broadcaster: 'reverb',
    key,
    wsHost: import.meta.env.VITE_REVERB_HOST ?? location.hostname,
    wsPort: port,
    wssPort: port,
    forceTLS: scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authEndpoint: `${API_BASE}/broadcasting/auth`,
    auth: { headers: { Authorization: `Bearer ${opts.deviceToken}`, Accept: 'application/json' } },
  })
  channelName = `tenant.${opts.tenantId}.branch.${opts.branchId}`
  const channel = echo.private(channelName)
  for (const event of EVENTS) {
    channel.listen(`.${event}`, (payload: RealtimeEvents[typeof event]) => bus.emit(event, payload))
  }
  const connection = echo.connector.pusher.connection
  connection.bind('connected', () => bus.emit('connected', true))
  connection.bind('unavailable', () => bus.emit('connected', false))
  connection.bind('disconnected', () => bus.emit('connected', false))
}

/** Client events (whisper) on the branch channel, e.g. the register → customer display. */
export function whisper(event: string, payload: unknown): void {
  if (!echo || !channelName) return
  echo.private(channelName).whisper(event, payload as Record<string, unknown>)
}

export function listenWhisper(event: string, handler: (payload: unknown) => void): () => void {
  if (!echo || !channelName) return () => {}
  const channel = echo.private(channelName)
  channel.listenForWhisper(event, handler)
  return () => channel.stopListeningForWhisper(event, handler)
}

export function disconnectRealtime(): void {
  if (echo && channelName) echo.leave(channelName)
  echo?.disconnect()
  echo = null
  channelName = null
}
