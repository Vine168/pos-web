/**
 * Offline unlock. The server checks PINs; this device keeps only a slow hash
 * (PBKDF2-SHA256) of a PIN that the server accepted, so a staff member who
 * signed in here before can unlock while offline. Never the PIN itself.
 */
const ITERATIONS = 150_000

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  arr.forEach((b) => (s += String.fromCharCode(b)))
  return btoa(s)
}

function fromBase64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return toBase64(bits)
}

export async function makeVerifier(pin: string, iterations = ITERATIONS): Promise<{ verifier: string; salt: string; iterations: number }> {
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)))
  return { verifier: await derive(pin, salt, iterations), salt: toBase64(salt), iterations }
}

export async function checkVerifier(pin: string, stored: { verifier: string; salt: string; iterations: number }): Promise<boolean> {
  const candidate = await derive(pin, fromBase64(stored.salt), stored.iterations)
  // Constant-time compare.
  if (candidate.length !== stored.verifier.length) return false
  let diff = 0
  for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ stored.verifier.charCodeAt(i)
  return diff === 0
}
