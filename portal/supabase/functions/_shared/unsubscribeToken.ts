// Unsubscribe links carry "<profile id>.<HMAC>": no email address or name, and it only ever allows one
// thing (opting that profile out of marketing). No expiry, so old messages keep working.
const encoder = new TextEncoder()
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function signature(profileId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(`apex-unsubscribe:v1:${profileId}`))
  return btoa(String.fromCharCode(...new Uint8Array(mac))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function createUnsubscribeToken(profileId: string, secret: string): Promise<string> {
  return `${profileId}.${await signature(profileId, secret)}`
}

// Returns the profile id, or null for anything that was not signed with this secret.
export async function verifyUnsubscribeToken(token: string, secret: string): Promise<string | null> {
  const [profileId, mac, extra] = String(token ?? '').split('.')
  if (!secret || extra !== undefined || !mac || !UUID.test(profileId ?? '')) return null
  const expected = await signature(profileId, secret)
  let diff = expected.length ^ mac.length
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ mac.charCodeAt(i % mac.length)
  return diff === 0 ? profileId : null
}
