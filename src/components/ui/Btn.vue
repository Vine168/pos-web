<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import Icon from './Icon.vue'
import Spinner from './Spinner.vue'
import type { IconName } from './icons'

/** DS-Components buttons. POS sizes: md 48 · lg 64 · xl 72 (Charge / Done / Pay); sm 36 for back office style. */
const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-soft' | 'success'
    size?: 'sm' | 'md' | 'lg' | 'xl'
    icon?: IconName
    iconRight?: IconName
    loading?: boolean
    disabled?: boolean
    block?: boolean
    to?: RouteLocationRaw
    type?: 'button' | 'submit'
  }>(),
  { variant: 'secondary', size: 'md', type: 'button' },
)

const classes = computed(() => [
  'inline-flex items-center justify-center gap-2 border font-semibold whitespace-nowrap select-none no-underline transition-colors',
  {
    sm: 'h-9 px-3 text-[14px] rounded-sm',
    md: 'h-12 px-5 text-title rounded-control',
    lg: 'h-16 px-6 text-[20px] rounded-card',
    xl: 'h-pos-primary px-6 text-[22px] rounded-card',
  }[props.size],
  props.block && 'w-full',
  props.disabled
    ? 'bg-line-default text-ink-500 border-transparent cursor-not-allowed'
    : {
        primary: 'bg-brand-600 text-white border-transparent hover:bg-brand-hover hover:text-white active:bg-brand-pressed',
        secondary: 'bg-bg-surface text-ink-900 border-line-strong hover:bg-bg-surface2 hover:text-ink-900 active:bg-neutral-soft',
        ghost: 'bg-transparent text-brand-600 border-transparent hover:bg-brand-50 active:bg-brand-100',
        danger: 'bg-danger-fill text-white border-transparent hover:bg-danger-hover hover:text-white active:bg-danger-pressed',
        'danger-soft': 'bg-bg-surface text-danger-strong border-danger-line hover:bg-danger-soft hover:text-danger-strong',
        success: 'bg-success-fill text-white border-transparent hover:text-white',
      }[props.variant],
])
const iconSize = computed(() => ({ sm: 16, md: 18, lg: 22, xl: 24 })[props.size])
</script>

<template>
  <RouterLink v-if="to && !disabled" :to="to" :class="classes"><Icon v-if="icon" :name="icon" :size="iconSize" /><slot /><Icon v-if="iconRight" :name="iconRight" :size="iconSize" /></RouterLink>
  <button v-else :type="type" :class="classes" :disabled="disabled || loading" :aria-busy="loading || undefined">
    <Spinner v-if="loading" :tone="variant === 'secondary' || variant === 'ghost' ? 'dark' : 'light'" />
    <Icon v-else-if="icon" :name="icon" :size="iconSize" />
    <slot />
    <Icon v-if="iconRight" :name="iconRight" :size="iconSize" />
  </button>
</template>
