<script setup lang="ts">
defineProps<{ tone?: 'light' | 'dark' }>()
</script>

<template>
  <span class="inline-block size-4 animate-spin rounded-full border-2"
    :class="tone === 'dark' ? 'border-line-strong border-t-brand-600' : 'border-white/40 border-t-white'" aria-hidden="true" />
</template>
