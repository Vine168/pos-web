<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Btn from '@/components/ui/Btn.vue'
import Modal from '@/components/ui/Modal.vue'

/** Order note (kitchen and receipt). */
const props = defineProps<{ value: string | null }>()
const emit = defineEmits<{ close: []; save: [value: string | null] }>()
const { t } = useI18n()
const text = ref(props.value ?? '')
</script>

<template>
  <Modal :title="t('sell.orderNote')" :width="560" @close="emit('close')">
    <textarea v-model="text" rows="4" maxlength="500" :aria-label="t('sell.orderNote')" :placeholder="t('sell.orderNotePlaceholder')"
      class="w-full rounded-control border border-line-strong p-3.5 text-[16px] outline-none focus:border-brand-600 focus:ring-[3px] focus:ring-brand-100" />
    <template #footer>
      <Btn class="flex-1" @click="emit('close')">{{ t('common.cancel') }}</Btn>
      <Btn class="flex-1" variant="primary" @click="emit('save', text.trim() || null)">{{ t('common.save') }}</Btn>
    </template>
  </Modal>
</template>
