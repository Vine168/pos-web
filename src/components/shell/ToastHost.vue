<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import { useToast } from '@/stores/toast'

/** Bottom-centre toast (undo, saved, offline). Errors that block a sale are inline banners instead. */
const toast = useToast()
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4" aria-live="polite">
    <Transition enter-from-class="translate-y-4 opacity-0" leave-to-class="translate-y-4 opacity-0"
      enter-active-class="transition duration-200" leave-active-class="transition duration-150">
      <div v-if="toast.current" :key="toast.current.id" role="status"
        class="pointer-events-auto flex min-h-12 max-w-[560px] items-center gap-3 rounded-card py-2 pr-2 pl-4 text-[15px] font-medium text-white shadow-3"
        :class="{ dark: 'bg-ink-900', danger: 'bg-danger-fill', warning: 'bg-warning-deep' }[toast.current.tone]">
        <Icon v-if="toast.current.icon" :name="toast.current.icon" :size="18" />
        <span class="flex-1 py-1.5">{{ toast.current.message }}</span>
        <button v-if="toast.current.action" type="button"
          class="h-10 rounded-control px-3.5 font-semibold text-brand-300 hover:bg-white/10"
          @click="toast.current.action.run(); toast.dismiss()">{{ toast.current.action.label }}</button>
      </div>
    </Transition>
  </div>
</template>
