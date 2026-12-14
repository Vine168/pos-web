<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import Chip from '@/components/ui/Chip.vue'
import Modal from '@/components/ui/Modal.vue'
import TextField from '@/components/ui/TextField.vue'
import { useToast } from '@/stores/toast'

/** Opening the drawer without a sale is logged (who, when, why). */
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const toast = useToast()
const reasons = ['change', 'check', 'other'] as const
const pick = ref<(typeof reasons)[number]>('change')
const other = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

async function open() {
  const reason = pick.value === 'other' ? other.value.trim() : t(`shift.drawerReasons.${pick.value}`)
  if (!reason) return
  busy.value = true
  error.value = null
  try {
    await api.drawerOpen(reason)
    toast.show(t('shift.drawerOpened'), { icon: 'check' })
    emit('close')
  } catch (e) {
    error.value = e instanceof ApiError && e.isNetwork ? t('errors.network') : e instanceof ApiError ? e.firstError() : t('errors.generic')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Modal :title="t('shift.drawerReason')" :width="520" @close="emit('close')">
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap gap-2" role="radiogroup">
        <Chip v-for="r in reasons" :key="r" role="radio" :on="pick === r" @click="pick = r">{{ t(`shift.drawerReasons.${r}`) }}</Chip>
      </div>
      <TextField v-if="pick === 'other'" v-model="other" :label="t('shift.reason')" :maxlength="190" />
      <Banner v-if="error" tone="danger" icon="alert" role="alert">{{ error }}</Banner>
    </div>
    <template #footer>
      <Btn class="flex-1" @click="emit('close')">{{ t('common.cancel') }}</Btn>
      <Btn class="flex-1" variant="primary" :loading="busy" :disabled="pick === 'other' && !other.trim()" @click="open">{{ t('shift.drawerOpen') }}</Btn>
    </template>
  </Modal>
</template>
