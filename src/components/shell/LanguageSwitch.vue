<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Segmented from '@/components/ui/Segmented.vue'
import { currentLocale, setLocale, type Locale } from '@/i18n'
import { computed } from 'vue'

/** ខ្មែរ / English. Each label is written in its own language. */
const { t } = useI18n()
const model = computed<Locale>({ get: () => currentLocale(), set: (v) => setLocale(v) })
</script>

<template>
  <Segmented v-model="model" :label="t('common.language')" :options="[{ value: 'km', label: 'ខ្មែរ' }, { value: 'en', label: 'English' }]" class="w-[200px]" />
</template>
