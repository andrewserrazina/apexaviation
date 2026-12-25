// APEX-MEM-001 phase 2: client release gate for every membership surface.
//
// Cosmetic only. It decides whether routes and nav render; it never grants
// access. Access comes from the backend resolver (MEMBERSHIP_ALL_ACCESS_ENABLED
// on the server) and is read through the adapter in client.js.
// Strict equality: anything but the string 'true' keeps the feature off.
export const membershipUiEnabled = (env = import.meta.env) =>
  env.VITE_MEMBERSHIP_ALL_ACCESS_ENABLED === 'true'

// Fixture data is for local review and tests only, never a production build.
export const membershipFixturesEnabled = (env = import.meta.env) =>
  membershipUiEnabled(env) && !env.PROD && env.VITE_MEMBERSHIP_ADAPTER === 'fixture'
