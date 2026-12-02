// Draws the settlement as a PNG (canvas only, works offline).
(function (root) {
  const W = 360;          // logical width
  const SCALE = 3;        // 1080px output
  const PAD = 22;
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

  // Draws everything top-down and returns the content height.
  function draw(ctx, d) {
    const { trip, r, cats, md } = d;
    const [a, b] = trip.people;
    const P = r.personal, F = r.fund, FN = r.final;
    const right = W - PAD;
    const colA = right - 84, colB = right;
    let y = PAD + 18;

    text(ctx, `🍊 ${trip.name} 정산`, PAD, y, { size: 19, weight: 800 });
    text(ctx, `${md(trip.start)} ~ ${md(trip.end)}`, right, y, { size: 12, color: C.sub, align: 'right' });
    y += 20;
    text(ctx, `총 지출 ${won(r.total)}원`, PAD, y, { size: 12, color: C.sub });
    y += 14;

    // Final card
    const rows = [
      ['개인 결제', null, FN.personalNet],
      [Calc.fundLabel(F).replace(/ \(.*\)$/, ''), (Calc.fundLabel(F).match(/\((.*)\)$/) || [])[1], FN.fundNet],
    ];
    const cardH = 136 + rows.reduce((h, row) => h + (row[1] ? 34 : 20), 0);
    roundRect(ctx, PAD, y, W - PAD * 2, cardH, 16, C.accent);
    const cx = PAD + 16, cr = right - 16, ca = cr - 84;
    let cy = y + 26;
    const head = FN.transfer ? `최종 정산 · ${trip.people[FN.transfer.from]} → ${trip.people[FN.transfer.to]}` : '최종 정산';
    text(ctx, head, cx, cy, { size: 13, weight: 600, color: C.white });
    cy += 36;
    text(ctx, FN.transfer ? `${won(FN.transfer.amount)}원` : '주고받을 돈 없음', cx, cy, { size: FN.transfer ? 32 : 22, weight: 800, color: C.white });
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
    y += cardH + 12;

    // Personal payments
    const secX = PAD + 14;
    roundRect(ctx, PAD, y, W - PAD * 2, 96, 14, null, C.line);
    let sy = y + 24;
    text(ctx, '개인 결제', secX, sy, { size: 14, weight: 700 });
    text(ctx, a, colA - 14, sy, { size: 12, color: C.sub, align: 'right' });
    text(ctx, b, colB - 14, sy, { size: 12, color: C.sub, align: 'right' });
    [['낸 돈', P.paid], ['1인 부담', P.owed]].forEach(([label, v]) => {
      sy += 26;
      text(ctx, label, secX, sy, { size: 13, color: C.sub });
      text(ctx, won(v[0]), colA - 14, sy, { size: 14, weight: 600, align: 'right' });
      text(ctx, won(v[1]), colB - 14, sy, { size: 14, weight: 600, align: 'right' });
    });
    y += 96 + 10;

    // Fund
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
    y += 74 + 10;

    // Categories (two columns)
    if (cats.length) {
      const rowsN = Math.ceil(cats.length / 2);
      const h = 18 + rowsN * 22;
      roundRect(ctx, PAD, y, W - PAD * 2, h, 14, null, C.line);
      const half = (W - PAD * 2 - 28) / 2;
      cats.forEach((c, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const x0 = secX + col * (half + 14);
        const yy = y + 26 + row * 22;
        text(ctx, `${c.ico} ${c.name}`, x0, yy, { size: 12 });
        text(ctx, won(c.amount), x0 + half - 6, yy, { size: 12, weight: 600, align: 'right' });
      });
      y += h + 10;
    }

    text(ctx, '제주 가계부', W / 2, y + 14, { size: 10, color: C.sub, align: 'center' });
    return y + 26;
  }

  function render(data) {
    const big = document.createElement('canvas');
    big.width = W * SCALE; big.height = 1400 * SCALE;
    const ctx = big.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, 1400);
    const h = Math.ceil(draw(ctx, data));
    const out = document.createElement('canvas');
    out.width = W * SCALE; out.height = h * SCALE;
    out.getContext('2d').drawImage(big, 0, 0);
    return new Promise((resolve, reject) => out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png'));
  }

  root.SettleImage = { render };
})(self);
