# CLAUDE.md — pos-web

Vue 3 PWA for the POS (register, waiter phone, kitchen display, customer display).
Backend: `../pos-backend` (Laravel, `/api/v1`, see its `docs/pos-api.md` and `docs/error-codes.md`).

## Stack (ask before changing or adding packages)
Vue 3 + TypeScript, Vite, Tailwind 4 (`@theme` tokens), Pinia, vue-router, vue-i18n, Dexie
(IndexedDB), axios, laravel-echo + pusher-js (Reverb), vite-plugin-pwa, uqr (QR codes), Vitest.

## Rules
- Work on the `dev` branch. Short present-tense commit messages.
- Follow `design/spec.md` and the boards in `design/boards/`; spec wins over a board. Don't invent UI patterns.
- Colours only from theme tokens (`src/assets/theme.css`, generated from `design/tokens.json` by `npm run theme`). No hex in components.
- Money: integer cents / whole riel, shown as `$3.50 · ៛14,000`. Use `src/core/money.ts`, `pricing.ts`, `cash.ts`; unit-test money logic.
- Status = colour + icon + word (`StatusBadge`, `KitchenLineBadge`, `TableTile`).
- All text through i18n (`src/i18n/km.ts` and `en.ts`, same keys). Khmer is the default.
- Touch targets ≥ 48 px; keypad keys 64 px; primary buttons 72 px.
- Offline first: writes go through the orders store / outbox. Never mark anything paid on the device; paid comes from the server.
- Manager PIN actions are online only and the PIN is never stored.
- Store only plain data in IndexedDB (`plain()` in `src/db`); Vue proxies can't be cloned.
- Never invent KHQR / Bakong / ABA PayWay details; never commit secrets; keep `.env.example` up to date.

## Layout
- `src/api` client, endpoints, types · `src/db` Dexie · `src/sync` outbox
- `src/stores` Pinia (device, session, shift, cart, orders, sync, qr, tables, print, customerDisplay, approval…)
- `src/core` pure logic with tests in `src/core/__tests__`
- `src/views` screens (`waiter/` for the phone) · `src/layouts` PosLayout / WaiterLayout · `src/components`

## Before you finish
`npm run check` (lint, type-check, tests) and `npm run build`. For new i18n keys make sure both
`km.ts` and `en.ts` have them.
