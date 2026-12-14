/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  /** API base, e.g. https://pos.example.com/api/v1 (default /api/v1, proxied in dev). */
  readonly VITE_API_URL?: string
  /** Laravel Reverb (Pusher protocol) for live updates. */
  readonly VITE_REVERB_APP_KEY?: string
  readonly VITE_REVERB_HOST?: string
  readonly VITE_REVERB_PORT?: string
  readonly VITE_REVERB_SCHEME?: string
  /** Back office (Filament /office) for the owner link on the lock screen. */
  readonly VITE_BACK_OFFICE_URL?: string
}
