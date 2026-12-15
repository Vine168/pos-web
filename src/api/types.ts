/**
 * Types for pos-backend API v1 (Scramble spec at /docs/api.json).
 * Amounts are integers: USD cents and whole riel.
 */
import type { KhrRounding } from '@/core/money'

export type Translated = Partial<Record<'en' | 'km' | 'zh', string>> & Record<string, string | undefined>

export type OrderSource = 'pos' | 'waiter' | 'qr'
export type OrderType = 'dine_in' | 'takeaway' | 'delivery'
export type OrderStatus = 'open' | 'sent' | 'paid' | 'voided' | 'refunded'
export type KitchenStatus = 'pending' | 'sent' | 'preparing' | 'ready' | 'served' | 'cancelled'
export type PaymentMethod = 'cash' | 'khqr' | 'card' | 'other'
export type PaymentStatus = 'pending' | 'confirmed' | 'failed' | 'expired'
export type StaffRole = 'manager' | 'cashier' | 'waiter' | 'kitchen'
export type DeviceType = 'pos' | 'kitchen' | 'customer_display' | 'waiter'
export type Module = 'core' | 'cafe' | 'restaurant' | 'retail' | 'qr_menu'

export interface TenantSettings {
  id: number
  name: string
  business_type: 'cafe' | 'bubble_tea' | 'restaurant' | 'minimart' | 'other'
  default_currency: 'usd' | 'khr'
  locale: string
  timezone: string
  modules: Module[]
  khr_rounding: KhrRounding
  tax_rate_bp: number
  tax_inclusive: boolean
  service_charge_bp: number
  cashier_discount_limit_bp: number
  name_km?: string | null
  logo_url?: string | null
  /** Which product name shows first (Settings › Language). */
  names_first?: 'km' | 'en'
  vat_registered?: boolean
  /** BO-Receipt. Missing on older servers: the defaults apply. */
  receipt?: Partial<ReceiptSettings>
}

export interface ReceiptSettings {
  paper_width: 58 | 80
  language: 'km_en' | 'km' | 'en'
  show_logo: boolean
  show_rate: boolean
  show_riel: boolean
  show_vat: boolean
  show_modifiers: boolean
  /** Shop footer; a branch's own receipt_footer wins. */
  footer: string | null
}

export interface Branch {
  id: number
  name: string
  address: string | null
  phone: string | null
  business_day_cutoff: string
  timezone: string
  receipt_header: string | null
  receipt_footer: string | null
}

export interface Device {
  id: number
  name: string
  type: DeviceType
  branch_id: number
  paired_at: string | null
}

export interface ExchangeRateInfo {
  usd_to_khr: number
  effective_from?: string | null
  [key: string]: unknown
}

export interface Category {
  id: number
  name: Translated
  sort: number
  active: boolean
  updated_at: string | null
}

export interface Variant {
  id: number
  name: Translated
  price_delta_usd_cents: number
  price_delta_khr: number | null
  sku: string | null
  barcode: string | null
  sort: number
  active: boolean
}

export interface Product {
  id: number
  category_id: number | null
  name: Translated
  description: Translated | null
  sku: string | null
  barcode: string | null
  price_usd_cents: number
  price_khr: number | null
  base_price_usd_cents: number
  base_price_khr: number | null
  image_url: string | null
  track_stock: boolean
  available: boolean
  sold_out: boolean
  active: boolean
  sort: number
  variants: Variant[]
  modifier_group_ids: number[]
  /** Kitchen tickets leave it out when false (older caches lack the field). */
  send_to_kitchen?: boolean
  /** The customer display leaves the line out when false. */
  show_on_customer_display?: boolean
  updated_at: string | null
}

export interface Modifier {
  id: number
  name: Translated
  price_usd_cents: number
  price_khr: number | null
  /** Picked already when the sheet opens (older caches lack the field). */
  is_default?: boolean
  sort: number
  active: boolean
}

export interface ModifierGroup {
  id: number
  name: Translated
  min_select: number
  max_select: number
  required: boolean
  sort: number
  modifiers: Modifier[]
  updated_at: string | null
}

export interface OpenOrderRef {
  id: string
  display_number?: string
  status?: OrderStatus
  total_usd_cents?: number
  [key: string]: unknown
}

export interface DiningTable {
  id: number
  name: string
  floor: string | null
  seats: number | null
  sort: number
  active: boolean
  open_orders?: OpenOrderRef[]
  updated_at: string | null
}

export interface StockLevel {
  product_id: number
  variant_id: number | null
  qty: number
  low_stock_threshold: number | null
  low: boolean
  updated_at: string | null
}

export interface Staff {
  id: number
  name: string
  role: StaffRole
  active: boolean
}

export interface Bootstrap {
  server_time: string
  since: string | null
  full: boolean
  tenant: TenantSettings
  branch: Branch
  device: Device
  exchange_rate: ExchangeRateInfo | null
  categories: Category[]
  products: Product[]
  modifier_groups: ModifierGroup[]
  tables: DiningTable[]
  stock: StockLevel[]
  staff: Staff[]
  deleted: Partial<Record<'categories' | 'products' | 'modifier_groups' | 'staff' | 'tables', number[]>> | []
}

export interface OrderItemModifier {
  modifier_id: number | null
  name: Translated
  price_usd_cents: number
}

export interface OrderItem {
  id: string
  line_no: number
  product_id: number | null
  variant_id: number | null
  name: Translated
  variant_name: Translated | null
  qty: number
  unit_price_usd_cents: number
  catalog_unit_price_usd_cents: number
  price_overridden: boolean
  modifiers_usd_cents: number
  discount_usd_cents: number
  total_usd_cents: number
  notes: string | null
  kitchen_status: KitchenStatus
  sent_at: string | null
  modifiers: OrderItemModifier[]
}

export interface Payment {
  id: string
  order_id: string
  shift_id: string | null
  method: PaymentMethod
  status: PaymentStatus
  amount_usd_cents: number
  amount_khr: number
  tendered_usd_cents: number
  tendered_khr: number
  change_usd_cents: number
  change_khr: number
  rounding_khr: number
  mixed_change: { usd_cents: number; khr: number } | null
  exchange_rate: number
  currency: string
  provider: string | null
  qr_payload: string | null
  expires_at: string | null
  confirmed_at: string | null
  failed_at: string | null
  created_at: string | null
  order?: Order
}

export interface Order {
  id: string
  number: number
  display_number: string
  business_date: string
  branch_id: number
  device_id: number | null
  staff_id: number | null
  shift_id: string | null
  source: OrderSource
  type: OrderType
  table_id: number | null
  status: OrderStatus
  version: number
  subtotal_usd_cents: number
  discount_usd_cents: number
  service_usd_cents: number
  tax_usd_cents: number
  total_usd_cents: number
  total_khr: number
  paid_usd_cents: number
  refunded_usd_cents: number
  due_usd_cents: number
  due_khr: number
  exchange_rate: number
  khr_rounding: KhrRounding
  tax_rate_bp: number
  tax_inclusive: boolean
  service_charge_bp: number
  discount: { type: 'percent' | 'amount'; value: number; reason?: string | null } | null
  notes: string | null
  opened_at: string
  sent_at: string | null
  paid_at: string | null
  voided_at: string | null
  void_reason: string | null
  items?: OrderItem[]
  payments?: Payment[]
  refunds?: Refund[]
  updated_at: string | null
}

export interface Shift {
  id: string
  branch_id: number
  device_id: number
  opened_by: number
  closed_by: number | null
  business_date: string
  status: 'open' | 'closed'
  opening_cash_usd_cents: number
  opening_cash_khr: number
  expected_cash_usd_cents: number | null
  expected_cash_khr: number | null
  counted_cash_usd_cents: number | null
  counted_cash_khr: number | null
  variance_usd_cents: number | null
  variance_khr: number | null
  variance_total_usd_cents: number | null
  exchange_rate: number | null
  variance_note: string | null
  /** Drawer breakdown (pos-backend ShiftCash::summary). Missing on a shift opened offline. */
  cash_summary?: ShiftCashSummary
  opened_at: string
  closed_at: string | null
  [key: string]: unknown
}

export interface CashAmount {
  usd_cents: number
  khr: number
}

export interface ShiftCashSummary {
  cash_sales: CashAmount
  cash_refunds: CashAmount
  cash_in: CashAmount
  cash_out: CashAmount
  other_payments: { method: PaymentMethod; usd_cents: number; count: number }[]
  orders: number
}

export interface KitchenTicketItem {
  id: string
  order_id: string
  name: Translated
  variant_name: Translated | null
  qty: number
  modifiers: { name: Translated; [key: string]: unknown }[]
  notes: string | null
  kitchen_status: KitchenStatus
  sent_at: string | null
  kitchen_updated_at: string | null
}

export interface KitchenTicket {
  order_id: string
  number: number
  display_number: string
  type: OrderType
  source: OrderSource
  status: OrderStatus
  table: { id: number; name: string } | null
  notes: string | null
  sent_at: string | null
  items: KitchenTicketItem[]
}

export interface Refund {
  id: string
  order_id: string
  shift_id: string | null
  staff_id: number | null
  approved_by: number | null
  method: 'cash' | 'other'
  amount_usd_cents: number
  /** Riel handed back (0 = refunded in dollars). */
  amount_khr: number
  reason: string
  created_at: string | null
}

export interface TaxDocument {
  id: number
  type: 'receipt' | 'invoice' | 'credit_note'
  number: string
  order_id: string
  issued_at: string
  seller: Record<string, unknown>
  buyer: Record<string, unknown> | null
  lines: Record<string, unknown>[]
  total_usd_cents: number
  total_khr: number
  exchange_rate: number
}

export interface Approval {
  staff_id: number
  pin: string
}

export interface SaveOrderItemInput {
  id: string
  product_id: number
  variant_id?: number | null
  qty: number
  unit_price_usd_cents?: number | null
  price_override?: boolean | null
  modifier_ids?: number[]
  notes?: string | null
}

export interface SaveOrderInput {
  id: string
  version?: number | null
  type?: OrderType
  table_id?: number | null
  notes?: string | null
  opened_at?: string | null
  send_to_kitchen?: boolean
  discount?: { type: 'percent' | 'amount'; value: number; reason?: string | null } | null
  approval?: Approval | null
  items: SaveOrderItemInput[]
}

export interface MoveItemsInput {
  item_ids: string[]
  target_order_id?: string
  new_order_id?: string
  table_id?: number | null
  version?: number | null
}

export interface PaymentInput {
  id: string
  method: PaymentMethod
  tendered_usd_cents?: number | null
  tendered_khr?: number | null
  change_usd_cents?: number | null
  amount_usd_cents?: number | null
  currency?: 'usd' | 'khr' | null
  reference?: string | null
}

export interface RefundInput {
  id: string
  amount_usd_cents: number
  method?: 'cash' | 'other' | null
  currency?: 'usd' | 'khr' | null
  reason: string
  approval?: Approval | null
}

export type SyncOpName =
  | 'order.save'
  | 'order.void'
  | 'payment.create'
  | 'refund.create'
  | 'shift.open'
  | 'shift.close'
  | 'cash_movement.create'

export interface SyncOperation {
  op: SyncOpName
  order_id?: string | null
  shift_id?: string | null
  data: Record<string, unknown>
}

export interface SyncResult {
  index: number
  op: SyncOpName
  status: number
  data?: unknown
  code?: string
  message?: string
  errors?: Record<string, string[]>
}

export interface ApiErrorBody {
  message: string
  code: string
  errors?: Record<string, string[]>
}

/** Small realtime payloads (BranchBroadcast::orderSummary). */
export interface OrderSummary {
  id: string
  number: number
  display_number: string
  status: OrderStatus
  source: OrderSource
  table_id: number | null
  version: number
  device_id: number | null
  total_usd_cents: number
  total_khr: number
  paid_usd_cents: number
  due_usd_cents: number
  updated_at: string | null
}

/** POST /devices/setup/sign-in: an owner / manager starts setting this device up. */
export interface DeviceSetupStart {
  setup_token: string
  expires_in: number
  user: { name: string }
  tenant: { name: string }
  branches: { id: number; name: string; devices_count: number }[]
  device_types: DeviceType[]
}
