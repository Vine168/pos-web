import { onBeforeUnmount, ref } from 'vue'

/** The browser's own online flag (before the sync store is running). */
export function useNavigatorOnline() {
  const online = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
  const up = () => (online.value = true)
  const down = () => (online.value = false)
  window.addEventListener('online', up)
  window.addEventListener('offline', down)
  onBeforeUnmount(() => {
    window.removeEventListener('online', up)
    window.removeEventListener('offline', down)
  })
  return online
}
