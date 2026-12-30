// Signed-in Supabase stub for non-local hostnames: records every write so the test can check row shapes.
export const stubClient = (signedIn) => `
window.__writes = [];
window.__signedIn = ${signedIn};
(function () {
  function q(table) {
    const b = { _t: table, _op: 'select' };
    const done = () => Promise.resolve({ data: b._op === 'select' ? (b._single ? null : []) : null, error: null });
    ['select', 'like', 'order', 'limit'].forEach((m) => { b[m] = () => b; });
    b.match = filter => { b.filter = filter; return b; };
    b.eq = (field, value) => { b[field] = value; return b; };
    const key = () => JSON.stringify([table, b.filter.profile_id, b.filter.lesson_id]);
    const read = () => JSON.parse(sessionStorage.getItem(key()));
    b.maybeSingle = async () => ({ data: read(), error: null });
    b.insert = row => {
      if (row.lesson_id?.endsWith('/guided')) return Object.assign(b, { _op: 'insert', filter: row, row });
      window.__writes.push({ table, op: 'insert', row }); b._op = 'insert'; return done();
    };
    b.update = row => Object.assign(b, { _op: 'update', row });
    b.single = async () => {
      const prior = read();
      if (b._op === 'insert' ? prior : !prior || b.updated_at !== prior.updated_at) {
        return { data: null, error: { code: prior && b._op === 'insert' ? '23505' : 'PGRST116' } };
      }
      const row = { ...b.filter, ...b.row, updated_at: new Date().toISOString() };
      sessionStorage.setItem(key(), JSON.stringify(row));
      window.__writes.push({ table, op: b._op, row, revision: b.updated_at });
      return { data: row, error: null };
    };
    b.upsert = (row, o) => { window.__writes.push({ table, op: 'upsert', row, o }); b._op = 'upsert'; return done(); };
    b.then = (ok, bad) => done().then(ok, bad);
    return b;
  }
  window.apexSupabase = { from: q, rpc: async () => ({ data: true, error: null }), auth: { getSession: async () => ({ data: { session: window.__signedIn ? { user: { id: '11111111-1111-4111-8111-111111111111' } } : null } }) } };
})();`;
