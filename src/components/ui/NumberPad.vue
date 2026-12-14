<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Icon from './Icon.vue'
import Kbd from './Kbd.vue'

/** 3×4 number pad. `extra` is the bottom-left key ("." for dollars, "000" for riel, "00"). */
withDefaults(defineProps<{ extra?: string | null; height?: number; fontSize?: number }>(), { extra: null, height: 64, fontSize: 26 })
const emit = defineEmits<{ key: [value: string]; back: []; extra: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="grid grid-cols-3 gap-2">
    <Kbd v-for="d in ['1', '2', '3', '4', '5', '6', '7', '8', '9']" :key="d" :height="height" :style="{ fontSize: `${fontSize}px` }" @click="emit('key', d)">{{ d }}</Kbd>
    <Kbd v-if="extra" :height="height" :style="{ fontSize: `${fontSize}px` }" @click="emit('key', extra)">{{ extra }}</Kbd>
    <slot v-else name="extra"><span /></slot>
    <Kbd :height="height" :style="{ fontSize: `${fontSize}px` }" @click="emit('key', '0')">0</Kbd>
    <Kbd :height="height" :label="t('common.delete')" class="text-ink-700" @click="emit('back')"><Icon name="backspace" :size="26" /></Kbd>
  </div>
</template>
