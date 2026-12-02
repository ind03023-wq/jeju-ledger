const test = require('node:test');
const assert = require('node:assert/strict');
const { settle, dayIndex, summaryText } = require('./calc.js');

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
  assert.deepEqual(r.personal.transfer, { from: 1, to: 0, amount: 49000 });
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
  assert.equal(r.personal.transfer, null);
  assert.deepEqual(r.fund.refund, [100000, 100000]);
});

test('fund paying one person only shrinks that person refund', () => {
  const r = settle(trip, [{ amount: 30000, cat: 'shop', payer: 'fund', share: 0 }]);
  assert.deepEqual(r.fund.refund, [70000, 100000]);
  assert.equal(r.personal.transfer, null);
});

test('fund overspent: negative refund split evenly', () => {
  const r = settle(trip, [{ amount: 250000, cat: 'stay', payer: 'fund', share: 'both' }]);
  assert.equal(r.fund.left, -50000);
  assert.deepEqual(r.fund.refund, [-25000, -25000]);
});

test('odd amount split rounds to won', () => {
  const r = settle(trip, [{ amount: 10001, cat: 'food', payer: 0, share: 'both' }]);
  assert.deepEqual(r.personal.transfer, { from: 1, to: 0, amount: 5001 });
});

test('pre-trip and in-trip personal payments both count', () => {
  const r = settle(trip, [
    { amount: 180000, cat: 'flight', payer: 0, share: 'both', date: 'pre' },
    { amount: 200000, cat: 'stay', payer: 1, share: 'both', date: 'pre' },
    { amount: 10000, cat: 'food', payer: 0, share: 'both', date: '2026-12-13' },
  ]);
  assert.deepEqual(r.personal.transfer, { from: 0, to: 1, amount: 5000 });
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
  assert.deepEqual(r.personal.diff, [r.personal.transfer.amount, -r.personal.transfer.amount]);
});

test('share text: transfer, personal table, fund, total', () => {
  const t = { ...trip, name: '제주 여행' };
  const text = summaryText(t, settle(t, sample));
  assert.match(text, /제주 여행 정산 \(12\/12~12\/14\)/);
  assert.match(text, /지은 → 나 49,000원/);
  assert.match(text, /나 낸 돈 120,000 \/ 내 몫 71,000/);
  assert.match(text, /지은 낸 돈 40,000 \/ 내 몫 89,000/);
  assert.match(text, /공금 200,000원 · 146,000 사용 · 54,000 남음/);
  assert.match(text, /나 27,000 돌려받기 · 지은 27,000 돌려받기/);
  assert.match(text, /총 지출 306,000원/);
});

test('share text: no transfer and fund owed', () => {
  const r = settle(trip, [{ amount: 150000, cat: 'shop', payer: 'fund', share: 0 }]);
  const text = summaryText({ ...trip, name: '제주 여행' }, r);
  assert.match(text, /주고받을 돈 없음/);
  assert.match(text, /나 50,000 더 내기 · 지은 100,000 돌려받기/);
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
