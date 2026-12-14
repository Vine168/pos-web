import { http } from './client'
import type {
  MoveItemsInput,
  Bootstrap,
  Branch,
  Device,
  KitchenTicket,
  Order,
  OrderSource,
  OrderStatus,
  Payment,
  PaymentInput,
  Shift,
  Staff,
  StockLevel,
  DiningTable,
  SyncOperation,
  SyncResult,
  TaxDocument,
  TenantSettings,
  DeviceSetupStart,
  DeviceType,
} from './types'

/** Thin wrappers around pos-backend /api/v1. Every call goes through `http` (tokens, errors). */
export const api = {
  async pair(code: string) {
    const { data } = await http.post<{ token: string; device: Device; branch: Branch; tenant: TenantSettings }>('/devices/pair', {
      code,
      app_version: __APP_VERSION__,
      platform: navigator.userAgent.slice(0, 64),
    })
    return data
  },

  /** Owner / manager sign-in on the device (phone or email + password) → single-use setup token. */
  async setupSignIn(login: string, password: string) {
    const { data } = await http.post<DeviceSetupStart>('/devices/setup/sign-in', { login, password })
    return data
  },

  /** Creates this device in a branch with the setup token → device token (like pairing). */
  async setupDevice(body: { setup_token: string; branch_id: number; type: DeviceType; name: string }) {
    const { data } = await http.post<{ token: string; device: Device; branch: Branch; tenant: TenantSettings }>('/devices/setup', {
      ...body,
      app_version: __APP_VERSION__,
      platform: navigator.userAgent.slice(0, 64),
    })
    return data
  },

  async bootstrap(since?: string | null) {
    const { data } = await http.get<Bootstrap>('/bootstrap', { params: since ? { updated_since: since } : {}, timeout: 30_000 })
    return data
  },

  async health() {
    await http.get('/health', { timeout: 5000 })
  },

  async pinLogin(staffId: number, pin: string) {
    const { data } = await http.post<{ staff_token: string; staff: Staff; started_at: string }>('/staff/pin-login', { staff_id: staffId, pin })
    return data
  },

  async logout() {
    await http.post('/staff/logout')
  },

  async currentShift() {
    const { data } = await http.get<{ data: Shift | null }>('/shifts/current')
    return data.data
  },

  async drawerOpen(reason: string) {
    await http.post('/drawer-open', { reason })
  },

  async orders(params: { business_date?: string; status?: OrderStatus; source?: OrderSource; per_page?: number; page?: number }) {
    const { data } = await http.get<{ data: Order[]; meta?: { last_page?: number } }>('/orders', { params })
    return data
  },

  async order(id: string) {
    const { data } = await http.get<{ data: Order }>(`/orders/${id}`)
    return data.data
  },

  async createPayment(orderId: string, input: PaymentInput) {
    const { data } = await http.post<{ data: Payment; order: Order }>(`/orders/${orderId}/payments`, input)
    return data
  },

  async payment(id: string) {
    const { data } = await http.get<{ data: Payment }>(`/payments/${id}`)
    return data.data
  },

  async checkPayment(id: string) {
    const { data } = await http.post<{ data: Payment }>(`/payments/${id}/check`)
    return data.data
  },

  async sync(operations: SyncOperation[]) {
    const { data } = await http.post<{ results: SyncResult[]; server_time: string }>('/sync', { operations }, { timeout: 30_000 })
    return data.results
  },

  /** Merge / split by item: whole lines move to another (or a new) unpaid order. Online only. */
  async moveItems(orderId: string, body: MoveItemsInput) {
    const { data } = await http.post<{ data: Order; target: Order }>(`/orders/${orderId}/move-items`, body)
    return data
  },

  async tables() {
    const { data } = await http.get<{ data: DiningTable[] }>('/tables')
    return data.data
  },

  async stock() {
    const { data } = await http.get<{ data: StockLevel[] }>('/stock')
    return data.data
  },

  async kitchenTickets() {
    const { data } = await http.get<{ data: KitchenTicket[] }>('/kitchen/tickets')
    return data.data
  },

  async kitchenStatus(itemIds: string[], status: 'sent' | 'preparing' | 'ready' | 'served') {
    await http.post('/kitchen/items/status', { item_ids: itemIds, status })
  },

  async taxDocuments(orderId: string) {
    const { data } = await http.get<{ data: TaxDocument[] }>(`/orders/${orderId}/tax-documents`)
    return data.data
  },
}
