import { defineStore } from 'pinia'
import { ref } from 'vue'
import { publishCfd, type CfdState } from '@/cfd/channel'
import { formatKhr, formatUsd } from '@/core/money'
import { tr } from '@/i18n'
import type { OrderView } from './orders'
import { useDevice } from './device'

/** What this register shows on its customer display (CFD). */
export const useCustomerDisplay = defineStore('customerDisplay', () => {
  const state = ref<CfdState>({ mode: 'idle', shop: '' })

  function send(next: CfdState): void {
    state.value = next
    const device = useDevice()
    publishCfd({ registerId: device.device?.id ?? 0, at: Date.now(), state: next })
  }

  function base(order: OrderView) {
    const device = useDevice()
    return {
      shop: device.tenant?.name ?? '',
      number: order.displayNumber,
      type: order.type,
      lines: order.lines
        .filter((l) => l.kitchenStatus !== 'cancelled')
        // Items the shop keeps off the customer display (e.g. staff extras); the total still counts them.
        .filter((l) => l.productId == null || device.productById.get(l.productId)?.show_on_customer_display !== false)
        .map((l) => ({
          qty: l.qty,
          name: l.name,
          detail: [l.variantName ? tr(l.variantName) : null, ...l.modifiers.map((m) => tr(m))].filter(Boolean).join(' · '),
          totalCents: l.totalCents,
        })),
      totalCents: order.totalCents,
      totalKhr: order.totalKhr,
    }
  }

  function idle(): void {
    send({ mode: 'idle', shop: useDevice().tenant?.name ?? '' })
  }

  function order(view: OrderView): void {
    if (view.lines.length === 0) idle()
    else send({ mode: 'order', ...base(view) })
  }

  function khqr(view: OrderView, payload: string, amount: { usdCents: number; khr: number; inRiel: boolean }, expiresAt: string | null): void {
    send({
      mode: 'khqr',
      ...base(view),
      khqr: { payload, amountLabel: amount.inRiel ? formatKhr(amount.khr) : formatUsd(amount.usdCents), expiresAt },
    })
  }

  function paid(view: OrderView): void {
    send({ mode: 'paid', ...base(view), pickup: view.displayNumber })
  }

  return { state, idle, order, khqr, paid }
})
