// APEX-MKT-005: marketing broadcasts. Transactional and lifecycle mail still goes through send-email.
//
// Secrets: RESEND_API_KEY and FROM_EMAIL (existing), MARKETING_MAILING_ADDRESS and UNSUBSCRIBE_SECRET
// (both required before a real broadcast can be sent), BROADCAST_REPLY_TO (optional).
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { handleBroadcastRequest } from './handler.ts'

const url = Deno.env.get('SUPABASE_URL')!
const supabase = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

serve((req) => handleBroadcastRequest(req, {
  supabase,
  fetch,
  config: {
    resendApiKey: Deno.env.get('RESEND_API_KEY') ?? '',
    from: Deno.env.get('FROM_EMAIL') ?? 'Apex Advantage <noreply@apexaviationtx.com>',
    replyTo: Deno.env.get('BROADCAST_REPLY_TO') ?? '',
    mailingAddress: Deno.env.get('MARKETING_MAILING_ADDRESS') ?? '',
    unsubscribeSecret: Deno.env.get('UNSUBSCRIBE_SECRET') ?? '',
    unsubscribeEndpoint: `${url}/functions/v1/email-unsubscribe`,
  },
}))
