import { isUxQuickWinsEnabled } from '../lib/uxFlags'

describe('ux_quick_wins_v1 (native)', () => {
  it('is off unless the build sets EXPO_PUBLIC_UX_QUICK_WINS_V1=on', () => {
    expect(isUxQuickWinsEnabled(undefined)).toBe(false)
    expect(isUxQuickWinsEnabled('')).toBe(false)
    expect(isUxQuickWinsEnabled('true')).toBe(false)
    expect(isUxQuickWinsEnabled('1')).toBe(false)
    expect(isUxQuickWinsEnabled('on')).toBe(true)
  })

  it('no build profile turns it on', () => {
    const eas = JSON.stringify(require('../eas.json'))
    expect(eas).not.toMatch(/UX_QUICK_WINS/)
    expect(process.env.EXPO_PUBLIC_UX_QUICK_WINS_V1).toBeUndefined()
  })
})
