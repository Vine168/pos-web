<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import type { Product } from '@/api/types'
import ModifierSheet, { type LineChoice } from '@/components/sell/ModifierSheet.vue'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Chip from '@/components/ui/Chip.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Icon from '@/components/ui/Icon.vue'
import IconBtn from '@/components/ui/IconBtn.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { useCartActions } from '@/composables/useCartActions'
import { useCatalog } from '@/composables/useCatalog'
import { formatKhr, formatUsd } from '@/core/money'
import { tr, trOther } from '@/i18n'
import { useCart } from '@/stores/cart'
import { useDevice } from '@/stores/device'
import { useOrders } from '@/stores/orders'
import { useSync } from '@/stores/sync'

/** Waiter-Phone: add to a table's ticket (or a new one) and send the new items to the kitchen. */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const cart = useCart()
const device = useDevice()
const orders = useOrders()
const sync = useSync()
const catalog = useCatalog()
const actions = useCartActions()
const sheet = ref<Product | null>(null)
const ready = ref(false)

onMounted(async () => {
  const id = String(route.params.id)
  if (cart.state.id !== id) {
    const order = orders.get(id) ?? (await orders.fetch(id).catch(() => null))
    if (!order) {
      void router.replace({ name: 'waiter' })
      return
    }
    cart.loadOrder(order)
  }
  ready.value = true
})

const existing = computed(() => (cart.state.existing ? orders.get(cart.state.id) : null))
const table = computed(() => device.tableName(cart.state.tableId))
const preview = computed(() => cart.preview)
const added = computed(() => preview.value.totalCents - (existing.value?.totalCents ?? 0))

/** Unsent quantity of a product (a simple line the stepper can change). */
function simpleLine(p: Product) {
  return cart.state.lines.find((l) => !l.sent && l.productId === p.id && l.variantId === null && l.modifierIds.length === 0 && !l.notes) ?? null
}
const unsentOf = (p: Product) => cart.state.lines.filter((l) => !l.sent && l.productId === p.id).reduce((a, l) => a + l.qty, 0)

function add(p: Product) {
  if (catalog.soldOut(p)) return
  if (catalog.needsOptions(p)) sheet.value = p
  else cart.add(p)
}
function confirm(choice: LineChoice) {
  if (sheet.value) cart.add(sheet.value, choice)
  sheet.value = null
}
function dec(p: Product) {
  const line = simpleLine(p)
  if (line) cart.setQty(line.id, line.qty - 1)
}

function back() {
  if (!cart.state.existing && cart.unsentCount === 0) cart.newOrder()
  void router.push({ name: 'waiter' })
}
</script>

<template>
  <header class="flex h-16 flex-none items-center gap-2 border-b border-line-default bg-bg-surface px-2">
    <IconBtn icon="chevron-left" :label="t('waiter.backToTables')" @click="back" />
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="truncate text-[17px] font-bold">{{ table ? t('tables.title', { name: table }) : t(`orderType.${cart.state.type}`) }}</span>
      <span class="truncate text-[13px] text-ink-500">
        {{ existing ? t('waiter.addingTo', { number: `#${existing.displayNumber ?? '—'}` }) : t('waiter.newTicket') }}
      </span>
    </div>
    <StatusBadge v-if="!sync.online" status="offline" :label="`${t('status.offline')} · ${sync.waiting}`" size="sm" class="mr-2" />
  </header>

  <div class="flex flex-none flex-col gap-2.5 border-b border-line-default bg-bg-surface px-4 py-2.5">
    <label class="flex h-11 items-center gap-2 rounded-control border border-line-strong px-3 focus-within:border-brand-600">
      <Icon name="search" :size="18" class="text-ink-500" />
      <input v-model="catalog.query.value" type="search" :placeholder="t('waiter.searchMenu')" :aria-label="t('waiter.searchMenu')"
        class="min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none" />
    </label>
    <div v-if="!catalog.query.value" role="tablist" class="flex gap-2 overflow-x-auto">
      <Chip role="tab" :height="40" :on="catalog.category.value === null" @click="catalog.category.value = null">{{ t('sell.all') }}</Chip>
      <Chip v-for="c in catalog.categories.value" :key="c.id" role="tab" :height="40" :on="catalog.category.value === c.id" @click="catalog.category.value = c.id">
        {{ tr(c.name) }}
      </Chip>
    </div>
  </div>

  <div v-if="ready" class="min-h-0 flex-1 overflow-y-auto">
    <EmptyState v-if="catalog.products.value.length === 0" icon="search" tone="neutral" :title="t('sell.noMatch', { q: catalog.query.value })" />
    <div v-for="p in catalog.products.value" :key="p.id" class="flex min-h-[72px] items-center gap-3 border-b border-neutral-soft bg-bg-surface px-4 py-2"
      :class="catalog.soldOut(p) && 'text-ink-500'">
      <div class="flex min-w-0 flex-1 flex-col">
        <span class="truncate font-semibold">{{ tr(p.name) }}</span>
        <span class="km truncate text-[12px] text-ink-500">{{ trOther(p.name) }}</span>
        <span class="num text-[14px] font-semibold">
          {{ formatUsd(catalog.price(p).usd) }} <span class="text-[12px] font-medium text-ink-500">{{ formatKhr(catalog.price(p).khr) }}</span>
        </span>
      </div>
      <span v-if="catalog.soldOut(p)" class="rounded-pill bg-neutral-soft px-2.5 py-1 text-[12px] font-semibold">{{ t('sell.soldOut') }}</span>
      <div v-else-if="unsentOf(p) && simpleLine(p) && !catalog.needsOptions(p)" class="flex h-12 items-center rounded-control border-2 border-brand-600 bg-brand-25">
        <button type="button" :aria-label="t('waiter.removeOne')" class="flex size-12 items-center justify-center text-brand-700" @click="dec(p)"><Icon name="minus" :size="20" /></button>
        <span class="num w-8 text-center text-[17px] font-bold">{{ unsentOf(p) }}</span>
        <button type="button" :aria-label="t('waiter.addOne')" class="flex size-12 items-center justify-center text-brand-700" @click="add(p)"><Icon name="plus" :size="20" /></button>
      </div>
      <div v-else class="relative">
        <Btn icon="plus" class="!size-12 !px-0" :aria-label="t('waiter.add', { name: tr(p.name) })" @click="add(p)" />
        <span v-if="unsentOf(p)" class="num absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white">{{ unsentOf(p) }}</span>
      </div>
    </div>
  </div>

  <div class="flex flex-none flex-col gap-2 border-t border-line-default bg-bg-surface px-4 py-3">
    <Banner v-if="actions.error.value" tone="danger" icon="alert" role="alert">{{ actions.error.value }}</Banner>
    <div class="flex items-center gap-3">
      <div class="flex min-w-0 flex-1 flex-col">
        <span class="font-semibold">{{ t('waiter.notSent', { n: cart.unsentCount }, cart.unsentCount) }}</span>
        <span class="num truncate text-[13px] text-ink-500">{{ t('waiter.newTotal', { added: formatUsd(added), total: formatUsd(preview.totalCents) }) }}</span>
      </div>
      <Btn variant="primary" icon="send" class="!h-14 min-w-[120px]" :disabled="cart.unsentCount === 0" :loading="actions.busy.value === 'send'" @click="actions.sendToKitchen">
        {{ t('waiter.send') }}
      </Btn>
    </div>
  </div>

  <ModifierSheet v-if="sheet" :product="sheet" mode="add" :initial="null" @close="sheet = null" @confirm="confirm" />
</template>
