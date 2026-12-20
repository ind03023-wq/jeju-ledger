// Draws the settlement as a PNG (canvas only, works offline).
(function (root) {
  const W = 360;          // logical width
  const SCALE = 3;        // 1080px output
  const PAD = 22;
  const MAX_ITEMS = 20;
  const FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif';
  const C = {
    bg: '#ffffff', text: '#191c22', sub: '#6b7280', line: '#e5e7eb', soft: '#f3f4f6',
    accent: '#e8662a', fund: '#2f8a5e', danger: '#c93a3a', white: '#ffffff',
  };
  const won = (n) => Math.round(n).toLocaleString('ko-KR');

  function font(ctx, size, weight) { ctx.font = `${weight || 400} ${size}px ${FONT}`; }
  function text(ctx, s, x, y, opt) {
    const o = opt || {};
    font(ctx, o.size || 13, o.weight);
    ctx.fillStyle = o.color || C.text;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(s, x, y);
  }
  function roundRect(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function hr(ctx, x1, x2, y, color) {
    ctx.fillStyle = color; ctx.fillRect(x1, y, x2 - x1, 1);
  }

  function fit(ctx, s, size, weight, max) {
    font(ctx, size, weight);
    if (ctx.measureText(s).width <= max) return s;
    const chars = [...s];
    while (chars.length && ctx.measureText(chars.join('') + '…').width > max) chars.pop();
    return chars.join('') + '…';
  }

  function drawTitle(ctx, d, y) {
    const { trip, r, md } = d;
    const right = W - PAD;
    const when = trip.date ? md(trip.date) : `${md(trip.start)} ~ ${md(trip.end)}`;
    text(ctx, fit(ctx, `${trip.date ? '🧾' : '🍊'} ${trip.name} 정산`, 19, 800, W - PAD * 2 - 90), PAD, y, { size: 19, weight: 800 });
    text(ctx, when, right, y, { size: 12, color: C.sub, align: 'right' });
    text(ctx, `총 ${won(r.total)}원${d.perHead ? ` · 인당 ${won(d.perHead)}원` : ''}`, PAD, y + 20, { size: 12, color: C.sub });
    return y + 34;
  }

  // Account line at the bottom of the orange card.
  function drawAccount(ctx, account, bottom) {
    if (!account) return;
    const x = PAD + 16, xr = W - PAD - 16;
    hr(ctx, x, xr, bottom - 32, 'rgba(255,255,255,.35)');
    text(ctx, '보낼 계좌', x, bottom - 12, { size: 11, color: 'rgba(255,255,255,.85)' });
    text(ctx, fit(ctx, account, 13, 700, xr - x - 58), xr, bottom - 12, { size: 13, weight: 700, color: C.white, align: 'right' });
  }

  // Two people with a fund: one transfer and a side-by-side +/- table.
  function drawPair(ctx, d, top) {
    const { trip, r } = d;
    const [a, b] = trip.people.map((n) => fit(ctx, n, 11, 400, 76));
    const P = r.personal, F = r.fund, FN = r.final, send = FN.transfers[0];
    const right = W - PAD;
    const colA = right - 84, colB = right;
    let y = top;
    // Final card
    const rows = [
      ['개인 결제', null, FN.personalNet],
      [Calc.fundLabel(F).replace(/ \(.*\)$/, ''), (Calc.fundLabel(F).match(/\((.*)\)$/) || [])[1], FN.fundNet],
    ];
    const cardH = 136 + rows.reduce((h, row) => h + (row[1] ? 34 : 20), 0) + (d.account ? 30 : 0);
    roundRect(ctx, PAD, y, W - PAD * 2, cardH, 16, C.accent);
    const cx = PAD + 16, cr = right - 16, ca = cr - 84;
    let cy = y + 26;
    const head = send ? `최종 정산 · ${trip.people[send.from]} → ${trip.people[send.to]}` : '최종 정산';
    text(ctx, head, cx, cy, { size: 13, weight: 600, color: C.white });
    cy += 36;
    text(ctx, send ? `${won(send.amount)}원` : '주고받을 돈 없음', cx, cy, { size: send ? 32 : 22, weight: 800, color: C.white });
    cy += 14;
    hr(ctx, cx, cr, cy, 'rgba(255,255,255,.35)');
    cy += 16;
    text(ctx, '+ 받을 돈 · − 줄 돈', cx, cy, { size: 10, color: 'rgba(255,255,255,.85)' });
    text(ctx, a, ca, cy, { size: 11, color: 'rgba(255,255,255,.85)', align: 'right' });
    text(ctx, b, cr, cy, { size: 11, color: 'rgba(255,255,255,.85)', align: 'right' });
    rows.forEach(([label, sub, v]) => {
      cy += 20;
      text(ctx, label, cx, cy, { size: 13, color: C.white });
      text(ctx, Calc.signedWon(v[0]), ca, cy, { size: 13, weight: 700, color: C.white, align: 'right' });
      text(ctx, Calc.signedWon(v[1]), cr, cy, { size: 13, weight: 700, color: C.white, align: 'right' });
      if (sub) { cy += 14; text(ctx, `(${sub})`, cx, cy, { size: 11, color: 'rgba(255,255,255,.85)' }); }
    });
    cy += 10;
    hr(ctx, cx, cr, cy, 'rgba(255,255,255,.35)');
    cy += 18;
    text(ctx, '합계', cx, cy, { size: 13, weight: 700, color: C.white });
    text(ctx, Calc.signedWon(FN.net[0]), ca, cy, { size: 14, weight: 800, color: C.white, align: 'right' });
    text(ctx, Calc.signedWon(FN.net[1]), cr, cy, { size: 14, weight: 800, color: C.white, align: 'right' });
    drawAccount(ctx, d.account, y + cardH);
    y += cardH + 12;

    // Personal payments
    const secX = PAD + 14;
    roundRect(ctx, PAD, y, W - PAD * 2, 96, 14, null, C.line);
    let sy = y + 24;
    text(ctx, '개인 결제', secX, sy, { size: 14, weight: 700 });
    text(ctx, a, colA - 14, sy, { size: 12, color: C.sub, align: 'right' });
    text(ctx, b, colB - 14, sy, { size: 12, color: C.sub, align: 'right' });
    [['결제한 돈', P.paid], ['내야 할 돈', P.owed]].forEach(([label, v]) => {
      sy += 26;
      text(ctx, label, secX, sy, { size: 13, color: C.sub });
      text(ctx, won(v[0]), colA - 14, sy, { size: 14, weight: 600, align: 'right' });
      text(ctx, won(v[1]), colB - 14, sy, { size: 14, weight: 600, align: 'right' });
    });
    return y + 96 + 10;
  }

  // Any other group: transfers, then one row per person.
  function drawGroup(ctx, d, top) {
    const { trip, r } = d;
    const names = trip.people, P = r.personal, FN = r.final;
    const right = W - PAD, x = PAD + 16, xr = right - 16;
    let y = top;
    const sends = FN.transfers;
    const heroH = 44 + Math.max(1, sends.length) * 28 + (d.account ? 30 : 0);
    roundRect(ctx, PAD, y, W - PAD * 2, heroH, 16, C.accent);
    text(ctx, '보낼 돈', x, y + 26, { size: 13, weight: 600, color: C.white });
    if (!sends.length) text(ctx, '주고받을 돈 없음', x, y + 54, { size: 20, weight: 800, color: C.white });
    sends.forEach((s, i) => {
      const yy = y + 54 + i * 28;
      text(ctx, fit(ctx, `${names[s.from]} → ${names[s.to]}`, 17, 700, 160), x, yy, { size: 17, weight: 700, color: C.white });
      text(ctx, `${won(s.amount)}원`, xr, yy, { size: 17, weight: 800, color: C.white, align: 'right' });
    });
    drawAccount(ctx, d.account, y + heroH);
    y += heroH + 12;

    const cols = [['결제한 돈', (p) => won(P.paid[p])], ['내야 할 돈', (p) => won(P.owed[p])],
      ...(r.hasFund ? [['공금', (p) => Calc.signedWon(FN.fundNet[p])]] : []), ['합계', (p) => Calc.signedWon(FN.net[p])]];
    const colW = r.hasFund ? 64 : 74;
    const wide = [...P.paid, ...P.owed, ...FN.net, ...FN.fundNet].some((v) => Math.abs(v) >= 1000000);
    const size = !r.hasFund ? 12 : wide ? 10.5 : 11.5;
    const colX = (i) => right - 12 - (cols.length - 1 - i) * colW;
    const tableH = 50 + names.length * 23;
    roundRect(ctx, PAD, y, W - PAD * 2, tableH, 14, null, C.line);
    cols.forEach(([label], i) => text(ctx, label, colX(i), y + 22, { size: 11, color: C.sub, align: 'right' }));
    names.forEach((n, p) => {
      const yy = y + 45 + p * 23;
      text(ctx, fit(ctx, n, 12, 600, colX(0) - colW - PAD - 10), PAD + 12, yy, { size: 12, weight: 600 });
      cols.forEach(([, value], i) => {
        const last = i === cols.length - 1, net = FN.net[p];
        text(ctx, value(p), colX(i), yy, { size, weight: last ? 700 : 400, align: 'right',
          color: last && net ? (net > 0 ? C.fund : C.danger) : C.text });
      });
    });
    text(ctx, '합계가 +면 받을 돈, −면 줄 돈', PAD + 12, y + tableH - 10, { size: 10, color: C.sub });
    return y + tableH + 10;
  }

  function drawItems(ctx, items, y) {
    const shown = items.slice(0, MAX_ITEMS), more = items.length - shown.length;
    const h = 18 + (shown.length + (more ? 1 : 0)) * 24;
    roundRect(ctx, PAD, y, W - PAD * 2, h, 14, null, C.line);
    shown.forEach((it, i) => {
      const yy = y + 26 + i * 24;
      text(ctx, fit(ctx, `${it.name} · ${it.who} 결제`, 13, 400, 200), PAD + 14, yy, { size: 13 });
      text(ctx, won(it.amount), W - PAD - 14, yy, { size: 13, weight: 600, align: 'right' });
    });
    if (more) text(ctx, `외 ${more}건`, PAD + 14, y + 26 + shown.length * 24, { size: 12, color: C.sub });
    return y + h + 10;
  }

  function drawFund(ctx, d, y) {
    const { trip, r } = d;
    const F = r.fund, FN = r.final, right = W - PAD, secX = PAD + 14;
    roundRect(ctx, PAD, y, W - PAD * 2, 74, 14, null, C.line);
    let fy = y + 24;
    text(ctx, '공금', secX, fy, { size: 14, weight: 700 });
    text(ctx, F.left >= 0 ? `${won(F.left)}원 남음` : `${won(-F.left)}원 초과`, right - 14, fy, { size: 12, color: C.sub, align: 'right' });
    fy += 12;
    const barW = W - PAD * 2 - 28;
    roundRect(ctx, secX, fy, barW, 8, 4, C.soft);
    const pct = F.total ? Math.min(1, F.spent / F.total) : 0;
    if (pct > 0) roundRect(ctx, secX, fy, Math.max(8, barW * pct), 8, 4, F.left < 0 ? C.danger : C.fund);
    fy += 24;
    text(ctx, `${won(F.spent)} / ${won(F.total)}원 사용 · ${trip.people[FN.holder]} 보관`, secX, fy, { size: 12, color: C.sub });
    return y + 74 + 10;
  }

  // Categories (two columns)
  function drawCats(ctx, cats, y) {
    const secX = PAD + 14;
    const h = 18 + Math.ceil(cats.length / 2) * 22;
    roundRect(ctx, PAD, y, W - PAD * 2, h, 14, null, C.line);
    const half = (W - PAD * 2 - 28 - 14) / 2;
    cats.forEach((c, i) => {
      const x0 = secX + (i % 2) * (half + 14);
      const yy = y + 26 + Math.floor(i / 2) * 22;
      text(ctx, `${c.ico} ${c.name}`, x0, yy, { size: 12 });
      text(ctx, won(c.amount), x0 + half, yy, { size: 12, weight: 600, align: 'right' });
    });
    return y + h + 10;
  }

  // Draws everything top-down and returns the content height.
  function draw(ctx, d) {
    let y = drawTitle(ctx, d, PAD + 18);
    y = d.r.hasFund && d.trip.people.length === 2 ? drawPair(ctx, d, y) : drawGroup(ctx, d, y);
    if (d.r.hasFund) y = drawFund(ctx, d, y);
    if (d.cats.length) y = drawCats(ctx, d.cats, y);
    if (d.items.length) y = drawItems(ctx, d.items, y);
    text(ctx, '모임 가계부', W / 2, y + 14, { size: 10, color: C.sub, align: 'center' });
    return y + 26;
  }

  function render(data) {
    const height = Math.ceil(draw(document.createElement('canvas').getContext('2d'), data)); // measuring pass
    const out = document.createElement('canvas');
    out.width = W * SCALE; out.height = height * SCALE;
    const ctx = out.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, height);
    draw(ctx, data);
    return new Promise((resolve, reject) => out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png'));
  }

  root.SettleImage = { render };
})(self);
