import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import type { OrderDiscount } from '@/core/pricing'
import { discountNeedsApproval } from '@/core/pricing'
import { formatUsd } from '@/core/money'
import { tr } from '@/i18n'
import { ApprovalCancelled, useApproval } from '@/stores/approval'
import { useCart, type CartLine } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { ApprovalNeedsOnline, useOrders } from '@/stores/orders'
import { useSession } from '@/stores/session'
import { useToast } from '@/stores/toast'

/** What the Sell screens do with the cart (tablet and phone share it). */
export function useCartActions() {
  const { t } = useI18n()
  const cart = useCart()
  const device = useDevice()
  const session = useSession()
  const orders = useOrders()
  const approval = useApproval()
  const toast = useToast()
  const router = useRouter()
  const busy = ref<null | 'charge' | 'hold' | 'send'>(null)
  const error = ref<string | null>(null)

  const hasKitchen = () => device.hasModule('cafe') || device.hasModule('restaurant')

  function explain(e: unknown): string {
    if (e instanceof ApprovalNeedsOnline) return t('manager.needsOnline')
    if (e instanceof ApiError) return e.isNetwork ? t('errors.network') : e.firstError()
    return t('errors.generic')
  }

  /** Save; on a refusal keep the cart as it is and show why. */
  async function save(opts: { sendToKitchen?: boolean } = {}): Promise<boolean> {
    error.value = null
    const outcome = await cart.save(opts)
    if (outcome.error) {
      error.value = explain(outcome.error)
      return false
    }
    return true
  }

  async function charge(method?: 'cash' | 'khqr'): Promise<void> {
    if (cart.isEmpty || busy.value) return
    busy.value = 'charge'
    try {
      if (await save({ sendToKitchen: hasKitchen() && cart.unsentCount > 0 })) {
        await router.push({ name: 'pay', params: { id: cart.state.id }, query: method ? { method } : {} })
      }
    } finally {
      busy.value = null
    }
  }

  async function hold(): Promise<void> {
    if (cart.isEmpty || busy.value) return
    busy.value = 'hold'
    try {
      if (await save()) {
        toast.show(t('sell.held'), { icon: 'pause' })
        cart.newOrder()
      }
    } finally {
      busy.value = null
    }
  }

  async function sendToKitchen(): Promise<void> {
    if (cart.unsentCount === 0 || busy.value) return
    busy.value = 'send'
    try {
      const tableId = cart.state.tableId
      if (await save({ sendToKitchen: true })) {
        toast.show(t('sell.sent'), { icon: 'send' })
        cart.newOrder()
        if (router.currentRoute.value.meta.waiter) await router.push({ name: 'waiter' })
        else if (tableId && device.hasModule('restaurant')) await router.push({ name: 'tables' })
      }
    } finally {
      busy.value = null
    }
  }

  /** Over the cashier limit the discount is saved right away with a manager's PIN. */
  async function applyDiscount(discount: OrderDiscount | null): Promise<boolean> {
    const previous = cart.state.discount
    const subtotal = cart.previewWith({ discount: null }).subtotalCents
    const limit = device.tenant?.cashier_discount_limit_bp ?? 1000
    if (!discountNeedsApproval(discount, subtotal, limit, session.isManager)) {
      cart.setDiscount(discount)
      return true
    }
    const label = discount!.type === 'percent' ? `${discount!.value / 100}%` : formatUsd(discount!.value)
    try {
      await approval.run(t('approval.discount', { value: label, total: formatUsd(subtotal) }), async (a) => {
        cart.setDiscount(discount)
        const outcome = await cart.save({ approval: a ?? null })
        if (outcome.error) {
          cart.setDiscount(previous)
          throw outcome.error
        }
      })
      return true
    } catch (e) {
      cart.setDiscount(previous)
      if (!(e instanceof ApprovalCancelled)) toast.show(explain(e), { tone: 'danger', icon: 'alert' })
      return false
    }
  }

  /** Lowering a line already sent to the kitchen is an item void: manager PIN, saved right away. */
  async function setQty(line: CartLine, qty: number): Promise<void> {
    if (!line.sent) {
      if (qty <= 0) removeWithUndo(line)
      else cart.setQty(line.id, qty)
      return
    }
    const before = line.qty
    const name = tr(device.productById.get(line.productId)?.name)
    try {
      await approval.run(t('approval.voidItem', { name, qty: before - Math.max(0, qty) }), async (a) => {
        if (qty <= 0) cart.remove(line.id)
        else cart.setQty(line.id, qty)
        const outcome = await cart.save({ approval: a ?? null })
        if (outcome.error) {
          restoreLine(line, before)
          throw outcome.error
        }
      })
    } catch (e) {
      restoreLine(line, before)
      if (!(e instanceof ApprovalCancelled)) toast.show(explain(e), { tone: 'danger', icon: 'alert' })
    }
  }

  function restoreLine(line: CartLine, qty: number) {
    const existing = cart.state.lines.find((l) => l.id === line.id)
    if (existing) existing.qty = qty
    else cart.state.lines.push({ ...line, qty })
  }

  function removeWithUndo(line: CartLine) {
    const name = tr(device.productById.get(line.productId)?.name)
    const undo = cart.remove(line.id)
    toast.show(t('sell.removed', { name }), { action: { label: t('sell.undo'), run: undo } })
  }

  async function resume(id: string): Promise<void> {
    const order = orders.get(id) ?? (await orders.fetch(id))
    if (order) cart.loadOrder(order)
  }

  return { busy, error, charge, hold, sendToKitchen, applyDiscount, setQty, resume, hasKitchen }
}
