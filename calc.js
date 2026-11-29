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

  return { settle, dayIndex };
});
