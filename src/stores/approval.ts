import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import type { Approval } from '@/api/types'
import { useSession } from './session'

export interface ApprovalRequest {
  /** What is being approved, e.g. "Refund $2.50 · #A-031 · reason: wrong drink". */
  context: string
  hint?: string
  attempt: (approval: Approval) => Promise<unknown>
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
}

export class ApprovalCancelled extends Error {}

/**
 * Manager PIN for refunds, voids, big discounts, rejecting orders. A signed-in
 * manager approves their own action (no PIN). The dialog runs the action with
 * the PIN so a wrong PIN can be retried in place. The PIN is never stored.
 */
export const useApproval = defineStore('approval', () => {
  const pending = shallowRef<ApprovalRequest | null>(null)

  /** Runs `attempt` with a manager's approval. Rejects with ApprovalCancelled if staff cancel. */
  function run<T>(context: string, attempt: (approval: Approval | undefined) => Promise<T>, hint?: string): Promise<T> {
    if (useSession().isManager) return attempt(undefined)
    pending.value?.reject(new ApprovalCancelled())
    return new Promise<T>((resolve, reject) => {
      pending.value = { context, hint, attempt, resolve: resolve as (v: unknown) => void, reject }
    })
  }

  function cancel(): void {
    pending.value?.reject(new ApprovalCancelled())
    pending.value = null
  }

  function finish(value: unknown): void {
    pending.value?.resolve(value)
    pending.value = null
  }

  function fail(error: unknown): void {
    pending.value?.reject(error)
    pending.value = null
  }

  return { pending, run, cancel, finish, fail }
})
