<script setup lang="ts">
import { useRouter } from 'vue-router'
import PosRail from '@/components/shell/PosRail.vue'
import TopBar from '@/components/shell/TopBar.vue'
import QrIncomingCard from '@/components/pos/QrIncomingCard.vue'
import PhoneHeader from '@/components/shell/PhoneHeader.vue'
import { useViewport } from '@/composables/useViewport'
import { useQr } from '@/stores/qr'
import { useSession } from '@/stores/session'

/** Tablet frame: 72px rail · 60px top bar · screen. QR order cards float under the top bar. */
const session = useSession()
const qr = useQr()
const router = useRouter()
const { phone } = useViewport()

async function lock() {
  await session.lock()
  await router.replace({ name: 'lock' })
}

async function signOut() {
  await session.signOut()
  await router.replace({ name: 'lock' })
}
</script>

<template>
  <div class="flex h-dvh min-h-0 overflow-hidden bg-bg-app">
    <PosRail v-if="!phone" @lock="lock" />
    <div class="relative flex min-w-0 flex-1 flex-col">
      <PhoneHeader v-if="phone" @lock="lock" />
      <TopBar v-else @lock="lock" @sign-out="signOut" />
      <main class="flex min-h-0 flex-1">
        <RouterView />
      </main>
      <div class="pointer-events-none absolute z-30 flex flex-col gap-2.5 [&>*]:pointer-events-auto" :class="phone ? 'inset-x-3 top-[72px]' : 'top-[72px] right-[404px]'">
        <QrIncomingCard v-for="id in qr.cards" :id="id" :key="id" />
      </div>
    </div>
  </div>
</template>
