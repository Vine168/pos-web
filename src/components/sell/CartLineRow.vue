<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Badge from '@/components/ui/Badge.vue'
import Icon from '@/components/ui/Icon.vue'
import QtyStepper from '@/components/ui/QtyStepper.vue'
import { formatUsd } from '@/core/money'
import { tr } from '@/i18n'
import type { OrderLineView } from '@/stores/orders'

/** POS-Sell cart line: name, options, unit price; total and a 40px stepper on the right. */
const props = defineProps<{ line: OrderLineView; sent: boolean }>()
const emit = defineEmits<{ edit: []; qty: [qty: number] }>()
const { t } = useI18n()
const meta = () => [props.line.variantName ? tr(props.line.variantName) : null, ...props.line.modifiers.map((m) => tr(m))].filter(Boolean).join(' · ')
</script>

<template>
  <div class="flex items-start gap-2.5 border-b border-neutral-soft py-3">
    <button type="button" class="flex min-w-0 flex-1 flex-col gap-0.5 text-left" :disabled="sent" @click="emit('edit')">
      <span class="flex items-center gap-2 text-[15px] leading-normal font-semibold">
        <span class="min-w-0">{{ tr(line.name) }}</span>
        <Badge v-if="sent" tone="info" icon="flame" size="sm">{{ t('sell.sentLine') }}</Badge>
      </span>
      <span v-if="meta()" class="text-[13px] text-ink-500">{{ meta() }}</span>
      <span v-if="line.notes" class="flex items-center gap-1 text-[13px] text-ink-500"><Icon name="note" :size="14" />{{ line.notes }}</span>
      <span class="num text-[13px] text-ink-500">{{ formatUsd(line.unitCents) }} {{ t('common.each') }}</span>
    </button>
    <div class="flex flex-col items-end gap-1.5">
      <span class="num text-[15px] font-semibold">{{ formatUsd(line.totalCents) }}</span>
      <QtyStepper :qty="line.qty" :height="40" :decrease-label="`${t('common.decrease')} ${tr(line.name)}`" :increase-label="`${t('common.increase')} ${tr(line.name)}`"
        @dec="emit('qty', line.qty - 1)" @inc="emit('qty', line.qty + 1)" />
    </div>
  </div>
</template>
