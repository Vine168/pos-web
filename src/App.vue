<script setup lang="ts">
import ToastHost from '@/components/shell/ToastHost.vue'
import ManagerPinDialog from '@/components/pos/ManagerPinDialog.vue'
</script>

<template>
  <RouterView />
  <ToastHost />
  <ManagerPinDialog />
</template>
