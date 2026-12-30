import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonSession, resumePoint } from '../../premium/systems-lab/lib/progress.js';

const state = (step_index, completed = false) => ({ step_index, completed, content_version: '0.1.0' });
const legacy = 'apex.systemsLab.lessons.v1';
const key = 'lab-pitot-static/guided';

function fixture(t) {
  const rows = new Map();
  const storage = new Map([[legacy, JSON.stringify({ [key]: state(7, true) })]]);
  const store = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) };
  const writes = [];
  const ctx = { user: 'A', offline: false, rows, storage, writes,
    open: () => lessonSession('pitot-static', 'guided', ctx.user ?? 'local', store) };
  const previous = globalThis.window;
  t.after(() => { globalThis.window = previous; });
  globalThis.window = { apexSupabase: {
    auth: { getSession: async () => ({ data: { session: ctx.user && { user: { id: ctx.user } } } }) },
    from(table) {
      assert.equal(table, 'portal_lesson_progress');
      return {
        match(filter) {
          assert.equal(filter.lesson_id, key);
          this.user = filter.profile_id;
          return this;
        },
        select() { return this; },
        async maybeSingle() {
          if (ctx.offline) throw new Error('offline');
          const data = rows.get(this.user) || null;
          ctx.onRead?.();
          return { data };
        },
        eq(name, revision) { assert.equal(name, 'updated_at'); this.revision = revision; return this; },
        update(row) { this.row = row; return this; },
        insert(row) { this.row = row; return this.match(row); },
        async single() {
          assert.equal(this.user, ctx.user);
          ctx.beforeWrite?.();
          const old = rows.get(this.user);
          if (old?.updated_at !== this.revision) return { error: { code: 'PGRST116' } };
          writes.push([this.user, this.row]);
          const data = { ...old, ...this.row, updated_at: 'server-' + writes.length };
          rows.set(this.user, data);
          ctx.afterWrite?.();
          return { data };
        },
      };
    },
  } };
  return ctx;
}

test('offline A → B → A and anonymous never claim legacy, inherit or upload another profile', async t => {
  const f = fixture(t);
  f.offline = true;
  const original = f.storage.get(legacy);
  for (const [owner, step] of [['A', 7], ['B', 2], [null, 5]]) {
    f.user = owner;
    const handle = f.open();
    assert.equal(await handle.load(), null);
    await handle.save(state(step, step === 7));
  }
  assert.equal(f.writes.length, 0);
  f.user = 'A';
  const a = f.open();
  assert.equal((await a.load()).step_index, 7);
  f.user = 'B';
  f.offline = false;
  await a.retry();
  await a.save(state(6));
  assert.equal(f.writes.length, 0);
  const b = await f.open().load();
  assert.equal(b.step_index, 2);
  assert.equal(b.completed, false);
  f.user = 'A';
  assert.equal((await f.open().load()).completed, true);
  f.user = null;
  assert.equal((await f.open().load()).step_index, 5);
  assert.deepEqual(f.writes.map(([user, row]) => [user, row.step_index]), [['B', 2], ['A', 7]]);
  assert.equal(f.storage.get(legacy), original);
});

test('identity change during load discards the result and invalidates the save path', async t => {
  const f = fixture(t);
  f.rows.set('A', { ...state(7, true), updated_at: 'a' });
  f.onRead = () => { f.user = 'B'; };
  const a = f.open();
  assert.equal(await a.load(), undefined);
  await a.save(state(3));
  assert.equal(await f.open().load(), null);
  assert.equal(f.writes.length, 0);
});

test('switch on read during save retains only A’s offline edit', async t => {
  const f = fixture(t);
  const a = f.open();
  await a.load();
  f.onRead = () => { f.user = 'B'; };
  assert.equal((await a.save(state(4))).saved, false);
  assert.equal(f.writes.length, 0);
  assert.equal(await f.open().load(), null);
  f.onRead = null;
  f.user = 'A';
  assert.equal((await f.open().load()).step_index, 4);
});

test('sign-out in flight cannot publish a late acknowledgment to another account', async t => {
  const f = fixture(t);
  const a = f.open();
  await a.load();
  f.afterWrite = () => { f.user = null; };
  assert.equal((await a.save(state(7, true))).saved, false);
  assert.equal(await f.open().load(), null);
  f.user = 'B';
  assert.equal(await f.open().load(), null);
  assert.deepEqual([...f.rows.keys()], ['A']);
});

test('concurrent native change wins the cursor while web completion survives CAS retry', async t => {
  const f = fixture(t);
  f.rows.set('A', { ...state(1), updated_at: '2099-01-01T00:00:00Z' });
  const a = f.open();
  await a.load();
  f.beforeWrite = () => {
    f.beforeWrite = null;
    f.rows.set('A', { ...state(4), content_version: '0.2.0', updated_at: '1999-01-01T00:00:00Z' });
  };
  assert.equal((await a.save(state(7, true))).saved, true);
  assert.deepEqual(f.writes, [['A', { completed: true }]]);
  const row = f.rows.get('A');
  assert.equal(row.step_index, 4);
  assert.deepEqual(resumePoint(row, { stepCount: 8, contentVersion: '0.1.0' }),
    { stepIndex: 0, resumed: false, completed: true });
});

test('older browser cannot roll back concurrent completion with newer device time', async t => {
  const f = fixture(t);
  const a = f.open();
  await a.load();
  f.rows.set('A', { ...state(7, true), updated_at: '1990-01-01T00:00:00Z' });
  await a.save(state(1));
  assert.equal(f.writes.length, 0);
  assert.equal((await f.open().load()).completed, true);
});

test('advancing quickly preserves the last explicit step and sticky completion', async t => {
  const f = fixture(t);
  const a = f.open();
  await a.load();
  await Promise.all([a.save(state(6)), a.save(state(7, true)), a.save(state(1))]);
  assert.equal(f.rows.get('A').step_index, 1);
  assert.equal(f.rows.get('A').completed, true);
});
