import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ReceiptTender } from './print'

/** The last payment taken on this register, for the Done screen and the receipt. */
export const usePaymentResult = defineStore('paymentResult', () => {
  const last = ref<(ReceiptTender & { orderId: string; at: string; savedOffline: boolean; confirmedAt?: string | null }) | null>(null)

  function set(value: NonNullable<typeof last.value>): void {
    last.value = value
  }

  function forOrder(orderId: string) {
    return last.value?.orderId === orderId ? last.value : null
  }

  return { last, set, forOrder }
})
