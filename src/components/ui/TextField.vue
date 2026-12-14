<script setup lang="ts">
import { useId } from 'vue'
import Icon from './Icon.vue'

/** Label + input + help/error. Validate on blur and submit, never while typing. */
withDefaults(
  defineProps<{ label?: string; help?: string; error?: string | null; placeholder?: string; type?: string; inputmode?: 'text' | 'numeric' | 'decimal' | 'tel'; autocomplete?: string; maxlength?: number; height?: number }>(),
  { type: 'text', height: 48 },
)
const model = defineModel<string>({ default: '' })
const id = useId()
</script>

<template>
  <label class="flex flex-col gap-1.5" :for="id">
    <span v-if="label" class="text-[14px] font-semibold text-ink-900">{{ label }}</span>
    <input :id="id" v-model="model" :type="type" :placeholder="placeholder" :inputmode="inputmode" :autocomplete="autocomplete" :maxlength="maxlength"
      :aria-invalid="error ? true : undefined"
      class="w-full rounded-control border bg-bg-surface px-3.5 text-[16px] text-ink-900 outline-none focus:border-brand-600 focus:ring-[3px] focus:ring-brand-100"
      :class="error ? 'border-danger-fill' : 'border-line-strong'" :style="{ height: `${height}px` }" />
    <span v-if="error" role="alert" class="flex items-center gap-1.5 text-[13px] text-danger-text"><Icon name="alert" :size="14" />{{ error }}</span>
    <span v-else-if="help" class="text-[13px] text-ink-500">{{ help }}</span>
  </label>
</template>
