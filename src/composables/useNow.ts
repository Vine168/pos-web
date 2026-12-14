import { onBeforeUnmount, ref } from 'vue'

/** A clock that ticks every `ms` (default 1 s) while the component is mounted. */
export function useNow(ms = 1000) {
  const now = ref(Date.now())
  const timer = setInterval(() => (now.value = Date.now()), ms)
  onBeforeUnmount(() => clearInterval(timer))
  return now
}
