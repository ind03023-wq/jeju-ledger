const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./store.js');

const memory = (init = {}) => {
  const m = { ...init };
  return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
};
const v1 = {
  trip: { name: '제주 여행', start: '2026-12-12', end: '2026-12-14', people: ['나', '희지'], fundPerPerson: 100000, fundHolder: 0 },
  expenses: [{ id: 'a1', date: 'pre', amount: 186000, cat: 'flight', memo: '항공', payer: 0, share: 'both', created: 1 },
    { id: 'a2', date: '2026-12-12', amount: 9000, cat: 'cafe', memo: '', payer: 'fund', share: 1, created: 2 }],
};
const split = { id: 's1', name: '약속', date: '2026-12-19', people: ['나', '2번', '3번'], created: 1,
  items: [{ id: 'i1', amount: 9000, memo: '', payer: 0, share: [0, 2], created: 1 }] };

test('first run starts empty', () => {
  assert.deepEqual(S.load(memory()), { v: 2, trips: [], splits: [] });
});

test('old single-trip data becomes the first trip, unchanged, and the old key is kept', () => {
  const raw = JSON.stringify(v1);
  const st = memory({ [S.KEY_V1]: raw });
  const state = S.load(st);
  assert.equal(state.trips.length, 1);
  assert.deepEqual(state.trips[0].trip, v1.trip);
  assert.deepEqual(state.trips[0].expenses, v1.expenses);
  assert.ok(state.trips[0].id);
  assert.equal(st.m[S.KEY_V1], raw);
});

test('migration happens once: a deleted trip does not come back', () => {
  const st = memory({ [S.KEY_V1]: JSON.stringify(v1) });
  S.load(st);
  S.save(st, { v: 2, trips: [], splits: [] });
  assert.equal(S.load(st).trips.length, 0);
});

test('old data without a trip migrates to empty', () => {
  assert.equal(S.load(memory({ [S.KEY_V1]: '{"trip":null,"expenses":[]}' })).trips.length, 0);
});

test('unreadable saved data is set aside, not overwritten', () => {
  const st = memory({ [S.KEY]: '{broken' });
  assert.deepEqual(S.load(st).trips, []);
  assert.equal(st.m[S.KEY + '-broken'], '{broken');
});

test('backup: full text round-trips', () => {
  const state = { v: 2, trips: [{ id: 't1', ...v1 }], splits: [split] };
  assert.deepEqual(S.parseBackup(JSON.stringify(state)), { kind: 'all', state });
});

test('backup: old single-trip text is recognised as one trip', () => {
  const b = S.parseBackup(JSON.stringify(v1));
  assert.equal(b.kind, 'trip');
  assert.deepEqual(b.entry.trip, v1.trip);
  assert.equal(b.entry.expenses.length, 2);
});

test('backup: bad input is rejected', () => {
  const bad = (f) => { const d = JSON.parse(JSON.stringify({ v: 2, trips: [{ id: 't1', ...v1 }], splits: [split] })); f(d); return S.parseBackup(JSON.stringify(d)); };
  assert.equal(S.parseBackup('hello'), null);
  assert.equal(S.parseBackup('{}'), null);
  assert.equal(bad((d) => { d.trips[0].id = '"><img>'; }), null);
  assert.equal(bad((d) => { d.trips[0].expenses[0].payer = 2; }), null);
  assert.equal(bad((d) => { d.trips[0].expenses[0].amount = -1; }), null);
  assert.equal(bad((d) => { d.trips[0].trip.people = ['나']; }), null);
  assert.equal(bad((d) => { d.trips[0].trip.fundHolder = 5; }), null);
  assert.equal(bad((d) => { d.splits[0].items[0].share = [0, 3]; }), null);
  assert.equal(bad((d) => { d.splits[0].items[0].share = []; }), null);
  assert.equal(bad((d) => { d.splits[0].items[0].payer = 'fund'; }), null);
  assert.equal(bad((d) => { d.splits[0].people = ['나', '나', 'x']; }), null);
});

test('names: blanks get default names', () => {
  assert.deepEqual(S.fillNames(['', ' 희지 ', '']), ['나', '희지', '3번']);
});

test('share: picks collapse to everyone, one person, or a subset', () => {
  assert.equal(S.toShare([0, 1, 2], 3), 'both');
  assert.equal(S.toShare([1], 3), 1);
  assert.deepEqual(S.toShare([2, 0], 3), [0, 2]);
  assert.deepEqual(S.fromShare('both', 3), [0, 1, 2]);
  assert.deepEqual(S.fromShare(1, 3), [1]);
  assert.deepEqual(S.fromShare([0, 2], 3), [0, 2]);
});

test('headcount cannot drop someone who already paid or was picked', () => {
  assert.equal(S.minPeople([]), 2);
  assert.equal(S.minPeople([{ payer: 3, share: 'both' }]), 4);
  assert.equal(S.minPeople([{ payer: 'fund', share: [0, 4] }]), 5);
  assert.equal(S.minPeople([{ payer: 0, share: 2 }]), 3);
});

test('migration survives a full disk: the old trip is still shown', () => {
  const st = { ...memory({ [S.KEY_V1]: JSON.stringify(v1) }), setItem: () => { throw new Error('QuotaExceeded'); } };
  assert.equal(S.load(st).trips.length, 1);
});

test('unreadable data falls back to the old trip, reports it, and keeps the first broken copy', () => {
  const st = memory({ [S.KEY]: '{broken2', [S.KEY + '-broken']: '{first', [S.KEY_V1]: JSON.stringify(v1) });
  let told = 0;
  assert.equal(S.load(st, () => { told += 1; }).trips.length, 1);
  assert.equal(told, 1);
  assert.equal(st.m[S.KEY + '-broken'], '{first');
});

test('share that covers everyone reads as everyone', () => {
  assert.equal(S.tidyShare([0, 1], 2), 'both');
  assert.deepEqual(S.tidyShare([0, 1], 3), [0, 1]);
  assert.equal(S.tidyShare(1, 2), 1);
});

test('backup carries the account, and bad account values are rejected', () => {
  const state = { v: 2, trips: [], splits: [], account: '테스트은행 000' };
  assert.deepEqual(S.parseBackup(JSON.stringify(state)), { kind: 'all', state });
  assert.equal(S.parseBackup(JSON.stringify({ ...state, account: { a: 1 } })), null);
});

test('only a completely untouched split counts as blank', () => {
  const fresh = { id: 's', name: S.DEFAULT_SPLIT_NAME, date: '2026-12-19', people: ['나', '2번'], items: [], created: 1 };
  assert.equal(S.isBlankSplit(fresh), true);
  assert.equal(S.isBlankSplit({ ...fresh, people: ['나', '2번', '3번'] }), false);
  assert.equal(S.isBlankSplit({ ...fresh, people: ['나', '희지'] }), false);
  assert.equal(S.isBlankSplit({ ...fresh, name: '저녁' }), false);
  assert.equal(S.isBlankSplit({ ...fresh, items: split.items }), false);
});
