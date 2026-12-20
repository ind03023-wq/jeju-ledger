(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof self !== 'undefined' ? self : this, function () {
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
  function settleFinal(trip, personal, fund) {
    const holder = trip.fundHolder || 0;
    const fundNet = fund.refund.map((v, p) => (p === holder ? v - fund.left : v));
    const net = personal.diff.map((v, p) => v + fundNet[p]);
    return { holder, personalNet: personal.diff, fundNet, net, transfers: toTransfers(net) };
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
      final: settleFinal(trip, personal, fund),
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

  // Short message for KakaoTalk: what each person sends, then my account.
  // Person 0 is the phone's owner, so the account only appears when someone sends to them.
  function shareText(trip, r, account) {
    const names = trip.people;
    const list = r.final.transfers;
    const toMe = !!account && list.some((t) => t.to === 0);
    const lines = list.map((t) => `${names[t.from]}${toMe && t.to === 0 ? '' : ` → ${names[t.to]}`} ${won(t.amount)}원`);
    return [`${trip.date ? '🧾' : '🍊'} ${trip.name} 정산`, '',
      ...(lines.length ? lines : ['주고받을 돈 없음']),
      ...(toMe ? ['', '보낼 계좌', account] : [])].join('\n');
  }

  return { settle, dayIndex, shareText, fundLabel, signedWon };
});
