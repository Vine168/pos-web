<script setup lang="ts">
import Btn from './Btn.vue'

/** Destructive confirm: names the object, safe option on the left. */
defineProps<{ title: string; body?: string; confirm: string; cancel: string; danger?: boolean; loading?: boolean }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4" @click.self="emit('cancel')">
      <div role="alertdialog" aria-modal="true" :aria-label="title" class="flex w-[420px] max-w-full flex-col gap-3.5 rounded-modal bg-bg-surface p-6 shadow-3">
        <span class="text-h2">{{ title }}</span>
        <span v-if="body" class="text-body text-ink-700">{{ body }}</span>
        <slot />
        <div class="flex gap-2.5">
          <Btn class="flex-1" @click="emit('cancel')">{{ cancel }}</Btn>
          <Btn class="flex-1" :variant="danger ? 'danger' : 'primary'" :loading="loading" @click="emit('confirm')">{{ confirm }}</Btn>
        </div>
      </div>
    </div>
  </Teleport>
</template>
