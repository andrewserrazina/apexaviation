-- Project Takeoff Phase B, B4.1: geographic qualification policy.
--
-- Deliberately a NEW column, not a repurposing of the existing
-- `location_segment` ('austin_in_person' | 'virtual' | 'both') --
-- that field already has an established, different meaning (which
-- SERVICE TYPE the visitor selected on the waitlist form: in-person
-- vs. virtual training interest), computed by capture-waitlist-lead's
-- classifyLocationSegment(). Overloading it with a second, unrelated
-- "is this person actually local" meaning would silently break every
-- existing reader of that field (CRM.jsx's LOCATION_SEGMENT_LABELS,
-- its segment filter, Broadcast.jsx's attribution filters). The
-- directive's own instruction to "document any proposed new
-- enumeration values before introducing them" is satisfied by this
-- comment plus docs/project-takeoff/EXECUTION_BACKLOG.md.
--
-- Enum values are exactly the five-category policy approved in the
-- directive, no more and no fewer:
--   local                   -- customer-provided Central Texas city/ZIP
--   local_training_interest -- explicit interest in training at Taylor
--                              specifically (see note below on how this
--                              is set)
--   future_local            -- explicit relocation plans stated
--   nonlocal                -- customer-provided out-of-area location,
--                              no relocation plans
--   unclassified            -- unknown / not yet assessed (default)
--
-- Per the directive: "A local landing-page visit alone is an interest
-- signal, not proof of geographic residence" and "social media
-- engagement, email domains and readiness assessment participation are
-- insufficient evidence." This column is therefore NOT auto-computed
-- from a visitor's zip code by capture-waitlist-lead with any kind of
-- guessed Central-Texas-zip-range heuristic -- no authoritative zip
-- list exists anywhere in this codebase to validate against, and
-- inventing one risked a confidently-wrong automatic classification
-- being silently treated as ground truth. The one exception:
-- 'local_training_interest' is set automatically when a submission's
-- page source is flight-training-taylor.html specifically, because
-- using that page's own dedicated interest form IS the literal,
-- directly-stated signal the policy names ("explicit interest in
-- training at Taylor") -- not an inference from browsing behavior.
-- Every other value is staff-set in the CRM (CRM.jsx), based on what
-- the lead actually tells them on a call -- this is a judgment call
-- the directive itself frames as requiring "explicit" evidence, not an
-- algorithm.
--
-- NOT APPLIED to the live project in this pass -- see
-- docs/project-takeoff/RELEASE_AND_ROLLBACK_PLAN.md. Prepared for
-- review; apply via the Supabase dashboard/CLI once approved.

alter table public.leads
  add column if not exists geographic_qualification text
    not null default 'unclassified'
    check (geographic_qualification in ('local', 'local_training_interest', 'future_local', 'nonlocal', 'unclassified'));

create index if not exists leads_geographic_qualification_idx
  on public.leads (geographic_qualification);
