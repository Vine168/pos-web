<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ModifierGroup, Product } from '@/api/types'
import Badge from '@/components/ui/Badge.vue'
import Btn from '@/components/ui/Btn.vue'
import Icon from '@/components/ui/Icon.vue'
import Modal from '@/components/ui/Modal.vue'
import QtyStepper from '@/components/ui/QtyStepper.vue'
import { formatKhr, formatUsd, toRiel } from '@/core/money'
import { tr, trOther } from '@/i18n'
import { useDevice } from '@/stores/device'

export interface LineChoice {
  variantId: number | null
  modifierIds: number[]
  notes: string | null
  qty: number
}

/** POS-Modifiers: 760px sheet. Size (variants) + modifier groups as 52px chips, note, qty, Add. */
const props = defineProps<{ product: Product; initial?: LineChoice | null; mode?: 'add' | 'update' }>()
const emit = defineEmits<{ close: []; confirm: [choice: LineChoice] }>()
const { t } = useI18n()
const device = useDevice()

const variants = computed(() => props.product.variants.filter((v) => v.active).sort((a, b) => a.sort - b.sort))
// In the item's own order (BO-Product-Edit "Shown in this order on the POS sheet").
const groups = computed<ModifierGroup[]>(() =>
  props.product.modifier_group_ids
    .map((id) => device.modifierGroups.get(id))
    .filter((g): g is ModifierGroup => !!g && g.modifiers.some((m) => m.active)),
)
/** The shop's default options, picked already on a new line (up to each group's limit). */
const defaultsOf = (g: ModifierGroup) => {
  const all = g.modifiers.filter((m) => m.active && m.is_default)
  return g.max_select > 0 ? all.slice(0, g.max_select) : all
}

const variantId = ref<number | null>(props.initial?.variantId ?? variants.value[0]?.id ?? null)
const picked = ref<Set<number>>(new Set(props.initial?.modifierIds ?? groups.value.flatMap((g) => defaultsOf(g).map((m) => m.id))))
const notes = ref(props.initial?.notes ?? '')
const qty = ref(props.initial?.qty ?? 1)
const tried = ref(false)

const minOf = (g: ModifierGroup) => Math.max(g.min_select, g.required ? 1 : 0)
const countIn = (g: ModifierGroup) => g.modifiers.filter((m) => picked.value.has(m.id)).length
const rule = (g: ModifierGroup) => {
  const base = pickRule(g)
  const defaults = defaultsOf(g)
  return defaults.length ? `${base} · ${t('modifiers.shopDefault', { name: defaults.map((m) => tr(m.name)).join(', ') })}` : base
}
const pickRule = (g: ModifierGroup) => {
  const min = minOf(g)
  const max = g.max_select
  if (max === 1) return t('modifiers.pickOne')
  if (min > 0 && max > 0) return min === max ? t('modifiers.pickBetween', { min, max }) : t('modifiers.pickBetween', { min, max })
  if (min > 0) return t('modifiers.pickAtLeast', { n: min })
  return max > 0 ? t('modifiers.pickUpTo', { n: max }) : ''
}
const missing = computed(() => groups.value.filter((g) => countIn(g) < minOf(g)).map((g) => g.id))

function toggle(g: ModifierGroup, id: number) {
  const next = new Set(picked.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    if (g.max_select === 1) g.modifiers.forEach((m) => next.delete(m.id))
    else if (g.max_select > 0 && countIn(g) >= g.max_select) return
    next.add(id)
  }
  picked.value = next
}

const unitCents = computed(() => {
  const v = variants.value.find((x) => x.id === variantId.value)
  const mods = groups.value.flatMap((g) => g.modifiers).filter((m) => picked.value.has(m.id))
  return props.product.price_usd_cents + (v?.price_delta_usd_cents ?? 0) + mods.reduce((a, m) => a + m.price_usd_cents, 0)
})
const totalCents = computed(() => unitCents.value * qty.value)
const minPrice = computed(() => props.product.price_usd_cents + Math.min(0, ...variants.value.map((v) => v.price_delta_usd_cents)))
/** First size shows its price; the others show the difference ("+$0.50"). */
function variantPrice(id: number): string {
  const first = variants.value[0]!
  const v = variants.value.find((x) => x.id === id)!
  if (v.id === first.id) return formatUsd(props.product.price_usd_cents + v.price_delta_usd_cents)
  const diff = v.price_delta_usd_cents - first.price_delta_usd_cents
  return `${diff >= 0 ? '+' : ''}${formatUsd(diff)}`
}
const cols = (n: number) => ({ gridTemplateColumns: `repeat(${n <= 5 ? Math.max(n, 2) : 4}, minmax(0, 1fr))` })

function confirm() {
  tried.value = true
  if (missing.value.length) return
  emit('confirm', { variantId: variantId.value, modifierIds: [...picked.value], notes: notes.value.trim() || null, qty: qty.value })
}
</script>

<template>
  <Modal :width="760" :label="tr(product.name)" @close="emit('close')">
    <template #header>
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="text-[22px] leading-tight font-bold">{{ tr(product.name) }}</span>
        <span v-if="trOther(product.name)" class="km text-[15px] text-ink-500">{{ trOther(product.name) }}</span>
      </div>
      <span class="num pt-1 text-[18px] font-semibold">{{ variants.length > 1 ? t('modifiers.from', { price: formatUsd(minPrice) }) : formatUsd(product.price_usd_cents) }}</span>
    </template>

    <div class="flex flex-col gap-[22px]">
      <fieldset v-if="variants.length" class="m-0 flex flex-col gap-2.5 border-0 p-0">
        <legend class="mb-2.5 flex w-full items-center justify-between p-0">
          <span class="flex items-center gap-2 text-[17px] font-semibold">{{ t('modifiers.size') }} <Badge tone="warning" size="sm">{{ t('common.required') }}</Badge></span>
          <span class="text-[13px] text-ink-500">{{ t('modifiers.pickOne') }}</span>
        </legend>
        <div class="grid gap-2" :style="cols(variants.length)" role="radiogroup">
          <button v-for="v in variants" :key="v.id" type="button" role="radio" :aria-checked="variantId === v.id"
            class="flex h-[52px] items-center justify-between gap-2 rounded-control px-[18px] text-title"
            :class="variantId === v.id ? 'border-2 border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border border-line-strong bg-bg-surface font-medium'"
            @click="variantId = v.id">
            <span class="flex items-center gap-1.5"><Icon v-if="variantId === v.id" name="check" :size="16" />{{ tr(v.name) }}</span>
            <span class="num font-medium">{{ variantPrice(v.id) }}</span>
          </button>
        </div>
      </fieldset>

      <fieldset v-for="g in groups" :key="g.id" class="m-0 flex flex-col gap-2.5 border-0 p-0">
        <legend class="mb-2.5 flex w-full items-center justify-between p-0">
          <span class="flex items-center gap-2 text-[17px] font-semibold">
            {{ tr(g.name) }}
            <Badge :tone="minOf(g) > 0 ? 'warning' : 'neutral'" size="sm">{{ minOf(g) > 0 ? t('common.required') : t('common.optional') }}</Badge>
          </span>
          <span class="text-[13px]" :class="tried && missing.includes(g.id) ? 'font-semibold text-danger-text' : 'text-ink-500'">{{ rule(g) }}</span>
        </legend>
        <div class="grid gap-2" :style="cols(g.modifiers.filter((m) => m.active).length)">
          <button v-for="m in g.modifiers.filter((x) => x.active).sort((a, b) => a.sort - b.sort)" :key="m.id" type="button" :aria-pressed="picked.has(m.id)"
            class="flex h-[52px] items-center gap-2 rounded-control px-3.5 text-title"
            :class="[picked.has(m.id) ? 'border-2 border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border border-line-strong bg-bg-surface font-medium',
              m.price_usd_cents ? 'justify-between' : 'justify-center']"
            @click="toggle(g, m.id)">
            <span class="flex min-w-0 items-center gap-1.5"><Icon v-if="picked.has(m.id)" name="check" :size="16" /><span class="truncate">{{ tr(m.name) }}</span></span>
            <span v-if="m.price_usd_cents" class="num font-medium">+{{ formatUsd(m.price_usd_cents) }}</span>
          </button>
        </div>
      </fieldset>

      <label class="flex h-12 items-center gap-2.5 rounded-control border border-line-strong px-3.5 focus-within:border-brand-600 focus-within:ring-[3px] focus-within:ring-brand-100">
        <Icon name="note" :size="18" class="text-ink-500" />
        <input v-model="notes" :placeholder="t('modifiers.note')" maxlength="190" class="min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none" />
      </label>
    </div>

    <template #footer>
      <QtyStepper :qty="qty" :height="64" :min="1" @dec="qty = Math.max(1, qty - 1)" @inc="qty = Math.min(999, qty + 1)" />
      <Btn variant="primary" size="lg" class="num flex-1 !justify-between" @click="confirm">
        <span>{{ mode === 'update' ? t('modifiers.update') : t('modifiers.add') }}</span>
        <span class="flex items-baseline gap-2.5">{{ formatUsd(totalCents) }}<span class="text-[16px] font-medium opacity-85">{{ formatKhr(toRiel(totalCents, device.rate, device.rounding)) }}</span></span>
      </Btn>
    </template>
  </Modal>
</template>
