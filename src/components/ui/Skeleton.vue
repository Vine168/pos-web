<script setup lang="ts">
/** Loading placeholder: matches the final layout, no spinners on lists. */
withDefaults(defineProps<{ width?: string; height?: number; light?: boolean }>(), { width: '100%', height: 12 })
</script>

<template>
  <span class="block rounded-[4px]" :class="light ? 'bg-neutral-soft' : 'bg-line-default'" :style="{ width, height: `${height}px` }" />
</template>
