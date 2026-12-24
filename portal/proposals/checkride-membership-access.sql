-- PROPOSAL. Not a migration: no version number is reserved and it is not applied.
-- Lets an All-Access member use every RELEASED Checkride Prep product, so the
-- database (RLS on progress and binder rows) agrees with the Edge Function.
-- can_use_checkride_prep() already requires is_public for non-admins.
-- When the entitlement_grants ledger (docs/apex-advantage-membership/05) lands,
-- member_has_active_membership() is the single place that should read it.
create or replace function public.has_checkride_prep_access(p_certificate_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.checkride_entitlements e
            where e.profile_id = auth.uid() and e.certificate_key = p_certificate_key and e.revoked_at is null)
    or (p_certificate_key = 'private_airplane' and (
      exists (select 1 from public.profiles p where p.id = auth.uid() and p.checkride_prep_unlocked)
      or exists (select 1 from public.portal_access_purchases a where a.profile_id = auth.uid())))
    or (public.member_has_active_membership(auth.uid())
        and exists (select 1 from public.checkride_products k where k.certificate_key = p_certificate_key))
  )
$$;

revoke all on function public.has_checkride_prep_access(text) from public, anon, authenticated;
grant execute on function public.has_checkride_prep_access(text) to authenticated;
