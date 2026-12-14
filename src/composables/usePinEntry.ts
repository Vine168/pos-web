import { onBeforeUnmount, ref } from 'vue'

export const PIN_MIN = 4
export const PIN_MAX = 6
/** After 4 digits, wait this long for a 5th/6th before submitting (PINs are 4–6 digits). */
export const PIN_PAUSE_MS = 700

/**
 * PIN pad state. Submits by itself: right away at 6 digits, or after a short
 * pause at 4–5 (most PINs are 4 digits). Enter submits too.
 */
export function usePinEntry(submit: (pin: string) => void | Promise<void>) {
  const value = ref('')
  const shake = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  function schedule() {
    clearTimeout(timer)
    if (value.value.length >= PIN_MAX) void go()
    else if (value.value.length >= PIN_MIN) timer = setTimeout(() => void go(), PIN_PAUSE_MS)
  }

  async function go() {
    clearTimeout(timer)
    if (value.value.length < PIN_MIN) return
    const pin = value.value
    await submit(pin)
  }

  function press(d: string) {
    if (value.value.length >= PIN_MAX) return
    value.value += d
    shake.value = false
    schedule()
  }

  function back() {
    value.value = value.value.slice(0, -1)
    schedule()
  }

  function clear() {
    clearTimeout(timer)
    value.value = ''
  }

  /** Wrong PIN: shake and empty the dots. */
  function fail() {
    clear()
    shake.value = true
    setTimeout(() => (shake.value = false), 500)
  }

  function onKeydown(e: KeyboardEvent) {
    if (/^\d$/.test(e.key)) press(e.key)
    else if (e.key === 'Backspace') back()
    else if (e.key === 'Enter') void go()
    else return
    e.preventDefault()
  }

  onBeforeUnmount(() => clearTimeout(timer))

  return { value, shake, press, back, clear, fail, onKeydown, submit: go }
}
