// APEX-MEM-014: client side of the membership-only release gate.
//
// Cosmetic only, like flag.js: it decides which call to action to render and
// never grants access. The server refuses new digital checkouts on its own
// (create-checkout-session), so hiding a button is never the enforcement.
import { membershipUiEnabled } from './flag'

export {
  resolveProductCta, classifyCheckoutPurpose,
} from '../../../supabase/functions/_shared/commercialModel'

// Strict equality, and inert unless the membership UI itself is on, so a
// stray flag can never remove the standalone CTA while no membership exists.
export const membershipOnlyUiEnabled = (env = import.meta.env) =>
  membershipUiEnabled(env) && env.VITE_MEMBERSHIP_ONLY_COMMERCIAL_ENABLED === 'true'
