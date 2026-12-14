import { createRouter, createWebHistory, type RouteLocationRaw } from 'vue-router'
import { useDevice } from '@/stores/device'
import { useSession } from '@/stores/session'
import { useShift } from '@/stores/shift'
import PosLayout from '@/layouts/PosLayout.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/pair', name: 'pair', component: () => import('@/views/PairView.vue') },
    { path: '/lock', name: 'lock', component: () => import('@/views/LockView.vue') },
    {
      path: '/',
      component: PosLayout,
      children: [
        { path: '', redirect: { name: 'sell' } },
        { path: 'shift/open', name: 'shift-open', component: () => import('@/views/OpenShiftView.vue'), meta: { section: 'shift' } },
        { path: 'sell', name: 'sell', component: () => import('@/views/SellView.vue'), meta: { section: 'sell', needsShift: true } },
        { path: 'pay/:id', name: 'pay', component: () => import('@/views/PayView.vue'), meta: { section: 'sell', needsShift: true } },
        { path: 'done/:id', name: 'done', component: () => import('@/views/DoneView.vue'), meta: { section: 'sell' } },
        { path: 'tables', name: 'tables', component: () => import('@/views/TablesView.vue'), meta: { section: 'tables', needsShift: true } },
        { path: 'tables/:tableId/split', name: 'table-split', component: () => import('@/views/SplitBillView.vue'), meta: { section: 'tables', needsShift: true } },
        { path: 'orders/:id?', name: 'orders', component: () => import('@/views/OrdersView.vue'), meta: { section: 'orders' } },
        { path: 'orders/:id/refund', name: 'refund', component: () => import('@/views/RefundView.vue'), meta: { section: 'orders' } },
        { path: 'qr/:id?', name: 'qr', component: () => import('@/views/QrQueueView.vue'), meta: { section: 'orders' } },
        { path: 'shift', name: 'shift', component: () => import('@/views/CloseShiftView.vue'), meta: { section: 'shift' } },
        { path: 'more', name: 'more', component: () => import('@/views/MoreView.vue'), meta: { section: 'more' } },
        { path: 'more/sync', name: 'sync-log', component: () => import('@/views/SyncLogView.vue'), meta: { section: 'more' } },
      ],
    },
    {
      path: '/waiter',
      component: () => import('@/layouts/WaiterLayout.vue'),
      meta: { waiter: true },
      children: [
        { path: '', name: 'waiter', component: () => import('@/views/waiter/WaiterTablesView.vue'), meta: { waiter: true } },
        { path: 'order/:id', name: 'waiter-order', component: () => import('@/views/waiter/WaiterOrderView.vue'), meta: { waiter: true } },
        { path: 'orders', name: 'waiter-orders', component: () => import('@/views/waiter/WaiterOrdersView.vue'), meta: { waiter: true } },
        { path: 'kitchen', name: 'waiter-kitchen', component: () => import('@/views/waiter/WaiterKitchenView.vue'), meta: { waiter: true } },
        { path: 'more', name: 'waiter-more', component: () => import('@/views/MoreView.vue'), meta: { waiter: true } },
        { path: 'more/sync', name: 'waiter-sync', component: () => import('@/views/SyncLogView.vue'), meta: { waiter: true } },
      ],
    },
    { path: '/kds', name: 'kds', component: () => import('@/views/KdsView.vue') },
    { path: '/cfd', name: 'cfd', component: () => import('@/views/CfdView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

/** Where this device / person starts. */
export function home(): RouteLocationRaw {
  const device = useDevice()
  const session = useSession()
  const type = device.device?.type
  if (!device.paired || !device.data) return { name: 'pair' }
  if (type === 'kitchen') return { name: 'kds' }
  if (type === 'customer_display') return { name: 'cfd' }
  if (!session.staff) return { name: 'lock' }
  if (session.staff.role === 'waiter') return { name: 'waiter' }
  if (session.staff.role === 'kitchen') return { name: 'kds' }
  return useShift().isOpen ? { name: 'sell' } : { name: 'shift-open' }
}

/**
 * Pair → (kitchen / customer display need no staff) → PIN → open shift → sell.
 * Waiters get the phone screens; kitchen staff the kitchen display.
 */
router.beforeEach((to) => {
  const device = useDevice()
  const session = useSession()
  const shift = useShift()

  if (!device.paired || !device.data) return to.name === 'pair' ? true : { name: 'pair' }
  if (to.name === 'pair') return home()

  const type = device.device?.type
  if (type === 'kitchen') return to.name === 'kds' ? true : { name: 'kds' }
  if (type === 'customer_display') return to.name === 'cfd' ? true : { name: 'cfd' }
  // A register may open its own customer display in a second window.
  if (to.name === 'cfd') return true

  if (!session.staff) return to.name === 'lock' ? true : { name: 'lock' }
  if (to.name === 'lock') return home()

  const role = session.staff.role
  if (role === 'kitchen') return to.name === 'kds' ? true : { name: 'kds' }
  if (to.name === 'kds') return home()
  if (role === 'waiter') return to.meta.waiter ? true : { name: 'waiter' }

  if (to.name === 'shift-open') return shift.isOpen ? { name: 'sell' } : true
  if (to.meta.needsShift && !shift.isOpen) return { name: 'shift-open' }
  return true
})
