<script setup lang="ts">
import { computed } from 'vue'
import { encode } from 'uqr'

/** Renders a QR code for real data (KHQR payload, e-receipt link) as crisp SVG squares. */
const props = withDefaults(defineProps<{ value: string; size?: number; label: string }>(), { size: 280 })
const qr = computed(() => encode(props.value, { ecc: 'M', border: 0 }))
const path = computed(() => {
  let d = ''
  qr.value.data.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z` }))
  return d
})
</script>

<template>
  <svg role="img" :aria-label="label" :width="size" :height="size" :viewBox="`0 0 ${qr.size} ${qr.size}`" shape-rendering="crispEdges">
    <path :d="path" fill="currentColor" />
  </svg>
</template>
