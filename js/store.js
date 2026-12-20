// Saved data: shape, migration from the single-trip version, backup parsing.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Store = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const KEY = 'ledger-v2';
  const KEY_V1 = 'jeju-ledger-v1';
  const MIN_PEOPLE = 2;
  const MAX_PEOPLE = 10;
  const DEFAULT_SPLIT_NAME = '약속';

  const empty = () => ({ v: 2, trips: [], splits: [] });
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const parse = (raw) => { try { return JSON.parse(raw); } catch (e) { return null; } };
  const isState = (d) => !!d && Array.isArray(d.trips) && Array.isArray(d.splits);

  function fromV1(data) {
    if (!data || !data.trip) return empty();
    return { ...empty(), trips: [{ id: newId(), trip: data.trip, expenses: data.expenses || [] }] };
  }

  function save(storage, state) { storage.setItem(KEY, JSON.stringify(state)); }

  // The v1 key is only read, never changed, so the original records stay on the phone.
  function load(storage, onBroken) {
    const raw = storage.getItem(KEY);
    const data = parse(raw);
    if (isState(data)) return data;
    const state = fromV1(parse(storage.getItem(KEY_V1)));
    try {
      if (raw === null) { if (state.trips.length) save(storage, state); }
      else if (storage.getItem(KEY + '-broken') === null) storage.setItem(KEY + '-broken', raw);
    } catch (e) { /* storage full: still show the records; the next save reports the failure */ }
    if (raw !== null && onBroken) onBroken();
    return state;
  }

  /* ---------- validation ---------- */
  const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  const isId = (id) => typeof id === 'string' && /^[a-z0-9]+$/i.test(id);
  const isText = (s) => s === undefined || typeof s === 'string';
  const isName = (s) => typeof s === 'string' && s.trim() !== '';
  const isIndex = (v, count) => Number.isInteger(v) && v >= 0 && v < count;
  const isPeople = (list) => Array.isArray(list) && list.length >= MIN_PEOPLE && list.length <= MAX_PEOPLE &&
    list.every(isName) && new Set(list).size === list.length;
  const isShare = (s, count) => s === 'both' || isIndex(s, count) ||
    (Array.isArray(s) && s.length > 0 && new Set(s).size === s.length && s.every((p) => isIndex(p, count)));
  const isItem = (e, count) => !!e && isId(e.id) && Number.isFinite(e.amount) && e.amount > 0 &&
    isText(e.memo) && isText(e.cat) && isShare(e.share, count);

  function isTripEntry(x) {
    const t = x && x.trip;
    if (!t || !isName(t.name) || !isPeople(t.people) || !isDate(t.start) || !isDate(t.end)) return false;
    if (!Number.isFinite(t.fundPerPerson) || t.fundPerPerson < 0) return false;
    const n = t.people.length;
    if (t.fundHolder !== undefined && !isIndex(t.fundHolder, n)) return false;
    return Array.isArray(x.expenses) && x.expenses.every((e) => isItem(e, n) &&
      (e.date === 'pre' || isDate(e.date)) && (e.payer === 'fund' || isIndex(e.payer, n)));
  }
  function isSplit(s) {
    return !!s && isId(s.id) && isName(s.name) && isDate(s.date) && isPeople(s.people) &&
      Array.isArray(s.items) && s.items.every((e) => isItem(e, s.people.length) && isIndex(e.payer, s.people.length));
  }

  const withDefaults = (e) => ({ ...e, memo: e.memo || '', cat: e.cat || 'etc', created: Number(e.created) || 0 });

  // Full backup → { kind:'all', state }; text copied from the single-trip version → { kind:'trip', entry }.
  function parseBackup(text) {
    const data = parse(text);
    if (isState(data)) {
      const ok = data.trips.every((x) => x && isId(x.id) && isTripEntry(x)) && data.splits.every(isSplit);
      if (!ok || !isText(data.account)) return null;
      const account = data.account ? { account: data.account } : {};
      return { kind: 'all', state: { v: 2, trips: data.trips, splits: data.splits, ...account } };
    }
    if (!isTripEntry(data)) return null;
    return { kind: 'trip', entry: { id: newId(), trip: data.trip, expenses: data.expenses.map(withDefaults) } };
  }

  /* ---------- people ---------- */
  const defaultName = (i) => (i === 0 ? '나' : `${i + 1}번`);
  const fillNames = (names) => names.map((n, i) => n.trim() || defaultName(i));

  // A split opened by "새 정산" and left without changing anything.
  const isBlankSplit = (s) => !s.items.length && s.name === DEFAULT_SPLIT_NAME &&
    s.people.length === MIN_PEOPLE && s.people.every((n, i) => n === defaultName(i));

  function toShare(picked, count) {
    if (picked.length === count) return 'both';
    return picked.length === 1 ? picked[0] : [...picked].sort((a, b) => a - b);
  }
  const fromShare = (share, count) => (share === 'both' ? Array.from({ length: count }, (_, i) => i) : [].concat(share));

  const tidyShare = (share, count) => toShare(fromShare(share, count), count);

  // Smallest headcount that keeps everyone who paid or was picked by name.
  function minPeople(expenses) {
    const used = expenses.flatMap((e) => [e.payer, ...[].concat(e.share)]).filter(Number.isInteger);
    return Math.max(MIN_PEOPLE, ...used.map((p) => p + 1));
  }

  return { KEY, KEY_V1, MAX_PEOPLE, DEFAULT_SPLIT_NAME, isBlankSplit, load, save, newId, parseBackup, defaultName, fillNames, toShare, fromShare, tidyShare, minPeople };
});
