import { onBeforeUnmount, onMounted } from 'vue'

/**
 * USB / Bluetooth barcode scanners type fast and end with Enter. Collect those
 * keystrokes when no text field has focus and hand over the code.
 */
export function useBarcode(onScan: (code: string) => void, { maxGapMs = 40, minLength = 4 } = {}) {
  let buffer = ''
  let last = 0

  function onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
    const now = performance.now()
    if (now - last > maxGapMs) buffer = ''
    last = now
    if (e.key === 'Enter') {
      if (buffer.length >= minLength) {
        e.preventDefault()
        onScan(buffer)
      }
      buffer = ''
    } else if (e.key.length === 1) {
      buffer += e.key
    }
  }

  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}
