# APEX-MEM-014 release blockers and GO/NO-GO

**Recommendation: NO-GO for enabling membership-only. GO to review this draft PR (default-off code, docs, tests).**

## Blockers

1. Production state unverified: flag values for deployed `membership` functions, live migration history, Stripe products/prices, purchaser and subscriber counts (tooling not authorised in this session).
2. v197 and v198 unapplied; ownership of v198 (DASH-002 vs MEM-010) unresolved; branches diverge from this base.
3. Member access to Checkride Prep not live: `checkride-prep` and `mobile-bootstrap` not on the resolver; `capability_catalog` empty.
4. No AI cost caps for Ask a CFI and AI Oral Exam; they must not be sold as unlimited.
5. Static storefront and `portal-stable.js` CTAs not converted (would error against the server guard once on).
6. No provider-level lifecycle validation (checkout, renewal, failed payment, webhook retry) outside synthetic tests; owner waived test mode earlier, so a limited authorised pilot is the remaining option.
7. Public wording not approved: pricing page, refund and cancellation terms, "what is included" copy, existing-customer notice.
8. iOS purchase surface closed (`ios_compliance_pending`); in-app wording needs a compliance decision.
9. Owner decision: confirm Systems Lab stays free and ACS Integrated Mastery stays out until released.
