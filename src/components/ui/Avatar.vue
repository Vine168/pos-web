<script setup lang="ts">
withDefaults(defineProps<{ name: string; size?: number; strong?: boolean }>(), { size: 28 })
</script>

<template>
  <span class="flex flex-none items-center justify-center rounded-full font-bold" aria-hidden="true"
    :class="strong ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-700'"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.42)}px` }">{{ name.trim().charAt(0).toUpperCase() }}</span>
</template>
