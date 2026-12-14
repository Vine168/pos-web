<script setup lang="ts">
import { computed } from 'vue'
import { icons, type IconName } from './icons'

const props = withDefaults(defineProps<{ name: IconName; size?: number; strokeWidth?: number }>(), {
  size: 20,
  strokeWidth: 2,
})
const body = computed(() => icons[props.name])
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- static icon markup from the design boards -->
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" :stroke-width="strokeWidth" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="flex-none" v-html="body" />
</template>
