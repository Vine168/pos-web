import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { api } from '@/api/endpoints'
import type { Bootstrap, DeviceType, Module, ModifierGroup, Product, StockLevel } from '@/api/types'
import { kvDelete, kvGet, kvSet } from '@/db'
import { DEFAULT_ROUNDING } from '@/core/money'

const TOKEN_KEY = 'pos.deviceToken'
const BOOTSTRAP_KEY = 'bootstrap'

type Keyed = { id: number }

function mergeById<T extends Keyed>(current: T[], changed: T[], deleted: number[] = []): T[] {
  const map = new Map(current.map((x) => [x.id, x]))
  for (const row of changed) map.set(row.id, row)
  for (const id of deleted) map.delete(id)
  return [...map.values()]
}

/**
 * The paired device and everything it needs to sell offline (GET /bootstrap),
 * cached in IndexedDB and refreshed with `updated_since`.
 */
export const useDevice = defineStore('device', () => {
  const token = ref<string | null>(localStorage.getItem(TOKEN_KEY))
  const data = shallowRef<Bootstrap | null>(null)
  const loaded = ref(false)
  const refreshing = ref(false)
  const lastRefreshAt = ref<string | null>(null)

  const paired = computed(() => !!token.value)
  const tenant = computed(() => data.value?.tenant ?? null)
  const branch = computed(() => data.value?.branch ?? null)
  const device = computed(() => data.value?.device ?? null)
  const rate = computed(() => data.value?.exchange_rate?.usd_to_khr ?? 0)
  const rateSetAt = computed(() => data.value?.exchange_rate?.effective_from ?? null)
  const rounding = computed(() => data.value?.tenant.khr_rounding ?? DEFAULT_ROUNDING)
  const staff = computed(() => (data.value?.staff ?? []).filter((s) => s.active))
  const categories = computed(() => (data.value?.categories ?? []).filter((c) => c.active).sort((a, b) => a.sort - b.sort))
  const products = computed(() => (data.value?.products ?? []).filter((p) => p.active).sort((a, b) => a.sort - b.sort))
  const productById = computed(() => new Map<number, Product>((data.value?.products ?? []).map((p) => [p.id, p])))
  const modifierGroups = computed(() => new Map<number, ModifierGroup>((data.value?.modifier_groups ?? []).map((g) => [g.id, g])))
  const tables = computed(() => (data.value?.tables ?? []).filter((t) => t.active).sort((a, b) => a.sort - b.sort))
  const stock = computed(
    () => new Map<string, StockLevel>((data.value?.stock ?? []).map((s) => [`${s.product_id}:${s.variant_id ?? 0}`, s])),
  )
  const pricing = computed(() => ({
    serviceChargeBp: data.value?.tenant.service_charge_bp ?? 0,
    taxRateBp: data.value?.tenant.tax_rate_bp ?? 0,
    taxInclusive: data.value?.tenant.tax_inclusive ?? true,
    rate: rate.value,
    rounding: rounding.value,
  }))

  function tableName(id: number | null | undefined): string | null {
    if (!id) return null
    return (data.value?.tables ?? []).find((t) => t.id === id)?.name ?? null
  }

  function hasModule(m: Module): boolean {
    return data.value?.tenant.modules.includes(m) ?? false
  }

  async function load(): Promise<void> {
    data.value = (await kvGet<Bootstrap>(BOOTSTRAP_KEY)) ?? null
    lastRefreshAt.value = (await kvGet<string>('bootstrapAt')) ?? null
    loaded.value = true
  }

  async function pair(code: string): Promise<void> {
    const result = await api.pair(code.trim())
    await adopt(result.token)
  }

  /** Device setup by an owner / manager sign-in (ONB-Device) instead of a pairing code. */
  async function setUp(body: { setup_token: string; branch_id: number; type: DeviceType; name: string }): Promise<void> {
    const result = await api.setupDevice(body)
    await adopt(result.token)
  }

  async function adopt(newToken: string): Promise<void> {
    token.value = newToken
    localStorage.setItem(TOKEN_KEY, newToken)
    await refresh(true)
  }

  /** Full download first, then only what changed since the last server_time. */
  async function refresh(full = false): Promise<void> {
    if (!token.value) return
    refreshing.value = true
    try {
      const since = full ? null : (data.value?.server_time ?? null)
      const next = await api.bootstrap(since)
      const prev = data.value
      if (!next.full && prev) {
        const deleted = Array.isArray(next.deleted) ? {} : next.deleted
        data.value = {
          ...next,
          categories: mergeById(prev.categories, next.categories, deleted.categories),
          products: mergeById(prev.products, next.products, deleted.products),
          modifier_groups: mergeById(prev.modifier_groups, next.modifier_groups, deleted.modifier_groups),
          tables: mergeById(prev.tables, next.tables, deleted.tables),
          staff: mergeById(prev.staff, next.staff, deleted.staff),
          stock: next.stock.length ? next.stock : prev.stock,
        }
      } else {
        data.value = next
      }
      lastRefreshAt.value = new Date().toISOString()
      await kvSet(BOOTSTRAP_KEY, data.value)
      await kvSet('bootstrapAt', lastRefreshAt.value)
    } finally {
      refreshing.value = false
    }
  }

  function setStock(levels: StockLevel[]): void {
    if (!data.value) return
    data.value = { ...data.value, stock: levels }
    void kvSet(BOOTSTRAP_KEY, data.value)
  }

  async function forget(): Promise<void> {
    token.value = null
    data.value = null
    localStorage.removeItem(TOKEN_KEY)
    await kvDelete(BOOTSTRAP_KEY)
  }

  return {
    token,
    data,
    loaded,
    refreshing,
    lastRefreshAt,
    paired,
    tenant,
    branch,
    device,
    rate,
    rateSetAt,
    rounding,
    staff,
    categories,
    products,
    productById,
    modifierGroups,
    tables,
    stock,
    pricing,
    hasModule,
    tableName,
    load,
    pair,
    setUp,
    refresh,
    setStock,
    forget,
  }
})
