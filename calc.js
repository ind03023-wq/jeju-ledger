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

  // Final: personal transfer + the fund holder handing back the other person's share of the fund.
  function settleFinal(trip, personal, fund) {
    const holder = trip.fundHolder === 1 ? 1 : 0;
    const other = 1 - holder;
    const otherRefund = fund.refund[other];
    const fundTransfer = otherRefund === 0 ? null
      : otherRefund > 0 ? { from: holder, to: other, amount: otherRefund }
      : { from: other, to: holder, amount: -otherRefund };
    // net0 > 0 means person 0 receives
    const fundNet0 = holder === 0 ? -otherRefund : otherRefund;
    const net0 = personal.diff[0] + fundNet0;
    return {
      holder,
      fundTransfer,
      personalNet: personal.diff,
      fundNet: [fundNet0, -fundNet0],
      net: [net0, -net0],
      transfer: toTransfer(net0),
    };
  }

  function settle(trip, expenses) {
    const catMap = expenses.reduce((acc, e) => ({ ...acc, [e.cat]: (acc[e.cat] || 0) + e.amount }), {});
    const byCat = Object.entries(catMap)
      .map(([cat, amount]) => ({ cat, amount }))
      .sort((a, b) => b.amount - a.amount);
    const fund = settleFund(trip, expenses);
    const personal = settlePersonal(expenses);
    return {
      total: sum(expenses),
      owed: owedBy(expenses).map(Math.round),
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
  const md = (iso) => { const [, m, d] = iso.split('-'); return `${Number(m)}/${Number(d)}`; };

  const signedWon = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + won(Math.abs(n));
  // "공금 남은 돈 78,000 (인당 39,000)" — per-person part only when both get the same.
  function fundLabel(F) {
    const head = F.left >= 0 ? `공금 남은 돈 ${won(F.left)}` : `공금 초과 ${won(-F.left)}`;
    return F.refund[0] === F.refund[1] && F.left !== 0 ? `${head} (인당 ${won(Math.abs(F.left) / 2)})` : head;
  }

  const MAX_ITEMS = 5;
  function itemLine(list, labelOf) {
    const sorted = [...list].sort((x, y) => y.amount - x.amount);
    const shown = sorted.slice(0, MAX_ITEMS).map((e) => `${labelOf(e)} ${won(e.amount)}`).join(' + ');
    const more = sorted.length > MAX_ITEMS ? ` 외 ${sorted.length - MAX_ITEMS}건` : '';
    return `${shown}${more} = ${won(sum(list))}`;
  }

  // Plain-text settlement summary for sharing (KakaoTalk, Messages).
  function summaryText(trip, r, expenses, labelOf) {
    const names = trip.people;
    const P = r.personal, F = r.fund;
    const personal = expenses.filter((e) => e.payer !== 'fund');
    const FN = r.final;
    const arrow = (t) => `${names[t.from]} → ${names[t.to]} ${won(t.amount)}`;
    const lines = [`🍊 ${trip.name} 정산 (${md(trip.start)}~${md(trip.end)})`];
    const pair = (v) => `${names[0]} ${signedWon(v[0])} · ${names[1]} ${signedWon(v[1])}`;
    lines.push(FN.transfer ? `👉 최종: ${arrow(FN.transfer)}원` : '👉 최종: 주고받을 돈 없음');
    lines.push('(+ 받을 돈 · − 줄 돈)');
    lines.push(`개인 결제: ${pair(FN.personalNet)}`);
    lines.push(`${fundLabel(F)}: ${pair(FN.fundNet)}`);
    lines.push(`합계: ${pair(FN.net)}`);

    if (personal.length) {
      lines.push('', '[각자 결제한 것]');
      PEOPLE.forEach((p) => {
        const mine = personal.filter((e) => e.payer === p);
        if (mine.length) lines.push(`${names[p]}: ${itemLine(mine, labelOf)}`);
      });
      lines.push('', '[1인 부담]', `${names[0]} ${won(P.owed[0])} · ${names[1]} ${won(P.owed[1])}`);
      PEOPLE.forEach((p) => {
        const only = personal.filter((e) => e.share === p);
        if (only.length) lines.push(`(${names[p]}만 쓴 것: ${only.map((e) => `${labelOf(e)} ${won(e.amount)}`).join(', ')})`);
      });
    }

    const used = `${won(F.spent)} 사용 · ${F.left >= 0 ? won(F.left) + ' 남음' : won(-F.left) + ' 초과'}`;
    const even = F.refund[0] === F.refund[1] && F.refund[0] >= 0;
    const refund = (p) => `${names[p]} ${won(Math.abs(F.refund[p]))} ${F.refund[p] >= 0 ? '돌려받기' : '더 내기'}`;
    lines.push('', `[공금 ${won(F.total)}원 · ${names[FN.holder]} 보관]`, even ? `${used} → ${won(F.refund[0])}씩` : `${used}\n${refund(0)} · ${refund(1)}`);
    return lines.join('\n');
  }

  return { settle, dayIndex, summaryText, fundLabel, signedWon };
});
