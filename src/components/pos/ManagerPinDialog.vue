<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '@/api/client'
import Chip from '@/components/ui/Chip.vue'
import Icon from '@/components/ui/Icon.vue'
import Kbd from '@/components/ui/Kbd.vue'
import PinDots from '@/components/ui/PinDots.vue'
import Spinner from '@/components/ui/Spinner.vue'
import { useApproval } from '@/stores/approval'
import { useDevice } from '@/stores/device'
import { ApprovalNeedsOnline } from '@/stores/orders'
import { usePinEntry } from '@/composables/usePinEntry'

/** POS-States · "Refund / void — manager PIN": 340px card, 56px keys, Cancel bottom-left. */
const approval = useApproval()
const device = useDevice()
const { t } = useI18n()

const managers = computed(() => device.staff.filter((s) => s.role === 'manager'))
const managerId = ref<number | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)

const pin = usePinEntry(async (value) => {
  const req = approval.pending
  if (!req || managerId.value === null) return
  busy.value = true
  error.value = null
  try {
    const result = await req.attempt({ staff_id: managerId.value, pin: value })
    approval.finish(result)
  } catch (e) {
    if (e instanceof ApiError && (e.code === 'MANAGER_APPROVAL_INVALID' || e.code === 'INVALID_PIN')) {
      error.value = t('manager.wrong')
      pin.fail()
    } else if (e instanceof ApiError && e.code === 'STAFF_LOCKED') {
      error.value = t('lock.locked')
      pin.fail()
    } else if (e instanceof ApprovalNeedsOnline || (e instanceof ApiError && e.isNetwork)) {
      error.value = t('manager.needsOnline')
      pin.fail()
    } else {
      approval.fail(e)
    }
  } finally {
    busy.value = false
  }
})

function onKey(e: KeyboardEvent) {
  if (!approval.pending) return
  if (e.key === 'Escape') approval.cancel()
  else if (managerId.value !== null && !busy.value) pin.onKeydown(e)
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

watch(
  () => approval.pending,
  (req) => {
    if (!req) return
    pin.clear()
    error.value = null
    managerId.value = managers.value.length === 1 ? managers.value[0]!.id : null
  },
)
</script>

<template>
  <Teleport to="body">
    <div v-if="approval.pending" class="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4">
      <div role="dialog" aria-modal="true" :aria-label="t('manager.title')" tabindex="-1"
        class="flex w-[340px] max-w-full flex-col gap-3 rounded-modal bg-bg-surface p-5 shadow-3 outline-none">
        <div class="flex flex-col gap-0.5">
          <span class="text-[18px] font-bold">{{ t('manager.title') }}</span>
          <span class="num text-[13px] text-ink-500">{{ approval.pending.context }}</span>
        </div>
        <div v-if="managers.length > 1" class="flex flex-col gap-2">
          <span class="text-[13px] font-semibold">{{ t('manager.pickManager') }}</span>
          <div class="flex flex-wrap gap-2" role="radiogroup">
            <Chip v-for="m in managers" :key="m.id" role="radio" :on="managerId === m.id" :height="44" @click="managerId = m.id; pin.clear()">{{ m.name }}</Chip>
          </div>
        </div>
        <div class="flex justify-center py-1">
          <Spinner v-if="busy" tone="dark" />
          <PinDots v-else :filled="pin.value.value.length" :length="Math.max(4, pin.value.value.length)" :size="14" :shake="pin.shake.value" />
        </div>
        <span v-if="error" role="alert" class="flex items-center justify-center gap-1.5 text-[13px] font-medium text-danger-text"><Icon name="alert" :size="14" />{{ error }}</span>
        <span v-else-if="managers.length === 0" role="alert" class="text-center text-[13px] text-danger-text">{{ t('manager.required') }}</span>
        <div class="grid grid-cols-3 gap-2" :class="(managerId === null || busy) && 'pointer-events-none opacity-50'">
          <Kbd v-for="d in ['1', '2', '3', '4', '5', '6', '7', '8', '9']" :key="d" :height="56" class="text-[22px]" @click="pin.press(d)">{{ d }}</Kbd>
          <Kbd :height="56" class="pointer-events-auto text-[15px] opacity-100" @click="approval.cancel()">{{ t('common.cancel') }}</Kbd>
          <Kbd :height="56" class="text-[22px]" @click="pin.press('0')">0</Kbd>
          <Kbd :height="56" :label="t('common.delete')" @click="pin.back()"><Icon name="backspace" :size="24" /></Kbd>
        </div>
        <span v-if="approval.pending.hint" class="text-center text-[12px] text-ink-500">{{ approval.pending.hint }}</span>
      </div>
    </div>
  </Teleport>
</template>
