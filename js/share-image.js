// Draws the settlement as a PNG (canvas only, works offline).
(function (root) {
  const W = 360;          // logical width
  const SCALE = 3;        // 1080px output
  const PAD = 18;
  const MAX_ITEMS = 20;
  const FONT = 'ui-rounded, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif';
  const C = {
    bg: '#ffffff', text: '#174a2e', sub: '#4c6d59', line: '#cfe0d5', soft: '#efe9b8',
    accent: '#d8241f', fund: '#2f8a5e', danger: '#c93a3a', ink: '#1c6b41', label: '#f3eb9c',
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
  function dots(ctx, y) {
    ctx.fillStyle = C.line;
    for (let x = PAD + 14; x < W - PAD - 14; x += 5) ctx.fillRect(x, y, 2, 2);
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

  // Spikes down the sides of the label: [distance from the edge, height %].
  const TORN_R = [[0, 0], [9, 4.5], [2, 12.5], [8, 16.3], [2, 23.1], [10, 29.2], [2, 34.1], [8, 37.5], [1, 45.0], [11, 51.5], [1, 54.7], [9, 62.3], [2, 67.6], [11, 73.1], [1, 78.6], [11, 83.0], [2, 87.9], [11, 95.4], [3, 100]];
  const TORN_L = [[3, 0], [9, 4.1], [3, 11.7], [7, 17.5], [1, 21.4], [10, 28.7], [1, 33.4], [7, 38.2], [3, 44.3], [11, 49.6], [1, 54.7], [10, 61.0], [0, 67.1], [10, 72.2], [1, 78.7], [8, 84.7], [0, 87.8], [7, 95.4], [2, 100]];
  const CALYX = 'M50 20L56 19C55 24 55 26 57 28C64 27 70 29 74 33C77 35 80 36 82 41C77 40 75 38 72 37C70 36 68 36 67 36C69 40 71 44 71 49C65 46 62 42 59 38C56 40 54 43 53 46C50 44 49 41 48 38C43 39 40 44 33 45C35 41 39 38 41 35C37 35 33 34 28 36C32 30 40 27 49 28C51 26 51 23 50 20Z';
  const TITLE_H = 48;
  function star(ctx, cx, cy, size, outline) {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = (Math.PI * i) / 5 - Math.PI / 2, k = i % 2 ? size * 0.45 : size;
      ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * k, cy + Math.sin(a) * k);
    }
    ctx.closePath();
    ctx.lineWidth = 1.3; ctx.strokeStyle = C.ink; ctx.fillStyle = C.ink;
    if (outline) ctx.stroke(); else ctx.fill();
  }
  // The one lemon label: torn sides, name, totals, tomato. Returns where its content starts.
  function drawLabel(ctx, d, top, contentH) {
    const { trip, r, md } = d;
    const h = contentH + TITLE_H, left = PAD - 6, right = W - PAD + 6;
    ctx.beginPath();
    TORN_R.forEach(([dx, y], i) => ctx[i ? 'lineTo' : 'moveTo'](right - dx, top + (h * y) / 100));
    [...TORN_L].reverse().forEach(([dx, y]) => ctx.lineTo(left + dx, top + (h * y) / 100));
    ctx.closePath();
    ctx.fillStyle = C.label; ctx.fill();
    const x = PAD + 16, when = trip.date ? md(trip.date) : `${md(trip.start)} ~ ${md(trip.end)}`;
    const name = fit(ctx, trip.name, 17, 800, W - PAD * 2 - 125);
    text(ctx, name, x, top + 28, { size: 17, weight: 800, color: C.ink });
    const after = x + ctx.measureText(name).width;
    star(ctx, after + 11, top + 22, 5.5, true); star(ctx, after + 21, top + 26, 3.5, false);
    text(ctx, `${when} · 총 ${won(r.total)}원${d.perHead ? ` · 인당 ${won(d.perHead)}원` : ''}`, x, top + 44, { size: 11, color: C.ink });
    ctx.save();
    ctx.translate(W - PAD - 16 - 48, top - 2); ctx.scale(0.55, 0.55);
    ctx.beginPath(); ctx.ellipse(50, 59, 38, 31, 0, 0, Math.PI * 2); ctx.fillStyle = C.accent; ctx.fill();
    ctx.fillStyle = C.ink; ctx.fill(new Path2D(CALYX));
    ctx.restore();
    return top + TITLE_H;
  }

  // Account line at the bottom of the label card.
  function drawAccount(ctx, { account, trip, r }, bottom) {
    if (!account) return;
    const x = PAD + 16, xr = W - PAD - 16;
    hr(ctx, x, xr, bottom - 32, 'rgba(28,107,65,.35)');
    const label = fit(ctx, Calc.accountLabel(trip, r), 11, 400, 90);
    text(ctx, label, x, bottom - 12, { size: 11, color: '#3f7d58' });
    const room = xr - x - ctx.measureText(label).width - 10;
    text(ctx, fit(ctx, account, 13, 700, room), xr, bottom - 12, { size: 13, weight: 700, color: C.ink, align: 'right' });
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
    y = drawLabel(ctx, d, y, cardH);
    const cx = PAD + 16, cr = right - 16, ca = cr - 84;
    let cy = y + 26;
    const head = send ? `최종 정산 · ${trip.people[send.from]} → ${trip.people[send.to]}` : '최종 정산';
    text(ctx, head, cx, cy, { size: 13, weight: 600, color: C.ink });
    cy += 36;
    text(ctx, send ? `${won(send.amount)}원` : '주고받을 돈 없음', cx, cy, { size: send ? 32 : 22, weight: 800, color: C.ink });
    cy += 14;
    hr(ctx, cx, cr, cy, 'rgba(28,107,65,.35)');
    cy += 16;
    text(ctx, '+ 받을 돈 · − 줄 돈', cx, cy, { size: 10, color: '#3f7d58' });
    text(ctx, a, ca, cy, { size: 11, color: '#3f7d58', align: 'right' });
    text(ctx, b, cr, cy, { size: 11, color: '#3f7d58', align: 'right' });
    rows.forEach(([label, sub, v]) => {
      cy += 20;
      text(ctx, label, cx, cy, { size: 13, color: C.ink });
      text(ctx, Calc.signedWon(v[0]), ca, cy, { size: 13, weight: 700, color: C.ink, align: 'right' });
      text(ctx, Calc.signedWon(v[1]), cr, cy, { size: 13, weight: 700, color: C.ink, align: 'right' });
      if (sub) { cy += 14; text(ctx, `(${sub})`, cx, cy, { size: 11, color: '#3f7d58' }); }
    });
    cy += 10;
    hr(ctx, cx, cr, cy, 'rgba(28,107,65,.35)');
    cy += 18;
    text(ctx, '합계', cx, cy, { size: 13, weight: 700, color: C.ink });
    text(ctx, Calc.signedWon(FN.net[0]), ca, cy, { size: 14, weight: 800, color: C.ink, align: 'right' });
    text(ctx, Calc.signedWon(FN.net[1]), cr, cy, { size: 14, weight: 800, color: C.ink, align: 'right' });
    drawAccount(ctx, d, y + cardH);
    y += cardH + 10;

    // Personal payments
    const secX = PAD + 14;
    roundRect(ctx, PAD, y, W - PAD * 2, 96, 0, C.bg);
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
    return y + 96;
  }

  // Any other group: transfers, then one row per person.
  function drawGroup(ctx, d, top) {
    const { trip, r } = d;
    const names = trip.people, P = r.personal, FN = r.final;
    const right = W - PAD, x = PAD + 16, xr = right - 16;
    let y = top;
    const sends = FN.transfers;
    const heroH = 16 + Math.max(1, sends.length) * 24 + (d.account ? 30 : 0);
    y = drawLabel(ctx, d, y, heroH);
    if (!sends.length) text(ctx, '주고받을 돈 없음', x, y + 30, { size: 20, weight: 800, color: C.ink });
    sends.forEach((s, i) => {
      const yy = y + 24 + i * 24;
      text(ctx, fit(ctx, `${names[s.from]} → ${names[s.to]}`, 15, 700, 170), x, yy, { size: 15, weight: 700, color: C.ink });
      text(ctx, `${won(s.amount)}원`, xr, yy, { size: 15, weight: 800, color: C.ink, align: 'right' });
    });
    drawAccount(ctx, d, y + heroH);
    y += heroH + 10;

    const cols = [['결제한 돈', (p) => won(P.paid[p])], ['내야 할 돈', (p) => won(P.owed[p])],
      ...(r.hasFund ? [['공금', (p) => Calc.signedWon(FN.fundNet[p])]] : []), ['합계', (p) => Calc.signedWon(FN.net[p])]];
    const colW = r.hasFund ? 64 : 74;
    const wide = [...P.paid, ...P.owed, ...FN.net, ...FN.fundNet].some((v) => Math.abs(v) >= 1000000);
    const size = !r.hasFund ? 12 : wide ? 10.5 : 11.5;
    const colX = (i) => right - 12 - (cols.length - 1 - i) * colW;
    const tableH = 50 + names.length * 23;
    roundRect(ctx, PAD, y, W - PAD * 2, tableH, 0, C.bg);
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
    text(ctx, `합계가 +면 받을 돈, −면 줄 돈${FN.merged ? ' · 보내는 횟수를 줄여 합침' : ''}`, PAD + 12, y + tableH - 10, { size: 10, color: C.sub });
    return y + tableH;
  }

  function drawItems(ctx, items, y) {
    const shown = items.slice(0, MAX_ITEMS), more = items.length - shown.length;
    const h = 18 + (shown.length + (more ? 1 : 0)) * 24;
    roundRect(ctx, PAD, y, W - PAD * 2, h, 0, C.bg);
    dots(ctx, y);
    shown.forEach((it, i) => {
      const yy = y + 26 + i * 24;
      text(ctx, fit(ctx, `${it.name} · ${it.who} 결제`, 13, 400, 200), PAD + 14, yy, { size: 13 });
      text(ctx, won(it.amount), W - PAD - 14, yy, { size: 13, weight: 600, align: 'right' });
    });
    if (more) text(ctx, `외 ${more}건`, PAD + 14, y + 26 + shown.length * 24, { size: 12, color: C.sub });
    return y + h;
  }

  function drawFund(ctx, d, y) {
    const { trip, r } = d;
    const F = r.fund, FN = r.final, right = W - PAD, secX = PAD + 14;
    roundRect(ctx, PAD, y, W - PAD * 2, 74, 0, C.bg);
    dots(ctx, y);
    let fy = y + 24;
    text(ctx, '공금', secX, fy, { size: 14, weight: 700 });
    text(ctx, F.left >= 0 ? `${won(F.left)}원 남음` : `${won(-F.left)}원 초과`, right - 14, fy, { size: 12, color: C.sub, align: 'right' });
    fy += 12;
    const barW = W - PAD * 2 - 28;
    roundRect(ctx, secX, fy, barW, 8, 0, C.soft);
    const pct = F.total ? Math.min(1, F.spent / F.total) : 0;
    if (pct > 0) roundRect(ctx, secX, fy, Math.max(8, barW * pct), 8, 0, F.left < 0 ? C.danger : C.fund);
    fy += 24;
    text(ctx, `${won(F.spent)} / ${won(F.total)}원 사용 · ${trip.people[FN.holder]} 보관`, secX, fy, { size: 12, color: C.sub });
    return y + 74;
  }

  // Categories (two columns)
  function drawCats(ctx, cats, y) {
    const secX = PAD + 14;
    const h = 18 + Math.ceil(cats.length / 2) * 22;
    roundRect(ctx, PAD, y, W - PAD * 2, h, 0, C.bg);
    dots(ctx, y);
    const half = (W - PAD * 2 - 28 - 14) / 2;
    cats.forEach((c, i) => {
      const x0 = secX + (i % 2) * (half + 14);
      const yy = y + 26 + Math.floor(i / 2) * 22;
      text(ctx, `${c.ico} ${c.name}`, x0, yy, { size: 12 });
      text(ctx, won(c.amount), x0 + half, yy, { size: 12, weight: 600, align: 'right' });
    });
    return y + h;
  }

  // Draws everything top-down and returns the content height.
  function draw(ctx, d) {
    let y = PAD;
    y = d.r.hasFund && d.trip.people.length === 2 ? drawPair(ctx, d, y) : drawGroup(ctx, d, y);
    if (d.r.hasFund) y = drawFund(ctx, d, y);
    if (d.cats.length) y = drawCats(ctx, d.cats, y);
    if (d.items.length) y = drawItems(ctx, d.items, y);
    y += 10;
    roundRect(ctx, W / 2 - 46, y, 92, 22, 0, C.label);
    text(ctx, '맥키 가계부', W / 2, y + 15, { size: 11, weight: 700, color: C.ink, align: 'center' });
    return y + 22 + PAD;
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
