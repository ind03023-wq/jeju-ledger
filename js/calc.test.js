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

test('share text: overspent fund shows 초과 with per-person half', () => {
  const ex = [{ amount: 250000, cat: 'stay', memo: '', payer: 'fund', share: 'both' }];
  const text = summaryText(t2, settle(t2, ex), ex, label);
  assert.match(text, /공금 초과 50,000 \(인당 25,000\): 나 \+25,000 · 지은 −25,000/);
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

const label = (e) => e.memo || e.cat;
const t2 = { ...trip, name: '제주 여행' };

test('share text: headline, who paid what, per-person burden, fund', () => {
  const ex = [
    { amount: 186000, cat: 'flight', memo: '항공', payer: 0, share: 'both' },
    { amount: 120000, cat: 'car', memo: '렌트카', payer: 0, share: 'both' },
    { amount: 240000, cat: 'stay', memo: '숙소', payer: 1, share: 'both' },
    { amount: 22000, cat: 'food', memo: '고기국수', payer: 1, share: 'both' },
    { amount: 18000, cat: 'shop', memo: '기념품', payer: 1, share: 1 },
    { amount: 122000, cat: 'food', memo: '', payer: 'fund', share: 'both' },
  ];
  const text = summaryText(t2, settle(t2, ex), ex, label);
  assert.match(text, /👉 최종: 나 → 지은 17,000원/);
  assert.match(text, /\(\+ 받을 돈 · − 줄 돈\)/);
  assert.match(text, /개인 결제: 나 \+22,000 · 지은 −22,000/);
  assert.match(text, /공금 남은 돈 78,000 \(인당 39,000\): 나 −39,000 · 지은 \+39,000/);
  assert.match(text, /합계: 나 −17,000 · 지은 \+17,000/);
  assert.doesNotMatch(text, /공금 남은 돈: 나 →/);
  assert.match(text, /나: 항공 186,000 \+ 렌트카 120,000 = 306,000/);
  assert.match(text, /지은: 숙소 240,000 \+ 고기국수 22,000 \+ 기념품 18,000 = 280,000/);
  assert.match(text, /\[내야 할 돈\]\n나 284,000 · 지은 302,000/);
  assert.match(text, /\(지은만 쓴 것: 기념품 18,000\)/);
  assert.match(text, /\[공금 200,000원 · 나 보관\]\n122,000 사용 · 78,000 남음 → 39,000씩/);
  assert.doesNotMatch(text, /내 몫|더 냈|덜 냈/);
});

test('share text: no transfer, uneven fund refunds', () => {
  const ex = [{ amount: 150000, cat: 'shop', memo: '', payer: 'fund', share: 0 }];
  const text = summaryText(t2, settle(t2, ex), ex, label);
  assert.match(text, /👉 최종: 나 → 지은 100,000원/);
  assert.match(text, /공금 남은 돈 50,000: 나 −100,000 · 지은 \+100,000/);
  assert.match(text, /나 50,000 더 내기 · 지은 100,000 돌려받기/);
  assert.doesNotMatch(text, /\[각자 결제한 것\]/);
});

test('share text: more than 5 items collapse into "외 n건"', () => {
  const ex = Array.from({ length: 7 }, (_, i) => ({ amount: (i + 1) * 1000, cat: 'food', memo: 'x' + i, payer: 0, share: 'both' }));
  const text = summaryText(t2, settle(t2, ex), ex, label);
  assert.match(text, /나: x6 7,000 \+ x5 6,000 \+ x4 5,000 \+ x3 4,000 \+ x2 3,000 외 2건 = 28,000/);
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

/* ---------- 3+ people ---------- */
const sumAll = (v) => v.reduce((a, b) => a + b, 0);
const trio = { name: '부산', people: ['나', 'A', 'B'], fundPerPerson: 50000, fundHolder: 0, start: '2026-12-12', end: '2026-12-14' };

test('three people: everyone shares, nets and transfers', () => {
  const r = settle({ ...trio, fundPerPerson: 0 }, [
    { amount: 90000, cat: 'food', payer: 0, share: 'both' },
    { amount: 24000, cat: 'cafe', payer: 1, share: 'both' },
  ]);
  assert.deepEqual(r.final.net, [52000, -14000, -38000]);
  assert.deepEqual(r.final.transfers, [{ from: 2, to: 0, amount: 38000 }, { from: 1, to: 0, amount: 14000 }]);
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

test('ten people: transfers clear every balance in at most n-1 steps', () => {
  const people = Array.from({ length: 10 }, (_, i) => 'p' + i);
  const ex = people.map((_, i) => ({ amount: 1000 * (i * i + 7) + i, cat: 'etc', payer: i, share: i % 3 ? 'both' : [0, i === 0 ? 4 : i, 5] }));
  const r = settle({ ...trio, people, fundPerPerson: 0 }, ex);
  const left = [...r.final.net];
  r.final.transfers.forEach((t) => { assert.ok(t.amount > 0); left[t.from] += t.amount; left[t.to] -= t.amount; });
  assert.deepEqual(left.map((n) => n + 0), Array(10).fill(0));
  assert.ok(r.final.transfers.length <= 9);
});

test('share text for a split: transfers, total, no fund or dates range', () => {
  const split = { name: '토요일 약속', date: '2026-12-19', people: ['나', '희지', '민수'], fundPerPerson: 0 };
  const ex = [{ amount: 90000, memo: '고깃집', payer: 0, share: 'both' }, { amount: 24000, memo: '카페', payer: 1, share: [0, 1] }];
  const text = summaryText(split, settle(split, ex), ex, label);
  assert.match(text, /토요일 약속 정산 \(12\/19\)/);
  assert.match(text, /👉 민수 → 나 30,000원/);
  assert.match(text, /총 114,000원/);
  assert.match(text, /\(나·희지만 쓴 것: 카페 24,000\)/);
  assert.doesNotMatch(text, /공금|undefined|NaN/);
});

test('share text for a three-person trip lists every transfer and everyone', () => {
  const ex = [{ amount: 90000, cat: 'food', memo: '', payer: 'fund', share: 'both' }];
  const text = summaryText(trio, settle(trio, ex), ex, label);
  assert.match(text, /👉 나 → A 20,000원\n👉 나 → B 20,000원/);
  assert.match(text, /공금 남은 돈 60,000 \(인당 20,000\): 나 −40,000 · A \+20,000 · B \+20,000/);
});

test('trip without a fund does not mention it', () => {
  const t = { ...t2, fundPerPerson: 0 };
  assert.doesNotMatch(summaryText(t, settle(t, []), [], label), /공금/);
});
