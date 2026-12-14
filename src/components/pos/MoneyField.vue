<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import { parseKhrInput, parseUsdInput } from '@/core/money'

/** Big currency field (POS-OpenShift): grey `$` / `៛` prefix, 64px, tabular digits. Value in cents / riel. */
const props = withDefaults(defineProps<{ currency: 'usd' | 'khr'; label: string; height?: number; error?: boolean }>(), { height: 64 })
const model = defineModel<number>({ required: true })
const id = useId()

function show(v: number): string {
  if (!v) return ''
  if (props.currency === 'khr') return new Intl.NumberFormat('en-US').format(v)
  return (v / 100).toFixed(2)
}

const text = ref(show(model.value))
watch(model, (v) => {
  const parsed = props.currency === 'usd' ? parseUsdInput(text.value) : parseKhrInput(text.value)
  if (parsed !== v) text.value = show(v)
})

function onInput(e: Event) {
  const raw = (e.target as HTMLInputElement).value
  text.value = raw
  if (raw.trim() === '') {
    model.value = 0
    return
  }
  const parsed = props.currency === 'usd' ? parseUsdInput(raw) : parseKhrInput(raw)
  if (parsed !== null && parsed >= 0) model.value = parsed
}

function onBlur() {
  text.value = show(model.value)
}
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="id" class="text-[14px] font-semibold">{{ label }}</label>
    <div class="group flex overflow-hidden rounded-card border bg-bg-surface focus-within:border-2 focus-within:border-brand-600 focus-within:ring-[3px] focus-within:ring-brand-100"
      :class="error ? 'border-2 border-danger-fill' : 'border-line-strong'" :style="{ height: `${height}px` }">
      <span class="flex items-center bg-bg-surface2 px-4 text-[20px] font-bold" aria-hidden="true">{{ currency === 'usd' ? '$' : '៛' }}</span>
      <input :id="id" :value="text" class="num min-w-0 flex-1 border-0 bg-transparent px-3.5 text-[26px] font-bold outline-none"
        :inputmode="currency === 'usd' ? 'decimal' : 'numeric'" autocomplete="off" placeholder="0" @input="onInput" @blur="onBlur" />
    </div>
  </div>
</template>
