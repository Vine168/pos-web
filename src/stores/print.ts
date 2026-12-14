import { defineStore } from 'pinia'
import { nextTick, shallowRef } from 'vue'
import type { Shift } from '@/api/types'

export interface ReceiptTender {
  method: string
  receivedUsdCents: number
  receivedKhr: number
  changeKhr: number
  changeUsdCents: number
}

export type PrintJob =
  | { kind: 'receipt'; orderId: string; tender?: ReceiptTender | null; bill?: boolean }
  | { kind: 'kitchen'; orderId: string }
  | { kind: 'shift'; shift: Shift; staff: string; device: string }

/**
 * Receipts, kitchen tickets and shift reports print through the device's print
 * dialog (set the receipt printer as the default). The paper is the same Vue
 * component as the on-screen preview, rendered in a print-only area.
 */
export const usePrint = defineStore('print', () => {
  const job = shallowRef<PrintJob | null>(null)

  async function print(next: PrintJob): Promise<void> {
    job.value = next
    await nextTick()
    await new Promise((r) => requestAnimationFrame(() => r(null)))
    window.print()
  }

  return { job, print }
})
