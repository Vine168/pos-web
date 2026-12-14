<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '@/api/client'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Modal from '@/components/ui/Modal.vue'
import Segmented from '@/components/ui/Segmented.vue'
import TextField from '@/components/ui/TextField.vue'
import MoneyField from './MoneyField.vue'
import { useShift } from '@/stores/shift'
import { useToast } from '@/stores/toast'

/** Cash in / paid out during the shift (works offline, synced like a sale). */
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const shift = useShift()
const toast = useToast()

const type = ref<'in' | 'out'>('out')
const usd = ref(0)
const khr = ref(0)
const reason = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

async function record() {
  if (!usd.value && !khr.value) return
  if (!reason.value.trim()) {
    error.value = t('shift.reasonRequired')
    return
  }
  busy.value = true
  error.value = null
  try {
    await shift.cashMovement(type.value, usd.value, khr.value, reason.value.trim())
    toast.show(t('shift.movementSaved'), { icon: 'check' })
    emit('close')
  } catch (e) {
    error.value = e instanceof ApiError ? e.firstError() : t('errors.generic')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Modal :title="t('shift.cashMovement')" :width="560" @close="emit('close')">
    <form id="movement" class="flex flex-col gap-4" @submit.prevent="record">
      <Segmented v-model="type" :height="44" :options="[{ value: 'out', label: t('shift.movementOut') }, { value: 'in', label: t('shift.movementIn') }]" />
      <div class="grid grid-cols-2 gap-3">
        <MoneyField v-model="usd" currency="usd" :label="t('shift.amountUsd')" :height="56" />
        <MoneyField v-model="khr" currency="khr" :label="t('shift.amountKhr')" :height="56" />
      </div>
      <TextField v-model="reason" :label="t('shift.reason')" :error="error === t('shift.reasonRequired') ? error : null" :maxlength="190" />
      <Banner v-if="error && error !== t('shift.reasonRequired')" tone="danger" icon="alert" role="alert">{{ error }}</Banner>
    </form>
    <template #footer>
      <Btn class="flex-1" @click="emit('close')">{{ t('common.cancel') }}</Btn>
      <Btn class="flex-1" variant="primary" type="submit" form="movement" :loading="busy" :disabled="!usd && !khr">{{ t('shift.record') }}</Btn>
    </template>
  </Modal>
</template>
