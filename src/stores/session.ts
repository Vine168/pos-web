import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { Staff } from '@/api/types'
import { db, kvDelete, kvGet, kvSet } from '@/db'
import { checkVerifier, makeVerifier } from '@/core/pin'
import { useDevice } from './device'

const CURRENT_KEY = 'session.staffId'
const MAX_OFFLINE_TRIES = 5

export class OfflineUnlockError extends Error {
  constructor(public readonly reason: 'never-signed-in' | 'wrong-pin' | 'locked') {
    super(reason)
  }
}

/**
 * Who is using the device. Staff sign in with a PIN (POST /staff/pin-login);
 * locking keeps their server session so the next unlock is instant.
 */
export const useSession = defineStore('session', () => {
  const staff = ref<Staff | null>(null)
  const token = ref<string | null>(null)
  const offlineTries = new Map<number, number>()

  const signedIn = computed(() => !!staff.value)
  const isManager = computed(() => staff.value?.role === 'manager')
  /** Phone screens: waiters anywhere, and everyone (but kitchen staff) on a waiter device. */
  const waiterMode = computed(() => staff.value?.role === 'waiter' || (useDevice().device?.type === 'waiter' && staff.value?.role !== 'kitchen'))

  async function restore(): Promise<void> {
    const id = await kvGet<number>(CURRENT_KEY)
    if (!id) return
    const session = await db.staffSessions.get(id)
    const who = useDevice().staff.find((s) => s.id === id)
    if (session && who) {
      staff.value = who
      token.value = session.token
    }
  }

  /** Online: the server checks the PIN. Offline: the stored hash from an earlier online sign-in. */
  async function signIn(member: Staff, pin: string, online: boolean): Promise<void> {
    if (online) {
      try {
        const result = await api.pinLogin(member.id, pin)
        // WebCrypto needs a secure context (https / localhost); without it there is no offline unlock.
        const v = crypto.subtle ? await makeVerifier(pin) : { verifier: '', salt: '', iterations: 0 }
        await db.staffSessions.put({ staff_id: member.id, token: result.staff_token, ...v, started_at: result.started_at })
        offlineTries.delete(member.id)
        return activate(result.staff, result.staff_token)
      } catch (e) {
        if (!(e instanceof ApiError) || !e.isNetwork) throw e
      }
    }
    const stored = await db.staffSessions.get(member.id)
    if (!stored || !stored.verifier || !crypto.subtle) throw new OfflineUnlockError('never-signed-in')
    const tries = offlineTries.get(member.id) ?? 0
    if (tries >= MAX_OFFLINE_TRIES) throw new OfflineUnlockError('locked')
    if (!(await checkVerifier(pin, stored))) {
      offlineTries.set(member.id, tries + 1)
      throw new OfflineUnlockError('wrong-pin')
    }
    offlineTries.delete(member.id)
    return activate(member, stored.token)
  }

  async function activate(who: Staff, staffToken: string): Promise<void> {
    staff.value = who
    token.value = staffToken
    await kvSet(CURRENT_KEY, who.id)
  }

  /** Lock screen: the next person picks their name. */
  async function lock(): Promise<void> {
    staff.value = null
    token.value = null
    await kvDelete(CURRENT_KEY)
  }

  /** End the server session too (and forget the offline unlock for this person). */
  async function signOut(): Promise<void> {
    const id = staff.value?.id
    try {
      if (token.value) await api.logout()
    } catch {
      // Offline: the token expires on the server by itself.
    }
    if (id) await db.staffSessions.delete(id)
    await lock()
  }

  /** The server ended the session (expired / revoked): forget it and ask for the PIN again. */
  async function sessionEnded(): Promise<void> {
    if (staff.value) await db.staffSessions.delete(staff.value.id)
    await lock()
  }

  return { staff, token, signedIn, isManager, waiterMode, restore, signIn, lock, signOut, sessionEnded }
})
