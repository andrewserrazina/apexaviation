// Shared Supabase client for the Apex Advantage member portal.
// Same project as the apexadvantage flight-school ops app — students
// sign in with the same account, backed by the same `profiles` table.
window.apexSupabase = supabase.createClient(
  'https://wqzfhcjsfzwrimvsudxy.supabase.co',
  'sb_publishable_8mFbiW9M0dkIv9K2fcwDxQ_oRJnlBUo',
  {
    global: {
      // A funnel event logged as a link is clicked must survive the page
      // navigating away. Only analytics inserts are affected.
      fetch: function (input, init) {
        if (String(input).indexOf('/rest/v1/analytics_events') !== -1) init = Object.assign({}, init, { keepalive: true });
        return fetch(input, init);
      }
    }
  }
);
