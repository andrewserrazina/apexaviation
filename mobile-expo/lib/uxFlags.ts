// AA-UX-004 (#411): the ux_quick_wins_v1 flag on native. Ships OFF.
//
// EXPO_PUBLIC_* values are inlined at build time, so the flag is chosen per
// EAS build profile: nothing sets it today, so every build behaves exactly
// as before. Turning it on for a TestFlight build is an owner decision
// (set EXPO_PUBLIC_UX_QUICK_WINS_V1=on for that profile only).
export function isUxQuickWinsEnabled(value: string | undefined = process.env.EXPO_PUBLIC_UX_QUICK_WINS_V1): boolean {
  return value === 'on'
}
