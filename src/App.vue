<script setup lang="ts">
import ToastHost from '@/components/shell/ToastHost.vue'
import ManagerPinDialog from '@/components/pos/ManagerPinDialog.vue'
import PrintHost from '@/components/print/PrintHost.vue'
</script>

<template>
  <RouterView />
  <ToastHost />
  <ManagerPinDialog />
  <PrintHost />
</template>
