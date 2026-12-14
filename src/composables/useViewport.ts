import { onBeforeUnmount, ref } from 'vue'

/** Phone layout below 700px wide (waiter phone, POS phone). */
export function useViewport() {
  const query = typeof window !== 'undefined' ? window.matchMedia('(max-width: 699px)') : null
  const phone = ref(query?.matches ?? false)
  const update = (e: MediaQueryListEvent) => (phone.value = e.matches)
  query?.addEventListener('change', update)
  onBeforeUnmount(() => query?.removeEventListener('change', update))
  return { phone }
}
