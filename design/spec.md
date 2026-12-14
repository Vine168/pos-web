# Design spec — [Product Name] POS

The source of truth for the UI. Exact values are in `design/tokens.json`. Every screen is in `design/boards/*.dc.html` (see `design/boards/INDEX.md`).

## How to read the board files
- Each `*.dc.html` is one screen in a design-canvas format. The markup inside `<x-dc>` is plain HTML with inline styles. Read it for layout, sizes, copy and states.
- `<sc-for>` = a repeated list, `<sc-if>` = a conditional block, `{{name}}` = a value computed in the `<script type="text/x-dc">` block at the bottom of the file.
- `support.js`, `data-props` and `class Component extends DCLogic` belong to the design tool. Do not copy them into the app. Rebuild each screen as real components.
- Shared CSS classes (`.btn`, `.badge`, `.chip`, `.tile`, `.kbd`, `.card`, `.t`, `.src`) are defined in each file's `<style>` block. They are the component specs.

## Currency (use everywhere)
- USD first, KHR second on the same line, KHR in secondary color: `$3.50 · ៛14,000`.
- Riel: `៛` prefix, comma groups, no decimals, rounded to the nearest ៛100 (shop setting: 100 / 500 / 1,000).
- The exchange rate is set by the shop (sample: $1 = ៛4,000) and stored on every order at the time of sale. Past orders never change.
- Change is shown in KHR first, plus a USD + KHR mix when it uses fewer notes (`៛7,000` or `$1 + ៛3,000`).
- Negative values: `−$1.00` (minus sign, no brackets).
- Always use tabular numbers for money and quantities.

## Status
Always color + icon + word, never color alone. Use the `status` map in tokens.json. Offline is amber (selling still works), not red.

## Order source
Same label on POS, kitchen display, back office and reports: POS (store icon, outline), Waiter (user icon, outline), QR (qr icon, brand-soft). Optional detail after a dot, e.g. `QR · #23`.

## Language
- Khmer is the default; English and Chinese (QR menu only) are full alternatives. All UI text goes through i18n.
- Khmer needs a larger line-height (see `khmerLine` in tokens.json) and runs about 30% longer. Test every component with Khmer strings.
- Product names: the shop's primary language first, the other beneath. If a product has no Chinese name, show the English name.
- The customer web uses the phone's own Chinese font first; Noto Sans SC loads only if it's missing.

## Touch and accessibility
- POS: 48px minimum, 64px keypad and quick amounts, 72px Charge / Done / Pay.
- Customer QR menu: 60px for Add to order, Place order and the cart bar.
- WCAG AA contrast (4.5:1 for text). Visible focus ring: 3px `brand.300`, 2px offset.
- Use real `<button>`, `<a>`, `<input>` + `<label>`. Icon-only buttons need `aria-label`.

## Layouts
- POS tablet: 1280×800 landscape. A 72px left rail (Sell, Tables*, Orders, Shift, More), a 60px top bar with the connection pill, and a 392px cart on the right.
- Phone (waiter, POS phone, customer QR menu, back office phone): 390 wide, bottom nav or sheets.
- Back office and admin: 240px sidebar; content max-width 1240. Below 800px the sidebar stacks and tables scroll sideways.
- Kitchen display: 1920×1080, dark theme, 6 ticket columns.

## Key behaviours
- **KHQR:** a QR for the exact amount, shown on the POS and the customer display. Paid is confirmed by the provider (webhook, with polling as a backup), never by staff. The QR expires after 5 minutes; a late payment still matches its order.
- **Offline:** selling never stops. Sales queue on the device (IndexedDB) and sync later. KHQR is disabled offline with the reason shown. Nothing is deleted on the device until the server confirms it.
- **Refund / void:** only from Orders, with a reason and a manager PIN. Void = unpaid open orders only.
- **Discount:** a cashier can give up to 10% (shop setting); more needs a manager PIN.
- **Close shift:** count USD and KHR by note, compare with expected, and require a note if the variance is over $1.
- **QR menu:** prices and sold-out status are re-checked when the order is placed. Pay-now shops: the order reaches the POS and kitchen only after payment. Manual accept: one chime + card, collapses to a badge after 8 s, a reminder every 60 s, optional auto-reject after 5 min with a refund.
- **Kitchen display:** NEW under 2 min, LATE from 10 min, OVERDUE from 15 min (per-shop setting). Tap an item = ready; Bump = done; Recall the last ticket within 5 min.
