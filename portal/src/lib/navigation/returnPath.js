const DEFAULT_RETURN_PATH = '/portal-select'
const APPROVED_RETURN_PATHS = new Set(['/membership', '/membership/account', '/portal-select'])

export function getSafeReturnPath(search, fallback = DEFAULT_RETURN_PATH) {
  const value = new URLSearchParams(search || '').get('next')
  if (!value || !APPROVED_RETURN_PATHS.has(value)) return fallback
  return value
}
