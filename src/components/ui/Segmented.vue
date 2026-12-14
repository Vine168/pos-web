<script setup lang="ts" generic="T extends string | number">
/** Segmented control (2–4 options). */
withDefaults(defineProps<{ options: { value: T; label: string }[]; height?: number; label?: string }>(), { height: 38 })
const model = defineModel<T>({ required: true })
</script>

<template>
  <div role="tablist" :aria-label="label" class="flex gap-[3px] rounded-control bg-neutral-soft p-[3px]">
    <button v-for="o in options" :key="o.value" type="button" role="tab" :aria-selected="model === o.value"
      class="flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 text-[14px] font-semibold whitespace-nowrap"
      :class="model === o.value ? 'bg-bg-surface text-ink-900 shadow-1' : 'bg-transparent text-ink-700'"
      :style="{ height: `${height}px` }" @click="model = o.value">
      <slot name="option" :option="o">{{ o.label }}</slot>
    </button>
  </div>
</template>
