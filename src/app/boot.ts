import type { Router } from 'vue-router'
import { configureApi } from '@/api/client'
import { chime } from '@/core/chime'
import { currentLocale, i18n } from '@/i18n'
import { connectRealtime, disconnectRealtime } from '@/realtime/echo'
import { bus } from '@/realtime/bus'
import { router } from '@/router'
import { useCart } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { useOrders } from '@/stores/orders'
import { useQr } from '@/stores/qr'
import { useSession } from '@/stores/session'
import { useShift } from '@/stores/shift'
import { useSync } from '@/stores/sync'
import { useToast } from '@/stores/toast'

let started = false

/** Load everything this device keeps offline, then start syncing and listening. */
export async function boot(router: Router): Promise<void> {
  const device = useDevice()
  const session = useSession()
  const toast = useToast()

  configureApi({
    deviceToken: () => device.token,
    staffToken: () => session.token,
    locale: () => currentLocale(),
    onDeviceRevoked: () => {
      if (!device.paired) return
      void (async () => {
        await session.lock()
        await device.forget()
        disconnectRealtime()
        started = false
        toast.show(i18n.global.t('errors.deviceRevoked'), { tone: 'danger', icon: 'alert' })
        await router.replace({ name: 'pair' })
      })()
    },
    onStaffSessionEnded: () => {
      if (!session.staff) return
      void (async () => {
        await session.sessionEnded()
        toast.show(i18n.global.t('errors.sessionEnded'), { tone: 'warning', icon: 'lock' })
        await router.replace({ name: 'lock' })
      })()
    },
  })

  document.documentElement.lang = currentLocale()
  await device.load()
  if (device.paired) await startDevice()
}

/** After pairing (or on launch when already paired). */
export async function startDevice(): Promise<void> {
  const device = useDevice()
  const session = useSession()
  if (!device.data) {
    try {
      await device.refresh(true)
    } catch {
      // Offline first launch: the pairing screen offers to retry the download.
    }
  } else {
    void device.refresh().catch(() => {})
  }
  if (!device.data || started) return
  started = true

  await session.restore()
  await Promise.all([useShift().load(), useOrders().load(), useCart().restore()])
  useSync().start()
  if (session.token) void useShift().refresh().catch(() => {})
  startRealtime()
  // Keep the menu, prices, rate and stock fresh while the app is open.
  setInterval(() => void device.refresh().catch(() => {}), 5 * 60_000)
}

function startRealtime(): void {
  const device = useDevice()
  if (!device.token || !device.tenant || !device.branch) return
  connectRealtime({ deviceToken: device.token, tenantId: device.tenant.id, branchId: device.branch.id })

  const forRegister = () => {
    const session = useSession()
    return (device.device?.type === 'pos' || device.device?.type === 'waiter') && !!session.token && session.staff?.role !== 'kitchen'
  }

  bus.on('order.created', ({ order }) => {
    if (!forRegister()) return
    void useOrders()
      .onRemoteChange(order.id, order.version)
      .then(() => {
        if (order.source === 'qr' && order.status === 'open' && order.device_id === null && !useSession().waiterMode) useQr().arrived(order.id)
      })
  })
  bus.on('order.updated', ({ order }) => {
    if (forRegister()) void useOrders().onRemoteChange(order.id, order.version)
  })
  bus.on('kitchen.updated', (payload) => {
    // Lines moved on the kitchen display (ready / served): refresh the order we hold.
    const id = (payload.order as { id?: string } | undefined)?.id
    if (forRegister() && id && useOrders().get(id)) void useOrders().fetch(id)
  })
  bus.on('payment.confirmed', ({ payment }) => {
    if (forRegister()) void useOrders().fetch(payment.order_id)
  })
  bus.on('table.called', ({ kind, place }) => {
    // Registers and waiter phones; kitchen screens don't take calls.
    if (!forRegister()) return
    chime()
    const waiter = useSession().waiterMode
    useToast().show(i18n.global.t(kind === 'bill' ? 'qr.calledBill' : 'qr.calledStaff', { place }), {
      tone: 'warning',
      icon: kind === 'bill' ? 'bill' : 'bell',
      action: { label: i18n.global.t('qr.openTables'), run: () => void router.push({ name: waiter ? 'waiter' : 'tables' }) },
    })
  })
  bus.on('device.resync', ({ device_id }) => {
    if (device_id !== null && device_id !== device.device?.id) return
    void (async () => {
      const sync = useSync()
      await sync.flush(true)
      await device.refresh(true)
      useToast().show(i18n.global.t('connection.resynced'), { icon: 'sync' })
    })().catch(() => useToast().show(i18n.global.t('connection.resyncFailed'), { tone: 'warning', icon: 'alert' }))
  })
  bus.on('connected', (up) => {
    if (up) useSync().markOnline()
  })
}
