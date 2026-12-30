const test = require('node:test');
const assert = require('node:assert/strict');
const { settle, dayIndex, shareText, fundLabel, accountLabel } = require('./calc.js');

const sumAll = (v) => v.reduce((a, b) => a + b, 0);
const trio = { name: '부산 여행', people: ['나', 'A', 'B'], fundPerPerson: 50000, fundHolder: 0, start: '2026-12-12', end: '2026-12-14' };
const trip = { people: ['나', '지은'], fundPerPerson: 100000, start: '2026-12-12', end: '2026-12-14' };

const sample = [
  { amount: 68000, cat: 'food', payer: 'fund', share: 'both' },
  { amount: 14000, cat: 'cafe', payer: 'fund', share: 'both' },
  { amount: 40000, cat: 'gas', payer: 'fund', share: 'both' },
  { amount: 24000, cat: 'ticket', payer: 'fund', share: 'both' },
  { amount: 120000, cat: 'car', payer: 0, share: 'both', date: 'pre' },
  { amount: 22000, cat: 'food', payer: 1, share: 'both' },
  { amount: 18000, cat: 'shop', payer: 1, share: 1 },
];

test('personal payments settle separately from the fund', () => {
  const r = settle(trip, sample);
  assert.equal(r.total, 306000);
  assert.deepEqual(r.owed, [144000, 162000]);
  assert.deepEqual(r.personal.paid, [120000, 40000]);
  assert.deepEqual(r.personal.owed, [71000, 89000]);
  assert.deepEqual(r.personal.transfers, [{ from: 1, to: 0, amount: 49000 }]);
});

test('fund: spent, left, and each person refund', () => {
  const r = settle(trip, sample);
  assert.equal(r.fund.total, 200000);
  assert.equal(r.fund.spent, 146000);
  assert.equal(r.fund.left, 54000);
  assert.deepEqual(r.fund.refund, [27000, 27000]);
});

test('no expenses: nothing to transfer, full fund returned', () => {
  const r = settle(trip, []);
  assert.equal(r.total, 0);
  assert.deepEqual(r.personal.transfers, []);
  assert.deepEqual(r.fund.refund, [100000, 100000]);
});

test('fund paying one person only shrinks that person refund', () => {
  const r = settle(trip, [{ amount: 30000, cat: 'shop', payer: 'fund', share: 0 }]);
  assert.deepEqual(r.fund.refund, [70000, 100000]);
  assert.deepEqual(r.personal.transfers, []);
});

test('fund overspent: negative refund split evenly', () => {
  const r = settle(trip, [{ amount: 250000, cat: 'stay', payer: 'fund', share: 'both' }]);
  assert.equal(r.fund.left, -50000);
  assert.deepEqual(r.fund.refund, [-25000, -25000]);
});

test('odd amount split rounds to won', () => {
  const r = settle(trip, [{ amount: 10001, cat: 'food', payer: 0, share: 'both' }]);
  assert.deepEqual(r.personal.transfers, [{ from: 1, to: 0, amount: 5001 }]);
});

test('pre-trip and in-trip personal payments both count', () => {
  const r = settle(trip, [
    { amount: 180000, cat: 'flight', payer: 0, share: 'both', date: 'pre' },
    { amount: 200000, cat: 'stay', payer: 1, share: 'both', date: 'pre' },
    { amount: 10000, cat: 'food', payer: 0, share: 'both', date: '2026-12-13' },
  ]);
  assert.deepEqual(r.personal.transfers, [{ from: 0, to: 1, amount: 5000 }]);
});

test('fund refunds can have mixed signs', () => {
  const r = settle(trip, [{ amount: 150000, cat: 'shop', payer: 'fund', share: 0 }]);
  assert.deepEqual(r.fund.refund, [-50000, 100000]);
});

test('odd fund split: refunds add up to what is left', () => {
  const r = settle(trip, [{ amount: 1001, cat: 'food', payer: 'fund', share: 'both' }]);
  assert.equal(r.fund.refund[0] + r.fund.refund[1], r.fund.left);
});

test('odd personal split: diff matches transfer exactly', () => {
  const r = settle(trip, [{ amount: 1001, cat: 'food', payer: 0, share: 'both' }]);
  assert.deepEqual(r.personal.diff, [r.personal.transfers[0].amount, -r.personal.transfers[0].amount]);
});

test('final: personal transfer combined with fund leftover held by me', () => {
  const r = settle(trip, sample); // personal 지은→나 49,000, fund leftover 27,000 each, held by 나
  assert.deepEqual(r.final.transfers, [{ from: 1, to: 0, amount: 22000 }]);
  assert.deepEqual(r.final.personalNet, [49000, -49000]);
  assert.deepEqual(r.final.fundNet, [-27000, 27000]);
  assert.deepEqual(r.final.net, [22000, -22000]);
});

test('final: fund held by friend flips the fund direction', () => {
  const r = settle({ ...trip, fundHolder: 1 }, sample);
  assert.deepEqual(r.final.transfers, [{ from: 1, to: 0, amount: 76000 }]);
});

test('final: fund overspent, friend owes holder their half', () => {
  const r = settle(trip, [{ amount: 250000, cat: 'stay', payer: 'fund', share: 'both' }]);
  assert.deepEqual(r.final.transfers, [{ from: 1, to: 0, amount: 25000 }]);
  assert.deepEqual(r.final.fundNet, [25000, -25000]);
});

test('final: can net to zero', () => {
  const r = settle(trip, [
    { amount: 60000, cat: 'food', payer: 'fund', share: 'both' },
    { amount: 140000, cat: 'stay', payer: 0, share: 'both' },
  ]); // personal 지은→나 70,000; leftover 140,000 → 지은 몫 70,000 나→지은
  assert.deepEqual(r.final.transfers, []);
});


test('category totals sorted desc', () => {
  const r = settle(trip, sample);
  assert.deepEqual(r.byCat[0], { cat: 'car', amount: 120000 });
  assert.deepEqual(r.byCat[1], { cat: 'food', amount: 90000 });
});

test('dayIndex counts from trip start, pre-trip is 0', () => {
  assert.equal(dayIndex('2026-12-12', '2026-12-12'), 1);
  assert.equal(dayIndex('2026-12-12', '2026-12-14'), 3);
  assert.equal(dayIndex('2026-12-12', 'pre'), 0);
});

test('three people: everyone shares, nets and transfers', () => {
  const r = settle({ ...trio, fundPerPerson: 0 }, [
    { amount: 90000, cat: 'food', payer: 0, share: 'both' },
    { amount: 24000, cat: 'cafe', payer: 1, share: 'both' },
  ]);
  assert.deepEqual(r.final.net, [52000, -14000, -38000]);
  // B owes both payers; A's debt to me is reduced by what I owe A.
  assert.deepEqual(r.final.transfers, [{ from: 1, to: 0, amount: 22000 }, { from: 2, to: 0, amount: 30000 }, { from: 2, to: 1, amount: 8000 }]);
  assert.equal(r.final.merged, false);
  assert.equal(r.hasFund, false);
});

test('three people: subset share leaves the others out', () => {
  const r = settle({ ...trio, fundPerPerson: 0 }, [{ amount: 24000, cat: 'cafe', payer: 1, share: [0, 1] }]);
  assert.deepEqual(r.personal.owed, [12000, 12000, 0]);
  assert.deepEqual(r.final.net, [-12000, 12000, 0]);
});

test('three people: indivisible amounts still add up to zero', () => {
  const r = settle({ ...trio, fundPerPerson: 0 }, [{ amount: 10000, cat: 'food', payer: 0, share: 'both' }]);
  assert.equal(sumAll(r.final.net), 0);
  assert.equal(sumAll(r.final.transfers.map((t) => t.amount)), r.final.net[0]);
});

test('three people: fund total and leftovers go back from the holder', () => {
  const r = settle(trio, [{ amount: 90000, cat: 'food', payer: 'fund', share: 'both' }]);
  assert.equal(r.fund.total, 150000);
  assert.deepEqual(r.fund.refund, [20000, 20000, 20000]);
  assert.deepEqual(r.final.fundNet, [-40000, 20000, 20000]);
  assert.equal(r.hasFund, true);
});

test('three people: third person can hold the fund', () => {
  const r = settle({ ...trio, fundHolder: 2 }, []);
  assert.equal(r.final.holder, 2);
  assert.deepEqual(r.final.fundNet, [50000, 50000, -100000]);
});

const clears = (r) => {
  const left = [...r.final.net];
  r.final.transfers.forEach((t) => { assert.ok(t.amount > 0); left[t.from] += t.amount; left[t.to] -= t.amount; });
  assert.deepEqual(left.map((n) => n + 0), left.map(() => 0));
};

test('a friend who paid is paid back directly, also with a fund', () => {
  const r = settle(trio, [
    { amount: 90000, cat: 'food', payer: 'fund', share: 'both' },
    { amount: 30000, cat: 'cafe', payer: 1, share: 'both' },
  ]); // I hold 60,000 of the fund: 20,000 back to each; both of us owe A 10,000
  assert.deepEqual(r.final.transfers, [{ from: 0, to: 1, amount: 30000 }, { from: 0, to: 2, amount: 20000 }, { from: 2, to: 1, amount: 10000 }]);
  clears(r);
});

test('uneven amounts: what is sent always matches the totals', () => {
  for (let i = 1; i < 60; i += 1) {
    const r = settle({ ...trio, fundPerPerson: 1000 + i }, [
      { amount: 1001 * i, cat: 'food', payer: 0, share: 'both' }, { amount: 707 * i, cat: 'food', payer: 1, share: 'both' },
      { amount: 333 * i, cat: 'food', payer: 2, share: [0, 2] }, { amount: 100 * i + 1, cat: 'food', payer: 'fund', share: 'both' }]);
    clears(r);
    const P = r.personal;
    r.final.net.forEach((n, p) => assert.ok(Math.abs(n - (P.paid[p] - P.owed[p] + r.final.fundNet[p])) <= 3));
  }
});

test('ten people: too many pairs to list, so transfers are merged to at most n-1', () => {
  const people = Array.from({ length: 10 }, (_, i) => 'p' + i);
  const ex = people.map((_, i) => ({ amount: 1000 * (i * i + 7) + i, cat: 'etc', payer: i, share: i % 3 ? 'both' : [0, i === 0 ? 4 : i, 5] }));
  const r = settle({ ...trio, people, fundPerPerson: 0 }, ex);
  const left = [...r.final.net];
  r.final.transfers.forEach((t) => { assert.ok(t.amount > 0); left[t.from] += t.amount; left[t.to] -= t.amount; });
  assert.deepEqual(left.map((n) => n + 0), Array(10).fill(0));
  assert.ok(r.final.transfers.length <= 9);
  assert.equal(r.final.merged, true);
});

test('fund label: left over, overspent, uneven', () => {
  const of = (list) => fundLabel(settle(trip, list).fund);
  assert.equal(of([{ amount: 122000, cat: 'food', payer: 'fund', share: 'both' }]), '공금 남은 돈 78,000 (인당 39,000)');
  assert.equal(of([{ amount: 250000, cat: 'stay', payer: 'fund', share: 'both' }]), '공금 초과 50,000 (인당 25,000)');
  assert.equal(of([{ amount: 150000, cat: 'shop', payer: 'fund', share: 0 }]), '공금 남은 돈 50,000');
});

/* ---------- share text ---------- */
const ACCOUNT = '테스트은행 000-00-000000 홍길동';
const noFund = { ...trio, fundPerPerson: 0 };

test('share text: what each person sends and my account, nothing else', () => {
  const r = settle(noFund, [
    { amount: 90000, cat: 'food', payer: 0, share: 'both' },
    { amount: 24000, cat: 'cafe', payer: 1, share: 'both' },
  ]);
  assert.equal(shareText(noFund, r, ACCOUNT), `🍅 부산 여행 정산\n\nA 22,000원\nB 30,000원\n\n보낼 계좌\n${ACCOUNT}\n\n서로 보낼 돈\nB → A 8,000원`);
});

test('share text: no account saved leaves the account part out', () => {
  const r = settle(noFund, [{ amount: 90000, cat: 'food', payer: 0, share: 'both' }]);
  assert.equal(shareText(noFund, r, ''), '🍅 부산 여행 정산\n\nA → 나 30,000원\nB → 나 30,000원');
});

test('share text: my account is not shown when nobody sends to me', () => {
  const r = settle(noFund, [{ amount: 90000, cat: 'food', payer: 1, share: 'both' }]);
  const text = shareText(noFund, r, ACCOUNT);
  assert.match(text, /나 → A 30,000원\nB → A 30,000원/);
  assert.ok(!text.includes(ACCOUNT));
});

test('share text: transfers to someone else name the receiver', () => {
  const four = { name: '약속', date: '2026-12-19', people: ['나', 'A', 'B', 'C'], fundPerPerson: 0 };
  const r = settle(four, [
    { amount: 20000, cat: 'etc', payer: 0, share: 2 },
    { amount: 10000, cat: 'etc', payer: 1, share: 3 },
  ]);
  assert.match(shareText(four, r, ACCOUNT), /^🧾 약속 정산\n\nB 20,000원\n\n보낼 계좌\n.+\n\n서로 보낼 돈\nC → A 10,000원$/);
});

test('share text: nothing to send', () => {
  assert.equal(shareText(noFund, settle(noFund, []), ACCOUNT), '🍅 부산 여행 정산\n\n주고받을 돈 없음');
});

test('account label: names the owner when some money goes to someone else', () => {
  const only = settle(noFund, [{ amount: 90000, cat: 'food', payer: 0, share: 'both' }]);
  const mixed = settle(noFund, [{ amount: 90000, cat: 'food', payer: 0, share: 'both' }, { amount: 24000, cat: 'cafe', payer: 1, share: 'both' }]);
  assert.equal(accountLabel(noFund, only), '보낼 계좌');
  assert.equal(accountLabel(noFund, mixed), '내 계좌');
  assert.equal(accountLabel({ ...noFund, people: ['윤', 'A', 'B'] }, mixed), '윤 계좌');
});

test('merged transfers do not pick up stray 1-won lines from rounding', () => {
  const people = ['a', 'b', 'c', 'd', 'e', 'f'];
  const r = settle({ ...noFund, people }, [2000, 13000, 16000, 10000, 18000, 35000].map((amount, payer) => ({ amount, cat: 'etc', payer, share: 'both' })));
  assert.equal(r.final.merged, true);
  r.final.transfers.forEach((t) => assert.ok(t.amount > 10, JSON.stringify(t)));
  clears(r);
});
