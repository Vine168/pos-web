import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { IconName } from '@/components/ui/icons'

export interface Toast {
  id: number
  message: string
  tone: 'dark' | 'danger' | 'warning'
  icon?: IconName
  action?: { label: string; run: () => void }
}

/** One toast at a time, bottom-centre: 4 s, or 8 s when it has an action. */
export const useToast = defineStore('toast', () => {
  const current = ref<Toast | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  let seq = 0

  function show(message: string, opts: Omit<Toast, 'id' | 'message' | 'tone'> & { tone?: Toast['tone'] } = {}) {
    clearTimeout(timer)
    current.value = { id: ++seq, message, tone: opts.tone ?? 'dark', icon: opts.icon, action: opts.action }
    timer = setTimeout(() => (current.value = null), opts.action ? 8000 : 4000)
  }

  function dismiss() {
    clearTimeout(timer)
    current.value = null
  }

  return { current, show, dismiss }
})
