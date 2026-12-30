(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_PAIRS = 10; // more lines than this no longer fit the settle screen

  const sum = (list) => list.reduce((acc, e) => acc + e.amount, 0);
  const add = (list) => list.reduce((a, b) => a + b, 0);

  // share: 'both' = everyone, a person index = only that person, [indexes] = a subset.
  function shareOf(expense, person, count) {
    if (expense.share === 'both') return expense.amount / count;
    if (Array.isArray(expense.share)) return expense.share.includes(person) ? expense.amount / expense.share.length : 0;
    return expense.share === person ? expense.amount : 0;
  }
  const owedBy = (people, list) => people.map((_, p) => list.reduce((acc, e) => acc + shareOf(e, p, people.length), 0));

  // Rounds to whole won while keeping the sum exact (largest remainder first, earlier person on ties).
  function roundToSum(values, target) {
    const floors = values.map((v) => Math.floor(v + 1e-6));
    const order = values
      .map((v, i) => ({ i, rest: v - floors[i] }))
      .sort((x, y) => (Math.abs(x.rest - y.rest) < 1e-6 ? x.i - y.i : y.rest - x.rest));
    const bump = new Set(order.slice(0, Math.round(target - add(floors))).map((o) => o.i));
    return floors.map((v, i) => v + (bump.has(i) ? 1 : 0));
  }

  // Who sends what to whom: biggest debtor pays biggest creditor until every balance is zero.
  function toTransfers(net) {
    const balance = [...net];
    const out = [];
    for (;;) {
      const to = balance.indexOf(Math.max(...balance));
      const from = balance.indexOf(Math.min(...balance));
      const amount = Math.min(balance[to], -balance[from]);
      if (amount <= 0) return out;
      balance[to] -= amount;
      balance[from] += amount;
      out.push({ from, to, amount });
    }
  }

  // What each pair owes each other: every payment is owed to the person who paid it,
  // the fund is owed by its holder, and the two directions of a pair cancel out.
  function toPairs(trip, expenses) {
    const { people, fundPerPerson } = trip;
    const holder = trip.fundHolder || 0;
    const n = people.length;
    const owedTo = people.map((_, to) => owedBy(people, expenses.filter((e) => e.payer === to)));
    const fundOut = owedBy(people, expenses.filter((e) => e.payer === 'fund'));
    const fundBack = (from, to) => (from === holder ? fundPerPerson - fundOut[to] : 0);
    const out = [];
    for (let a = 0; a < n; a += 1) {
      for (let b = a + 1; b < n; b += 1) {
        const amount = Math.round(owedTo[b][a] + fundBack(a, b) - owedTo[a][b] - fundBack(b, a)); // a sends b
        if (amount) out.push(amount > 0 ? { from: a, to: b, amount } : { from: b, to: a, amount: -amount });
      }
    }
    return out.sort((x, y) => x.from - y.from || x.to - y.to);
  }

  // Fund: each person put in fundPerPerson; refund = what they put in minus their share of fund spending.
  function settleFund(trip, expenses) {
    const items = expenses.filter((e) => e.payer === 'fund');
    const spent = sum(items);
    const total = trip.fundPerPerson * trip.people.length;
    const left = total - spent;
    const refund = roundToSum(owedBy(trip.people, items).map((v) => trip.fundPerPerson - v), left);
    return { total, spent, left, refund };
  }

  // Personal: only what each person paid with their own money (pre-trip or during the trip).
  function settlePersonal(trip, expenses) {
    const items = expenses.filter((e) => e.payer !== 'fund');
    const paid = trip.people.map((_, p) => sum(items.filter((e) => e.payer === p)));
    const owed = owedBy(trip.people, items);
    const diff = roundToSum(paid.map((v, p) => v - owed[p]), 0);
    return { paid, owed: owed.map(Math.round), diff, transfers: toTransfers(diff) };
  }

  // Final: personal balance + the fund holder handing back everyone else's share of the fund.
  // Each person sends to whoever paid for them. Only when that list gets too long is it merged into fewer transfers.
  function settleFinal(trip, expenses, personal, fund) {
    const holder = trip.fundHolder || 0;
    const fundNet = fund.refund.map((v, p) => (p === holder ? v - fund.left : v));
    const base = { holder, personalNet: personal.diff, fundNet };
    const exact = personal.diff.map((v, p) => v + fundNet[p]);
    const pairs = trip.people.length === 2 ? [] : toPairs(trip, expenses);
    const merged = pairs.length > MAX_PAIRS;
    if (merged || trip.people.length === 2) return { ...base, net: exact, transfers: toTransfers(exact), merged };
    const net = trip.people.map((_, p) => sum(pairs.filter((t) => t.to === p)) - sum(pairs.filter((t) => t.from === p)));
    return { ...base, net, transfers: pairs, merged };
  }

  function settle(trip, expenses) {
    const catMap = expenses.reduce((acc, e) => ({ ...acc, [e.cat]: (acc[e.cat] || 0) + e.amount }), {});
    const byCat = Object.entries(catMap)
      .map(([cat, amount]) => ({ cat, amount }))
      .sort((a, b) => b.amount - a.amount);
    const fund = settleFund(trip, expenses);
    const personal = settlePersonal(trip, expenses);
    return {
      total: sum(expenses),
      owed: owedBy(trip.people, expenses).map(Math.round),
      hasFund: fund.total > 0 || fund.spent > 0,
      fund,
      personal,
      final: settleFinal(trip, expenses, personal, fund),
      byCat,
    };
  }

  function dayIndex(start, date) {
    if (date === 'pre') return 0;
    const ms = Date.parse(date + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z');
    return Math.round(ms / 86400000) + 1;
  }

  const won = (n) => Math.round(n).toLocaleString('ko-KR');

  const signedWon = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + won(Math.abs(n));
  // "공금 남은 돈 78,000 (인당 39,000)" — per-person part only when everyone gets the same.
  function fundLabel(F) {
    const head = F.left >= 0 ? `공금 남은 돈 ${won(F.left)}` : `공금 초과 ${won(-F.left)}`;
    const same = F.refund.every((v) => v === F.refund[0]);
    return same && F.left !== 0 ? `${head} (인당 ${won(Math.abs(F.refund[0]))})` : head;
  }

  // Says whose account it is when not all of the money goes there.
  function accountLabel(trip, r) {
    if (r.final.transfers.every((t) => t.to === 0)) return '보낼 계좌';
    return trip.people[0] === '나' ? '내 계좌' : `${trip.people[0]} 계좌`;
  }

  // Short message for KakaoTalk: what each person sends me, my account, then what the others send each other.
  // Person 0 is the phone's owner, so the account only appears when someone sends to them.
  function shareText(trip, r, account) {
    const names = trip.people;
    const list = r.final.transfers;
    const toMe = !!account && list.some((t) => t.to === 0);
    const named = (t) => `${names[t.from]} → ${names[t.to]} ${won(t.amount)}원`;
    const mine = list.filter((t) => t.to === 0).map((t) => `${names[t.from]} ${won(t.amount)}원`);
    const others = list.filter((t) => t.to !== 0).map(named);
    const lines = toMe ? mine : list.map(named);
    return [`${trip.date ? '🧾' : '🍅'} ${trip.name} 정산`, '',
      ...(lines.length ? lines : ['주고받을 돈 없음']),
      ...(toMe ? ['', '보낼 계좌', account] : []),
      ...(toMe && others.length ? ['', '서로 보낼 돈', ...others] : [])].join('\n');
  }

  return { settle, dayIndex, shareText, accountLabel, fundLabel, signedWon };
});
