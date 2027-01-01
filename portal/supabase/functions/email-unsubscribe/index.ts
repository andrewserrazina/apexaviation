// APEX-MKT-005. Secret: UNSUBSCRIBE_SECRET (the same value send-broadcast signs with).
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { handleUnsubscribeRequest } from './handler.ts'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

serve((req) => handleUnsubscribeRequest(req, { supabase, secret: Deno.env.get('UNSUBSCRIBE_SECRET') ?? '' }))
