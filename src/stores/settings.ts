import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

const KEY = 'pos.settings'

interface Settings {
  /** Open the print dialog for the receipt after every sale. */
  autoPrintReceipt: boolean
}

function read(): Settings {
  try {
    return { autoPrintReceipt: false, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) }
  } catch {
    return { autoPrintReceipt: false }
  }
}

/** Per-device preferences (this tablet only). */
export const useSettings = defineStore('settings', () => {
  const settings = ref<Settings>(read())
  watch(settings, (s) => localStorage.setItem(KEY, JSON.stringify(s)), { deep: true })
  return { settings }
})
