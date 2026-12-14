<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import IconBtn from './IconBtn.vue'

/**
 * Centred dialog on a scrim (modifier sheet, discount, customer, reject…).
 * Header with title + optional subtitle and a 48px close button; footer slot on grey.
 */
const props = withDefaults(defineProps<{ title?: string; subtitle?: string; width?: number; closable?: boolean; label?: string }>(), {
  width: 640,
  closable: true,
})
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const panel = ref<HTMLElement>()
let previous: Element | null = null

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.closable) emit('close')
}
onMounted(async () => {
  previous = document.activeElement
  document.addEventListener('keydown', onKey)
  await nextTick()
  const focusable = panel.value?.querySelector<HTMLElement>('input, [autofocus], button:not([aria-label])')
  ;(focusable ?? panel.value)?.focus()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  if (previous instanceof HTMLElement) previous.focus()
})
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-40 flex items-center justify-center bg-scrim p-4" @click.self="closable && emit('close')">
      <div ref="panel" role="dialog" aria-modal="true" :aria-label="label ?? title" tabindex="-1"
        class="flex max-h-[calc(100vh-32px)] w-full flex-col overflow-hidden rounded-modal bg-bg-surface shadow-3 outline-none"
        :style="{ maxWidth: `${width}px` }">
        <div v-if="title || $slots.header" class="flex items-start gap-4 border-b border-line-default px-6 pt-5 pb-4">
          <slot name="header">
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="text-[22px] leading-tight font-bold">{{ title }}</span>
              <span v-if="subtitle" class="text-[14px] text-ink-500">{{ subtitle }}</span>
            </div>
          </slot>
          <IconBtn v-if="closable" icon="x" :label="t('common.close')" @click="emit('close')" />
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <slot />
        </div>
        <div v-if="$slots.footer" class="flex items-center gap-4 border-t border-line-default bg-bg-surface2 px-6 py-4">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
