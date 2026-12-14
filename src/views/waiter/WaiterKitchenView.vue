<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { KitchenTicket } from '@/api/types'
import ConnectionPill from '@/components/shell/ConnectionPill.vue'
import Banner from '@/components/ui/Banner.vue'
import Btn from '@/components/ui/Btn.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SourceLabel from '@/components/ui/SourceLabel.vue'
import { tr } from '@/i18n'
import { bus } from '@/realtime/bus'
import { useToast } from '@/stores/toast'

/** Waiter phone · Kitchen: what the kitchen marked ready, by table; tap Served when it reaches the guests. */
const { t } = useI18n()
const toast = useToast()
const tickets = ref<KitchenTicket[]>([])
const failed = ref(false)
const busy = ref<string | null>(null)
let timer: ReturnType<typeof setInterval> | undefined

async function load() {
  try {
    tickets.value = await api.kitchenTickets()
    failed.value = false
  } catch {
    failed.value = true
  }
}

const off = bus.on('kitchen.updated', () => void load())
onMounted(() => {
  void load()
  timer = setInterval(load, 20_000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  off()
})

const ready = computed(() =>
  tickets.value
    .map((tk) => ({ ...tk, items: tk.items.filter((i) => i.kitchen_status === 'ready') }))
    .filter((tk) => tk.items.length > 0),
)

async function served(tk: KitchenTicket) {
  busy.value = tk.order_id
  try {
    await api.kitchenStatus(tk.items.map((i) => i.id), 'served')
    await load()
  } catch (e) {
    toast.show(e instanceof ApiError ? e.firstError() : t('errors.generic'), { tone: 'danger', icon: 'alert' })
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <header class="flex h-14 flex-none items-center justify-between gap-3 border-b border-line-default bg-bg-surface px-4">
    <span class="text-[20px] font-bold">{{ t('waiter.ready') }}</span>
    <ConnectionPill />
  </header>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
    <Banner v-if="failed" tone="warning" icon="cloud-off">{{ t('waiter.kitchenOffline') }}</Banner>
    <EmptyState v-if="ready.length === 0" icon="check-circle" tone="neutral" :title="t('waiter.nothingReady')" />
    <div v-for="tk in ready" :key="tk.order_id" class="flex flex-col gap-2 rounded-card border-2 border-success-fill bg-bg-surface p-3.5">
      <div class="flex items-center justify-between gap-2">
        <span class="flex items-center gap-2">
          <span class="text-[17px] font-bold">{{ tk.table ? t('sell.table', { name: tk.table.name }) : t(`orderType.${tk.type}`) }}</span>
          <SourceLabel :source="tk.source" :detail="tk.display_number" />
        </span>
      </div>
      <div v-for="i in tk.items" :key="i.id" class="flex gap-2 text-[15px]">
        <span class="num w-7 font-bold">{{ i.qty }}×</span>
        <span class="flex min-w-0 flex-1 flex-col">
          <span class="font-semibold">{{ tr(i.name) }}</span>
          <span v-if="i.variant_name || i.modifiers.length || i.notes" class="text-[13px] text-ink-500">
            {{ [i.variant_name ? tr(i.variant_name) : null, ...i.modifiers.map((m) => tr(m.name)), i.notes].filter(Boolean).join(' · ') }}
          </span>
        </span>
      </div>
      <Btn variant="success" icon="check" class="!h-14" :loading="busy === tk.order_id" @click="served(tk)">{{ t('waiter.markServed') }}</Btn>
    </div>
  </div>
</template>
