<script setup lang="ts">
withDefaults(defineProps<{ filled: number; length?: number; size?: number; shake?: boolean }>(), { length: 4, size: 18 })
</script>

<template>
  <div class="flex justify-center gap-[18px]" :class="shake && 'animate-shake'" role="img" :aria-label="`${filled}/${length}`">
    <span v-for="i in length" :key="i" class="rounded-full"
      :class="i <= filled ? 'bg-ink-900' : 'border-2 border-line-strong'" :style="{ width: `${size}px`, height: `${size}px` }" />
  </div>
</template>
