<script setup lang="ts">
/** Phone bottom sheet: drag handle, max 90% height. */
defineProps<{ label: string }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-40 flex flex-col justify-end bg-scrim" @click.self="emit('close')">
      <div role="dialog" aria-modal="true" :aria-label="label"
        class="flex max-h-[90vh] flex-col gap-2.5 overflow-y-auto rounded-t-[18px] bg-bg-surface px-4 pt-2.5 pb-5 shadow-3">
        <button type="button" class="h-4 self-center" :aria-label="label" @click="emit('close')">
          <span class="block h-1 w-10 rounded-full bg-line-strong" />
        </button>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
