<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Modal from '@/components/ui/Modal.vue'
import TextField from '@/components/ui/TextField.vue'

/**
 * POS-Customer, reduced: the server has no customer records yet, so the name
 * and phone go on the order note (printed on the receipt and kitchen ticket).
 */
const emit = defineEmits<{ close: []; add: [text: string] }>()
const { t } = useI18n()
const name = ref('')
const phone = ref('')

function add() {
  const text = [name.value.trim(), phone.value.trim()].filter(Boolean).join(' · ')
  if (text) emit('add', text)
}
</script>

<template>
  <Modal :title="t('customer.title')" :subtitle="t('customer.subtitle')" :width="560" @close="emit('close')">
    <form id="customer" class="flex flex-col gap-4" @submit.prevent="add">
      <Banner tone="info">{{ t('customer.unavailable') }}</Banner>
      <TextField v-model="name" :label="t('customer.name')" autocomplete="off" :maxlength="80" />
      <TextField v-model="phone" :label="t('customer.phone')" type="tel" inputmode="tel" autocomplete="off" :maxlength="30" />
    </form>
    <template #footer>
      <Btn class="flex-1" @click="emit('close')">{{ t('common.cancel') }}</Btn>
      <Btn class="flex-1" variant="primary" type="submit" form="customer" :disabled="!name.trim() && !phone.trim()">{{ t('customer.toNote') }}</Btn>
    </template>
  </Modal>
</template>
