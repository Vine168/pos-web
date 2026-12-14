<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Product } from '@/api/types'
import Btn from '@/components/ui/Btn.vue'
import Chip from '@/components/ui/Chip.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import CartPanel from '@/components/sell/CartPanel.vue'
import ModifierSheet, { type LineChoice } from '@/components/sell/ModifierSheet.vue'
import ProductTile from '@/components/sell/ProductTile.vue'
import PhoneSell from '@/components/sell/PhoneSell.vue'
import { useBarcode } from '@/composables/useBarcode'
import { useCatalog } from '@/composables/useCatalog'
import { useViewport } from '@/composables/useViewport'
import { tr } from '@/i18n'
import { useCart, type CartLine } from '@/stores/cart'
import { useCustomerDisplay } from '@/stores/customerDisplay'
import { useDevice } from '@/stores/device'
import { useOrders } from '@/stores/orders'
import { useToast } from '@/stores/toast'

/** POS-Sell: search + scan, category chips, 4-column product grid, 392px cart. */
const { t } = useI18n()
const cart = useCart()
const device = useDevice()
const toast = useToast()
const catalog = useCatalog()
const { phone } = useViewport()
const search = ref<HTMLInputElement>()
const sheet = ref<{ product: Product; line: CartLine | null } | null>(null)
const refreshing = ref(false)
const cfd = useCustomerDisplay()
const orders = useOrders()

// The cart's order was paid or voided elsewhere (or before a crash): start a new one.
watch(
  () => (cart.state.existing ? orders.get(cart.state.id)?.status : null),
  (status) => {
    if (status === 'paid' || status === 'voided' || status === 'refunded') cart.newOrder()
  },
  { immediate: true },
)

// The customer display follows the cart while staff sell (lightly debounced).
let cfdTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => cart.preview,
  (view) => {
    clearTimeout(cfdTimer)
    cfdTimer = setTimeout(() => cfd.order(view), 150)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(cfdTimer))

function pick(p: Product) {
  if (catalog.soldOut(p)) return
  if (catalog.needsOptions(p)) sheet.value = { product: p, line: null }
  else cart.add(p)
}

function edit(line: CartLine) {
  const product = device.productById.get(line.productId)
  if (product && !line.sent) sheet.value = { product, line }
}

function confirm(choice: LineChoice) {
  if (!sheet.value) return
  if (sheet.value.line) cart.replaceLine(sheet.value.line.id, choice)
  else cart.add(sheet.value.product, choice)
  sheet.value = null
}

function scan() {
  search.value?.focus()
  toast.show(t('sell.scanHint'), { icon: 'scan' })
}

useBarcode((code) => {
  const hit = catalog.byBarcode(code)
  if (!hit) {
    toast.show(t('sell.scanNotFound', { code }), { tone: 'warning', icon: 'alert' })
    return
  }
  if (catalog.soldOut(hit.product)) {
    toast.show(`${tr(hit.product.name)} · ${t('sell.soldOut')}`, { tone: 'warning', icon: 'alert' })
    return
  }
  const groups = hit.product.modifier_group_ids.length > 0
  if (groups) sheet.value = { product: hit.product, line: null }
  else cart.add(hit.product, { variantId: hit.variantId })
})

function onSearchEnter() {
  const hit = catalog.byBarcode(catalog.query.value)
  if (hit && !catalog.soldOut(hit.product)) {
    if (hit.product.modifier_group_ids.length) sheet.value = { product: hit.product, line: null }
    else cart.add(hit.product, { variantId: hit.variantId })
    catalog.query.value = ''
  }
}

async function refreshMenu() {
  refreshing.value = true
  try {
    await device.refresh()
  } catch {
    toast.show(t('errors.network'), { tone: 'warning', icon: 'cloud-off' })
  } finally {
    refreshing.value = false
  }
}
</script>

<template>
  <PhoneSell v-if="phone" @pick="pick" @edit="edit" />
  <template v-else>
    <div class="flex min-w-0 flex-1 flex-col gap-3.5 px-5 py-4">
      <div class="flex h-[52px] items-center gap-2.5 rounded-card border border-line-strong bg-bg-surface pr-1.5 pl-4 focus-within:border-brand-600 focus-within:ring-[3px] focus-within:ring-brand-100">
        <Icon name="search" :size="20" class="text-ink-500" />
        <input ref="search" v-model="catalog.query.value" type="search" :aria-label="t('sell.search')" :placeholder="t('sell.search')"
          class="min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none" @keydown.enter="onSearchEnter" />
        <Btn size="sm" icon="scan" class="!h-10" @click="scan">{{ t('sell.scan') }}</Btn>
      </div>

      <div v-if="!catalog.query.value" role="tablist" :aria-label="t('sell.all')" class="flex gap-2 overflow-x-auto pb-0.5">
        <Chip role="tab" :on="catalog.category.value === null" @click="catalog.category.value = null">{{ t('sell.all') }}</Chip>
        <Chip v-for="c in catalog.categories.value" :key="c.id" role="tab" :on="catalog.category.value === c.id" @click="catalog.category.value = c.id">{{ tr(c.name) }}</Chip>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <EmptyState v-if="device.products.length === 0" icon="package" :title="t('sell.noProducts')" :body="t('sell.noProductsHelp')">
          <Btn icon="sync" :loading="refreshing" @click="refreshMenu">{{ t('more.refreshMenu') }}</Btn>
        </EmptyState>
        <EmptyState v-else-if="catalog.products.value.length === 0" icon="search" tone="neutral" :title="t('sell.noMatch', { q: catalog.query.value })" :body="t('sell.noMatchHelp')">
          <Btn @click="catalog.query.value = ''">{{ t('sell.clearSearch') }}</Btn>
        </EmptyState>
        <div v-else class="grid grid-cols-4 gap-3">
          <ProductTile v-for="p in catalog.products.value" :key="p.id" :product="p" :qty="cart.qtyByProduct.get(p.id) ?? 0"
            :usd="catalog.price(p).usd" :khr="catalog.price(p).khr" :sold-out="catalog.soldOut(p)" :left="catalog.lowStock(p)" @pick="pick(p)" />
        </div>
      </div>
    </div>
    <CartPanel @edit="edit" />
  </template>

  <ModifierSheet v-if="sheet" :product="sheet.product" :mode="sheet.line ? 'update' : 'add'"
    :initial="sheet.line ? { variantId: sheet.line.variantId, modifierIds: sheet.line.modifierIds, notes: sheet.line.notes, qty: sheet.line.qty } : null"
    @close="sheet = null" @confirm="confirm" />
</template>
