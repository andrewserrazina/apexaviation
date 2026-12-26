const DEFAULT_RETURN_PATH = '/portal-select'

export function getSafeReturnPath(search, fallback = DEFAULT_RETURN_PATH) {
  const value = new URLSearchParams(search || '').get('next')
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback
  return value
}
