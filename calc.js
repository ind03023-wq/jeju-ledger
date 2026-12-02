(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const PEOPLE = [0, 1];
  const sum = (list) => list.reduce((acc, e) => acc + e.amount, 0);

  function shareOf(expense, person) {
    if (expense.share === 'both') return expense.amount / 2;
    return expense.share === person ? expense.amount : 0;
  }
  const owedBy = (list) => PEOPLE.map((p) => list.reduce((acc, e) => acc + shareOf(e, p), 0));

  function toTransfer(net0) {
    const n = Math.round(net0);
    if (n === 0) return null;
    return n > 0 ? { from: 1, to: 0, amount: n } : { from: 0, to: 1, amount: -n };
  }

  // Fund: each person put in fundPerPerson; refund = what they put in minus their share of fund spending.
  function settleFund(trip, expenses) {
    const items = expenses.filter((e) => e.payer === 'fund');
    const spent = sum(items);
    const owed = owedBy(items);
    const left = trip.fundPerPerson * 2 - spent;
    const refund0 = Math.round(trip.fundPerPerson - owed[0]);
    return { total: trip.fundPerPerson * 2, spent, left, refund: [refund0, left - refund0] };
  }

  // Personal: only what each person paid with their own money (pre-trip or during the trip).
  function settlePersonal(expenses) {
    const items = expenses.filter((e) => e.payer !== 'fund');
    const paid = PEOPLE.map((p) => sum(items.filter((e) => e.payer === p)));
    const owed = owedBy(items);
    const net0 = Math.round(paid[0] - owed[0]);
    return { paid, owed: owed.map(Math.round), diff: [net0, -net0], transfer: toTransfer(net0) };
  }

  function settle(trip, expenses) {
    const catMap = expenses.reduce((acc, e) => ({ ...acc, [e.cat]: (acc[e.cat] || 0) + e.amount }), {});
    const byCat = Object.entries(catMap)
      .map(([cat, amount]) => ({ cat, amount }))
      .sort((a, b) => b.amount - a.amount);
    return {
      total: sum(expenses),
      owed: owedBy(expenses).map(Math.round),
      fund: settleFund(trip, expenses),
      personal: settlePersonal(expenses),
      byCat,
    };
  }

  function dayIndex(start, date) {
    if (date === 'pre') return 0;
    const ms = Date.parse(date + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z');
    return Math.round(ms / 86400000) + 1;
  }

  const won = (n) => Math.round(n).toLocaleString('ko-KR');
  const md = (iso) => { const [, m, d] = iso.split('-'); return `${Number(m)}/${Number(d)}`; };

  // Plain-text settlement summary for sharing (KakaoTalk, Messages).
  function summaryText(trip, r) {
    const [a, b] = trip.people;
    const P = r.personal, F = r.fund;
    const transfer = P.transfer
      ? `${trip.people[P.transfer.from]} → ${trip.people[P.transfer.to]} ${won(P.transfer.amount)}원`
      : '주고받을 돈 없음';
    const refund = (p) => `${trip.people[p]} ${won(Math.abs(F.refund[p]))} ${F.refund[p] >= 0 ? '돌려받기' : '더 내기'}`;
    return [
      `🍊 ${trip.name} 정산 (${md(trip.start)}~${md(trip.end)})`,
      '',
      '💳 개인 결제 정산',
      transfer,
      `· ${a} 낸 돈 ${won(P.paid[0])} / 내 몫 ${won(P.owed[0])}`,
      `· ${b} 낸 돈 ${won(P.paid[1])} / 내 몫 ${won(P.owed[1])}`,
      '',
      `💰 공금 ${won(F.total)}원 · ${won(F.spent)} 사용 · ${F.left >= 0 ? won(F.left) + ' 남음' : won(-F.left) + ' 초과'}`,
      `${refund(0)} · ${refund(1)}`,
      '',
      `총 지출 ${won(r.total)}원`,
    ].join('\n');
  }

  return { settle, dayIndex, summaryText };
});
