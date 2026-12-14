# pos-web

The POS app for the Cambodia POS platform: a Vue 3 PWA that runs on the counter
tablet, the waiter's phone, the kitchen display and the customer display. It talks
to `pos-backend` (`/api/v1`, Laravel Reverb for realtime) and keeps selling when
the internet drops.

## Screens

| Device / role | Screens |
| --- | --- |
| Any new device | Pair with a code from the back office |
| Register (tablet, 1280×800) | PIN lock · open shift · Sell · Pay (cash, KHQR, split) · Done · Orders (void, refund) · QR queue · Tables (move, merge, split bill) · Shift (cash in/out, close) · More · Sync log |
| Register (phone, < 700 px) | Sell with a cart sheet, same flows |
| Waiter (staff role, phone) | Tables · add to a ticket and send · open orders · ready to serve · More |
| Kitchen display (1920×1080) | Tickets by age (new, late, overdue) · tap item = ready · Bump · Recall |
| Customer display | Order as it's rung up · KHQR to scan · paid + pickup number · now calling |

The design boards and the spec are in [design/](design/) (`spec.md` wins over a board).

## Run it

Needs Node 24 and the backend running (`pos-backend`, `docker compose up`, API on :8001,
Reverb on :8080).

```sh
npm install
cp .env.example .env.local   # Reverb key/host; the dev server proxies /api to :8001
npm run dev                  # http://localhost:5173
```

Pair the device with a code made in the back office (Devices → pairing code). With the
demo seed (`DemoCafeSeeder`) staff PINs are in the seeder.

## Checks

```sh
npm run check     # eslint + vue-tsc + vitest
npm run build     # type-check + production build (PWA)
npm run theme     # regenerate src/assets/theme.css from design/tokens.json
```

## How it works

- **Offline first.** Every sale, payment, shift and cash change is saved in IndexedDB
  (Dexie) and queued in an outbox (`src/sync/outbox.ts`) that syncs in order through
  `POST /sync`. Nothing leaves the device until the server confirms it. A refused change
  is shown in More → Sync log (retry, use the new price, or remove it).
- **Money** is integer US cents and whole riel. Totals are computed in `src/core/pricing.ts`
  with the same rules as the server; cash change and riel rounding in `src/core/cash.ts`.
- **Paid** comes from the server or the payment provider only. KHQR needs internet.
- **Manager PIN** (voids, refunds, item voids, big discounts) is sent once, online, and never stored.
- **Realtime**: Reverb channel `tenant.{id}.branch.{id}` for new orders, kitchen updates and payments.
  The customer display follows the register through BroadcastChannel (same browser) or a Reverb whisper.
- **i18n**: Khmer by default, English; every string is in `src/i18n/{km,en}.ts`.
