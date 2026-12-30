// MEM-036: serves premium Systems Lab assets to authorized members only (docs/SYSTEMS_LAB.md).
// assets.generated.ts is not committed. Build it before deploying:  npm run build:systems-lab-assets
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (auto-provided), MEMBERSHIP_ALL_ACCESS_ENABLED.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { membershipEnabledFromEnv } from '../_shared/entitlementsLoader.ts'
import { handleAssetRequest } from './handler.ts'
import { ASSETS } from './assets.generated.ts'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

serve((req) => handleAssetRequest(req, {
  supabase,
  assets: ASSETS,
  membershipEnabled: membershipEnabledFromEnv(Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED')),
}))
