import { computed, ref } from 'vue'
import type { Product } from '@/api/types'
import { toRiel } from '@/core/money'
import { tr } from '@/i18n'
import { useDevice } from '@/stores/device'

/** Search + category filter over the cached menu, and a product's price in both currencies. */
export function useCatalog() {
  const device = useDevice()
  const query = ref('')
  const category = ref<number | null>(null)

  const categories = computed(() => {
    const used = new Set(device.products.map((p) => p.category_id))
    return device.categories.filter((c) => used.has(c.id))
  })

  const products = computed(() => {
    const q = query.value.trim().toLowerCase()
    return device.products.filter((p) => {
      if (q) {
        const hay = [p.name.en, p.name.km, p.name.zh, p.sku, p.barcode, ...p.variants.map((v) => v.barcode)]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      }
      return category.value === null || p.category_id === category.value
    })
  })

  function price(p: Product): { usd: number; khr: number } {
    return { usd: p.price_usd_cents, khr: p.price_khr ?? toRiel(p.price_usd_cents, device.rate, device.rounding) }
  }

  function soldOut(p: Product): boolean {
    return p.sold_out || !p.available
  }

  /** Units left when stock is tracked and low (shown on the tile). */
  function lowStock(p: Product): number | null {
    if (!p.track_stock) return null
    const level = device.stock.get(`${p.id}:0`)
    return level?.low ? Math.max(0, Math.floor(level.qty)) : null
  }

  function needsOptions(p: Product): boolean {
    return p.variants.some((v) => v.active) || p.modifier_group_ids.length > 0
  }

  function byBarcode(code: string): { product: Product; variantId: number | null } | null {
    const c = code.trim()
    for (const p of device.products) {
      if (p.barcode === c || p.sku === c) return { product: p, variantId: null }
      const v = p.variants.find((x) => x.barcode === c || x.sku === c)
      if (v) return { product: p, variantId: v.id }
    }
    return null
  }

  return { query, category, categories, products, price, soldOut, lowStock, needsOptions, byBarcode, name: (p: Product) => tr(p.name) }
}
