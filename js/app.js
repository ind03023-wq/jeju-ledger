(() => {
  const CATS = [
    { id: 'flight', name: '항공', ico: '✈️' },
    { id: 'stay', name: '숙소', ico: '🏨' }, { id: 'car', name: '렌트카', ico: '🚗' },
    { id: 'gas', name: '충전', ico: '⚡' }, { id: 'food', name: '식비', ico: '🍚' },
    { id: 'cafe', name: '카페', ico: '☕' }, { id: 'ticket', name: '입장료', ico: '🎫' },
    { id: 'shop', name: '쇼핑', ico: '🛍️' }, { id: 'etc', name: '기타', ico: '📌' },
  ];
  const DEFAULT_FUND = 100000;
  const { DEFAULT_SPLIT_NAME } = Store;
  const MAX_PAYER_CHIPS = 5;      // more than this and the payer becomes a dropdown
  const WIDE_AMOUNT = 1000000;    // amounts from here need a smaller font in the four-column table
  const catOf = (id) => CATS.find((c) => c.id === id) || CATS[CATS.length - 1];
  const $ = (id) => document.getElementById(id);
  const won = (n) => Math.round(n).toLocaleString('ko-KR');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad2 = (n) => String(n).padStart(2, '0');
  const isoLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const addDays = (iso, n) => isoLocal(new Date(Date.parse(iso + 'T12:00:00') + n * 86400000));
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const fmtDate = (iso) => { const d = new Date(iso + 'T12:00:00'); return `${d.getMonth() + 1}/${d.getDate()} (${WD[d.getDay()]})`; };
  const md = (iso) => { const [, m, d] = iso.split('-'); return `${Number(m)}/${Number(d)}`; };
  const parseNum = (s) => Number(String(s).replace(/[^0-9]/g, '')) || 0;
  const sumOf = (list) => list.reduce((s, e) => s + e.amount, 0);
  const signClass = (n) => (n > 0 ? 'plus' : n < 0 ? 'minus' : '');

  let toastTimer;
  function toast(msg) {
    const el = $('toast'); el.textContent = msg; el.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 1600);
  }

  /* ---------- saved data ---------- */
  let state;
  let broken = false;
  try { state = Store.load(localStorage, () => { broken = true; }); }
  catch (e) { broken = true; state = { v: 2, trips: [], splits: [] }; }
  const save = (next) => {
    try { Store.save(localStorage, next); }
    catch (e) { toast('저장 실패 — 저장 공간을 확인하고 백업을 복사해두세요'); return false; }
    state = next;
    return true;
  };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // The open ledger. A split is read as a trip without fund or days, so input and settle are shared.
  let cur = null; // { kind: 'trip' | 'split', id }
  const isSplit = () => cur.kind === 'split';
  const entry = () => (isSplit() ? state.splits : state.trips).find((x) => x.id === cur.id);
  function book() {
    const x = entry();
    if (!isSplit()) return { trip: x.trip, expenses: x.expenses };
    return { trip: { name: x.name, date: x.date, people: x.people, fundPerPerson: 0, fundHolder: 0 }, expenses: x.items };
  }
  function update(patch) {
    const key = isSplit() ? 'splits' : 'trips';
    return save({ ...state, [key]: state[key].map((x) => (x.id === cur.id ? { ...x, ...patch } : x)) });
  }
  const setExpenses = (list) => update(isSplit() ? { items: list } : { expenses: list });
  const removeEntry = () => {
    const key = isSplit() ? 'splits' : 'trips';
    return save({ ...state, [key]: state[key].filter((x) => x.id !== cur.id) });
  };

  /* ---------- navigation ---------- */
  const TRIP_TABS = ['input', 'list', 'settle', 'more'];
  const RENDER = {
    home: renderHome, trips: renderTrips, splits: renderSplits, split: renderSplit,
    input: renderInput, list: renderList, settle: renderSettle,
  };
  let view = 'home';
  // A new version reloads the page only on a list screen, never while something is being entered.
  const SAFE_TO_RELOAD = ['home', 'trips', 'splits'];
  let updateReady = false;
  function applyUpdate() {
    if (!updateReady || !SAFE_TO_RELOAD.includes(view)) return;
    updateReady = false;
    location.reload();
  }
  function show(name) {
    view = name;
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'v-' + name));
    $('tabs').classList.toggle('hide', !(TRIP_TABS.includes(name) && cur && !isSplit()));
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    if (RENDER[name]) RENDER[name]();
    window.scrollTo(0, 0);
    applyUpdate();
  }
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go)));
  document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.tab !== 'input' && draft && draft.id) draft = draftInit();
    if (b.dataset.tab === 'list') listDay = null;
    show(b.dataset.tab);
  }));

  /* ---------- home, lists ---------- */
  function renderHome() {
    const count = (list) => (list.length ? `${list.length}개` : '새로 만들기');
    $('home-trips').textContent = count(state.trips);
    $('home-splits').textContent = count(state.splits);
  }
  document.querySelectorAll('.toc.soon').forEach((b) => b.addEventListener('click', () => toast('아직 만드는 중이에요')));
  $('go-trips').addEventListener('click', () => show('trips'));
  $('go-splits').addEventListener('click', () => show('splits'));

  const peopleLabel = (people) => (people.length <= 3 ? people.join(', ') : `${people.length}명`);
  const bookRow = (id, name, sub, total) => `<button class="item book" data-id="${esc(id)}"><span class="t"><div class="n">${esc(name)}</div><div class="m">${esc(sub)}</div></span><span class="a">${won(total)}원</span></button>`;
  function renderTrips() {
    const sorted = [...state.trips].sort((a, b) => b.trip.start.localeCompare(a.trip.start));
    $('trips-list').innerHTML = sorted.map(({ id, trip, expenses }) =>
      bookRow(id, trip.name, `${md(trip.start)} ~ ${md(trip.end)} · ${peopleLabel(trip.people)}`, sumOf(expenses))).join('')
      || '<div class="empty-st">아직 여행이 없어요</div>';
  }
  $('trips-list').addEventListener('click', (e) => {
    const id = e.target.closest('.item')?.dataset.id; if (!id) return;
    openTrip(id);
  });
  function openTrip(id) {
    cur = { kind: 'trip', id }; listDay = null; draft = draftInit();
    show('input');
  }
  function renderSplits() {
    const sorted = [...state.splits].sort((a, b) => b.created - a.created);
    $('splits-list').innerHTML = sorted.map((s) => `<div class="row" data-id="${esc(s.id)}">${bookRow(s.id, s.name, `${md(s.date)} · ${peopleLabel(s.people)}`, sumOf(s.items))}<button class="del" aria-label="${esc(s.name)} 삭제">삭제</button></div>`).join('')
      || '<div class="empty-st">인원수랑 금액만 넣으면 바로 나눠져요</div>';
    $('splits-hint').classList.toggle('hide', !sorted.length);
  }
  // Rows open for editing; 삭제 removes without opening.
  $('splits-list').addEventListener('click', (e) => {
    const id = e.target.closest('.row')?.dataset.id; if (!id) return;
    cur = { kind: 'split', id };
    if (e.target.closest('.del')) deleteSplit(); else show('split');
  });

  /* ---------- people editor (headcount + optional names) ---------- */
  function peopleEditor(id, { min, onChange, onType = onChange }) {
    const root = $(id);
    const [minus, plus] = root.querySelectorAll('.step button');
    const grid = root.querySelector('.names');
    const inputs = () => [...grid.querySelectorAll('input')];
    const values = () => inputs().map((el) => el.value);
    function render(names) {
      root.querySelector('b').textContent = `${names.length}명`;
      grid.innerHTML = names.map((n, i) => `<input value="${n === Store.defaultName(i) ? '' : esc(n)}" placeholder="${Store.defaultName(i)}" aria-label="${i + 1}번째 사람 이름" maxlength="8">`).join('');
      minus.disabled = names.length <= 2;
      plus.disabled = names.length >= Store.MAX_PEOPLE;
    }
    minus.addEventListener('click', () => {
      const names = values();
      if (names.length <= min()) { toast('마지막 사람의 결제 기록이 있어서 줄일 수 없어요'); return; }
      render(names.slice(0, -1)); onChange();
    });
    plus.addEventListener('click', () => { render([...values(), '']); onChange(); });
    grid.addEventListener('input', onType);
    grid.addEventListener('change', onChange);
    return { render, names: () => Store.fillNames(values()) };
  }
  const hasDuplicate = (names) => new Set(names).size !== names.length;

  /* ---------- trip setup ---------- */
  let editingTrip = false;
  let setupTouched = false;
  ['input', 'click'].forEach((ev) => $('v-setup').addEventListener(ev, (e) => { if (ev === 'input' || e.target.closest('.step button')) setupTouched = true; }));
  const setupPeople = peopleEditor('setup-people', {
    min: () => (editingTrip ? Store.minPeople(book().expenses) : 2),
    onChange: () => renderHolder(Number($('f-holder').value) || 0),
  });
  function openSetup(editing) {
    editingTrip = editing;
    setupTouched = false;
    const t = editing ? book().trip : null;
    const today = isoLocal(new Date());
    $('setup-title').textContent = editing ? '여행 정보 수정' : '여행 추가';
    $('setup-save').textContent = editing ? '저장' : '여행 시작';
    $('f-name').value = t ? t.name : '';
    $('f-start').value = t ? t.start : today;
    $('f-end').value = t ? t.end : addDays(today, 2);
    $('f-fund').value = won(t ? t.fundPerPerson : DEFAULT_FUND);
    setupPeople.render(t ? t.people : ['', '']);
    renderHolder(t ? t.fundHolder || 0 : 0);
    $('setup-err').classList.add('hide');
    show('setup');
  }
  function renderHolder(selected) {
    $('f-holder').innerHTML = setupPeople.names().map((n, i) => `<option value="${i}"${i === selected ? ' selected' : ''}>${esc(n)}</option>`).join('');
  }
  $('f-fund').addEventListener('input', (e) => { const n = parseNum(e.target.value); e.target.value = n ? won(n) : ''; });
  $('trip-add').addEventListener('click', () => openSetup(false));
  $('trip-edit').addEventListener('click', () => openSetup(true));
  $('setup-cancel').addEventListener('click', () => show(editingTrip ? 'more' : 'trips'));
  $('setup-save').addEventListener('click', () => {
    const start = $('f-start').value, end = $('f-end').value;
    const people = setupPeople.names();
    const err = !start || !end ? '날짜를 입력해주세요' : end < start ? '도착일이 출발일보다 빨라요' :
      hasDuplicate(people) ? '같은 이름이 있어요' : null;
    if (err) { $('setup-err').textContent = err; $('setup-err').classList.remove('hide'); return; }
    const trip = { name: $('f-name').value.trim() || '여행', start, end, people,
      fundPerPerson: parseNum($('f-fund').value), fundHolder: Number($('f-holder').value) || 0 };
    if (editingTrip) {
      if (!update({ trip })) return;
      openTrip(cur.id);
      return;
    }
    const id = Store.newId();
    if (save({ ...state, trips: [...state.trips, { id, trip, expenses: [] }] })) openTrip(id);
  });
  $('trip-delete').addEventListener('click', () => {
    if (!confirm(`'${book().trip.name}' 기록을 모두 지울까요? 되돌릴 수 없어요.`)) return;
    if (!removeEntry()) return;
    draft = null; cur = null; toast('삭제했어요'); show('trips');
  });

  /* ---------- quick split ---------- */
  const splitPeople = peopleEditor('split-people', { min: () => Store.minPeople(book().expenses), onChange: savePeople, onType: () => savePeople(null, true) });
  const splitOpen = () => !!cur && isSplit();
  // Saved on every keystroke: iOS does not fire "change" before a tap on 뒤로.
  function savePeople(e, typing = false) {
    if (!splitOpen()) return;
    const people = splitPeople.names();
    if (hasDuplicate(people)) {
      if (typing) return; toast('같은 이름이 있어요'); splitPeople.render(entry().people); return; }
    if (update({ people })) renderSplitItems();
  }
  function renderSplit() {
    const s = entry();
    $('split-name').value = s.name === DEFAULT_SPLIT_NAME ? '' : s.name;
    splitPeople.render(s.people);
    renderSplitItems();
  }
  const splitRow = (e) => `<button class="item" data-id="${esc(e.id)}">
      <span class="t"><div class="n">${esc(e.memo || '결제')}</div><div class="m">${tagHtml(e)}</div></span>
      <span class="a">${won(e.amount)}</span></button>`;
  function renderSplitItems() {
    const items = entry().items;
    $('split-items').innerHTML = items.map(splitRow).join('');
    $('split-items').classList.toggle('hide', !items.length);
  }
  $('split-add').addEventListener('click', () => {
    const id = Store.newId();
    const fresh = { id, name: DEFAULT_SPLIT_NAME, date: isoLocal(new Date()), people: Store.fillNames(['', '']), items: [], created: Date.now() };
    if (!save({ ...state, splits: [...state.splits, fresh] })) return;
    cur = { kind: 'split', id }; show('split');
  });
  $('split-name').addEventListener('input', (e) => { if (splitOpen()) update({ name: e.target.value.trim() || DEFAULT_SPLIT_NAME }); });
  $('split-back').addEventListener('click', () => {
    if (Store.isBlankSplit(entry())) removeEntry();
    cur = null; show('splits');
  });
  $('split-save').addEventListener('click', () => {
    if (Store.isBlankSplit(entry())) { toast('저장할 내용이 없어요'); return; }
    if (!update({})) return;
    cur = null; toast('저장했어요'); show('splits');
  });
  function deleteSplit() {
    const s = entry();
    if (!Store.isBlankSplit(s) && !confirm(`'${s.name}' 정산을 삭제할까요? 되돌릴 수 없어요.`)) return;
    if (!removeEntry()) return;
    cur = null; toast('삭제했어요'); show('splits');
  }
  $('split-delete').addEventListener('click', deleteSplit);
  $('split-pay').addEventListener('click', () => { draft = draftInit(); show('input'); });
  $('split-settle').addEventListener('click', () => {
    if (!entry().items.length) { toast('결제한 것부터 추가해주세요'); return; }
    show('settle');
  });

  /* ---------- input ---------- */
  let draft = null;
  function draftInit() {
    const { trip } = book();
    return { id: null, amount: '', memo: '', cat: isSplit() ? 'etc' : 'food', payer: trip.fundPerPerson > 0 ? 'fund' : 0,
      share: 'both', date: defaultDate(), madeOn: isoLocal(new Date()) };
  }
  function tripDays() {
    const t = book().trip;
    return Array.from({ length: Math.max(Calc.dayIndex(t.start, t.end), 1) }, (_, i) => addDays(t.start, i));
  }
  function defaultDate() {
    const today = isoLocal(new Date());
    const t = book().trip;
    if (t.date) return t.date;
    return today < t.start ? t.start : today > t.end ? t.end : today;
  }
  function chipHtml(items, isOn) {
    return items.map((it) => `<button class="chip${isOn(it.v) ? ' on' : ''}" data-v="${it.v}">${it.label}</button>`).join('');
  }
  function renderDate() {
    const opt = (v, label) => `<option value="${v}"${v === draft.date ? ' selected' : ''}>${label}</option>`;
    const days = tripDays();
    const stray = draft.date !== 'pre' && !days.includes(draft.date) ? opt(draft.date, `여행 기간 밖 · ${fmtDate(draft.date)}`) : '';
    $('in-date').innerHTML = opt('pre', '여행 전 · 미리 결제') + days.map((d, i) => opt(d, `${i + 1}일차 · ${fmtDate(d)}`)).join('') + stray;
  }
  function renderPayer(people, withFund) {
    const options = [...(withFund ? [{ v: 'fund', label: '💰 공금' }] : []), ...people.map((n, v) => ({ v, label: esc(n) }))];
    const asSelect = options.length > MAX_PAYER_CHIPS;
    $('in-payer').classList.toggle('hide', asSelect);
    $('in-payer-sel').classList.toggle('hide', !asSelect);
    $('in-payer').className = `seg c${options.length}${asSelect ? ' hide' : ''}`;
    $('in-payer').innerHTML = chipHtml(options, (v) => v === draft.payer);
    $('in-payer-sel').innerHTML = options.map((o) => `<option value="${o.v}"${o.v === draft.payer ? ' selected' : ''}>${o.label}</option>`).join('');
  }
  function renderShare(people, amount) {
    const n = people.length;
    if (n === 2) {
      const options = [{ v: 'both', label: '같이 (반반)' }, ...people.map((name, v) => ({ v, label: esc(name) + '만' }))];
      $('in-share-lbl').textContent = '개인 부담'; $('in-each').textContent = '';
      $('in-share').className = 'seg';
      $('in-share').innerHTML = chipHtml(options, (v) => v === Store.tidyShare(draft.share, n));
      return;
    }
    const picked = Store.fromShare(draft.share, n);
    $('in-share-lbl').textContent = '나눠 낼 사람 (빠질 사람은 눌러서 끄기)';
    $('in-each').textContent = `${picked.length}명${amount ? ` · 인당 ${won(amount / picked.length)}` : ''}`;
    $('in-share').className = `seg c${n === 3 ? 3 : n === 4 ? 4 : 5}`;
    $('in-share').innerHTML = chipHtml(people.map((name, v) => ({ v, label: esc(name) })), (v) => picked.includes(v));
  }
  function renderInput() {
    const { trip, expenses } = book();
    const split = isSplit();
    const r = Calc.settle(trip, expenses);
    const withFund = trip.fundPerPerson > 0 || r.hasFund;
    $('in-split').classList.toggle('hide', !split || !!draft.id);
    $('in-date-pill').classList.toggle('hide', split);
    $('in-cat-box').classList.toggle('hide', split);
    $('in-fund').classList.toggle('hide', !withFund);
    $('in-fund').textContent = r.fund.left >= 0 ? `공금 ${won(r.fund.left)}원 남음` : `공금 ${won(-r.fund.left)}원 초과`;
    if (!split) renderDate();
    const amt = parseNum(draft.amount);
    $('in-amount').innerHTML = `${amt ? won(amt) : '0'}<small>원</small>`;
    $('in-amount').classList.toggle('empty', !amt);
    $('in-memo').value = draft.memo;
    $('in-cat').innerHTML = chipHtml(CATS.map((c) => ({ v: c.id, label: `${c.ico} ${c.name}` })), (v) => v === draft.cat);
    renderPayer(trip.people, withFund);
    renderShare(trip.people, amt);
    $('editbar').classList.toggle('on', !!draft.id);
    $('in-save').textContent = draft.id ? '수정 저장' : '저장';
  }
  const asPerson = (v) => (v === 'fund' || v === 'both' ? v : Number(v));
  function onChip(id, apply) {
    $(id).addEventListener('click', (e) => {
      const btn = e.target.closest('.chip'); if (!btn) return;
      draft = { ...draft, ...apply(btn.dataset.v) };
      renderInput();
    });
  }
  onChip('in-cat', (cat) => ({ cat }));
  onChip('in-payer', (v) => ({ payer: asPerson(v) }));
  onChip('in-share', (v) => {
    const n = book().trip.people.length;
    if (n === 2) return { share: asPerson(v) };
    const picked = Store.fromShare(draft.share, n);
    const p = Number(v);
    const next = picked.includes(p) ? picked.filter((x) => x !== p) : [...picked, p];
    if (!next.length) { toast('한 명은 있어야 해요'); return {}; }
    return { share: Store.toShare(next, n) };
  });
  $('in-payer-sel').addEventListener('change', (e) => { draft = { ...draft, payer: asPerson(e.target.value) }; });
  $('in-date').addEventListener('change', (e) => { draft = { ...draft, date: e.target.value }; });
  $('in-memo').addEventListener('input', (e) => { draft = { ...draft, memo: e.target.value }; });

  $('pad').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫']
    .map((k) => `<button data-k="${k}" aria-label="${k === '⌫' ? '지우기' : k}">${k}</button>`).join('');
  $('pad').addEventListener('click', (e) => {
    const k = e.target.closest('button')?.dataset.k; if (!k) return;
    const next = k === '⌫' ? draft.amount.slice(0, -1) : (draft.amount + k).replace(/^0+/, '');
    if (next.length > 9) return;
    draft = { ...draft, amount: next };
    renderInput();
  });
  let holdTimer;
  $('pad').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')?.dataset.k !== '⌫') return;
    holdTimer = setTimeout(() => { draft = { ...draft, amount: '' }; renderInput(); }, 500);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => $('pad').addEventListener(ev, () => clearTimeout(holdTimer)));

  const listView = () => (isSplit() ? 'split' : 'list');
  $('in-save').addEventListener('click', () => {
    const amount = parseNum(draft.amount);
    if (!amount) { toast('금액을 입력해주세요'); return; }
    const { expenses } = book();
    const item = { id: draft.id || Store.newId(), date: draft.date, amount, cat: draft.cat, memo: draft.memo.trim(),
      payer: draft.payer, share: draft.share, created: draft.created || Date.now() };
    if (!setExpenses(draft.id ? expenses.map((e) => (e.id === draft.id ? item : e)) : [...expenses, item])) return;
    const wasEdit = !!draft.id;
    toast(wasEdit ? '수정했어요' : `${won(amount)}원 저장`);
    draft = { ...draftInit(), ...(wasEdit ? {} : { date: item.date, payer: item.payer }) };
    if (wasEdit || isSplit()) show(listView()); else renderInput();
  });
  $('in-delete').addEventListener('click', () => {
    if (!confirm('이 내역을 삭제할까요?')) return;
    if (!setExpenses(book().expenses.filter((e) => e.id !== draft.id))) return;
    draft = draftInit(); toast('삭제했어요'); show(listView());
  });
  $('edit-cancel').addEventListener('click', () => { draft = draftInit(); show(listView()); });
  function mayLeaveInput() {
    const saved = draft.id && book().expenses.find((e) => e.id === draft.id);
    const changed = saved
      ? ['date', 'cat', 'payer'].some((k) => draft[k] !== saved[k]) || parseNum(draft.amount) !== saved.amount ||
        draft.memo.trim() !== (saved.memo || '') || String(draft.share) !== String(saved.share)
      : parseNum(draft.amount) > 0;
    return !changed || confirm('입력하던 결제가 저장되지 않았어요. 그냥 나갈까요?');
  }
  $('in-back').addEventListener('click', () => { if (mayLeaveInput()) show('split'); });

  /* ---------- list ---------- */
  function tagHtml(e) {
    const { people } = book().trip;
    const payer = e.payer === 'fund' ? '<span class="tag fund">공금</span>' : `<span class="tag p${e.payer % 4}">${esc(people[e.payer])}</span>`;
    const who = Store.fromShare(e.share, people.length);
    const share = who.length === people.length ? (people.length === 2 ? '반반' : `${people.length}명이서`)
      : who.length > 2 ? `${who.length}명이서` : `${esc(who.map((p) => people[p]).join('·'))}만`;
    return `${payer}${share}`;
  }
  let listDay = null;
  function dayLabel(d) {
    if (d === 'pre') return '여행 전 · 미리 결제';
    const t = book().trip;
    const idx = Calc.dayIndex(t.start, d);
    return idx >= 1 && d <= t.end ? `${idx}일차 · ${fmtDate(d)}` : `여행 기간 밖 · ${fmtDate(d)}`;
  }
  function renderList() {
    const { trip, expenses: all } = book();
    const fundSum = sumOf(all.filter((e) => e.payer === 'fund'));
    const showFund = trip.fundPerPerson > 0 || fundSum > 0;
    $('list-total').innerHTML = `${TOMATO}<div class="k">총 지출 · ${all.length}건</div><div class="v">${won(sumOf(all))}<small>원</small></div>
      ${showFund ? `<div class="s">개인 결제 ${won(sumOf(all) - fundSum)} · 공금 ${won(fundSum)}</div>` : ''}`;
    const stray = [...new Set(all.map((e) => e.date))].filter((d) => d !== 'pre' && !tripDays().includes(d)).sort();
    $('list-days').innerHTML = ['pre', ...tripDays(), ...stray].map((d) => {
      const items = all.filter((e) => e.date === d);
      return `<button class="item dayrow${items.length ? '' : ' zero'}" data-day="${esc(d)}">
        <span class="t"><div class="n">${dayLabel(d)}</div><div class="m">${items.length}건</div></span>
        <span class="a">${won(sumOf(items))}<i>›</i></span></button>`;
    }).join('');
    const showDay = listDay !== null;
    $('list-home').classList.toggle('hide', showDay);
    $('list-day').classList.toggle('hide', !showDay);
    if (showDay) renderDay(all.filter((e) => e.date === listDay).sort((x, y) => y.created - x.created));
  }
  function renderDay(items) {
    $('day-title').textContent = dayLabel(listDay);
    $('day-total').textContent = `${won(sumOf(items))}원`;
    $('list-body').innerHTML = items.map((e) => { const c = catOf(e.cat); return `
      <button class="item" data-id="${esc(e.id)}"><span class="ico">${c.ico}</span>
        <span class="t"><div class="n">${esc(e.memo || c.name)}</div><div class="m">${tagHtml(e)}</div></span>
        <span class="a">${won(e.amount)}</span></button>`; }).join('')
      || '<div class="empty-st">이 날은 기록이 없어요</div>';
  }
  $('list-days').addEventListener('click', (e) => {
    const d = e.target.closest('.dayrow')?.dataset.day; if (!d) return;
    listDay = d; renderList();
  });
  $('list-back').addEventListener('click', () => { listDay = null; renderList(); });
  ['list-body', 'split-items'].forEach((id) => $(id).addEventListener('click', (e) => {
    const x = book().expenses.find((v) => v.id === e.target.closest('.item')?.dataset.id); if (!x) return;
    draft = { ...x, memo: x.memo || '', amount: String(x.amount) };
    show('input');
  }));

  /* ---------- settle ---------- */
  const ICON_IMAGE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>';
  const ICON_SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';

  const TOMATO = '<svg class="tomato" viewBox="10 16 80 76" aria-hidden="true"><ellipse cx="50" cy="59" rx="38" ry="31" fill="#d8241f"/><path d="M50 20L56 19C55 24 55 26 57 28C64 27 70 29 74 33C77 35 80 36 82 41C77 40 75 38 72 37C70 36 68 36 67 36C69 40 71 44 71 49C65 46 62 42 59 38C56 40 54 43 53 46C50 44 49 41 48 38C43 39 40 44 33 45C35 41 39 38 41 35C37 35 33 34 28 36C32 30 40 27 49 28C51 26 51 23 50 20Z" fill="#1c6b41"/></svg>';
  const STARS = '<svg class="stars" viewBox="0 0 30 18" aria-hidden="true"><path d="M9 2L11 7L16.5 7.3L12.3 10.8L13.7 16L9 13L4.3 16L5.7 10.8L1.5 7.3L7 7Z" fill="none" stroke="#1c6b41" stroke-width="1.40" stroke-linejoin="round"/><path d="M23 8L24.3 11.2L27.7 11.4L25 13.6L26 17L23 15L20 17L21 13.6L18.3 11.4L21.7 11.2Z" fill="#1c6b41"/><circle cx="27.50" cy="5" r="1" fill="#1c6b41"/></svg>';
  // Top of the label: name, one line of totals, tomato.
  const labelTop = (t, sub) => `<div class="h-top">${isSplit() ? '<button class="b" id="settle-back" aria-label="뒤로">‹</button>' : ''}<div><h1><span>${esc(t.name)}</span>${STARS}</h1><p>${sub}</p></div></div>${TOMATO}`;

  const accountToShow = (r) => (r.final.transfers.some((t) => t.to === 0) ? state.account || '' : '');
  const accountHtml = (t, r) => (accountToShow(r) ? `<div class="acct"><small>${esc(Calc.accountLabel(t, r))}</small>${esc(accountToShow(r))}</div>` : '');

  // Two people with a fund: one transfer plus the +/- table side by side.
  function pairHtml(t, r) {
    const [a, b] = t.people.map(esc);
    const P = r.personal, FN = r.final, send = FN.transfers[0];
    const row = (label, v) => `<tr><td>${label}</td><td>${Calc.signedWon(v[0])}</td><td>${Calc.signedWon(v[1])}</td></tr>`;
    const fund = Calc.fundLabel(r.fund).replace(' (', '<br><small>(').replace(/\)$/, ')</small>');
    return `<div class="hero">${labelTop(t, `총 ${won(r.total)}원`)}
        <div class="k">${send ? `${esc(t.people[send.from])} → ${esc(t.people[send.to])}` : '최종 정산'}</div>
        ${send ? `<div class="v">${won(send.amount)}<small>원</small></div>` : '<div class="v sm">주고받을 돈 없음</div>'}
        <table class="parts"><tr><th>+ 받을 돈 · − 줄 돈</th><th>${a}</th><th>${b}</th></tr>
          ${row('개인 결제', FN.personalNet)}${row(fund, FN.fundNet)}${row('합계', FN.net).replace('<tr>', '<tr class="sum">')}</table>${accountHtml(t, r)}</div>
      <div class="paper"><div class="sec"><div class="sec-t">개인 결제 <span>결제한 돈 − 내야 할 돈 = 받을 돈(+)</span></div>
        <table class="calc"><tr><th></th><th>${a}</th><th>${b}</th></tr>
          <tr><td>결제한 돈</td><td>${won(P.paid[0])}</td><td>${won(P.paid[1])}</td></tr>
          <tr><td>내야 할 돈</td><td>${won(P.owed[0])}</td><td>${won(P.owed[1])}</td></tr></table></div>`;
  }
  // Everyone else: list of transfers plus one row per person.
  function groupHtml(t, r, perHead) {
    const FN = r.final, P = r.personal, names = t.people.map(esc);
    const sends = FN.transfers.map((s) => `<div><span>${names[s.from]} → ${names[s.to]}</span><span>${won(s.amount)}${FN.transfers.length > 4 ? '' : '원'}</span></div>`).join('');
    const rows = names.map((n, p) => `<tr><td>${n}</td><td>${won(P.paid[p])}</td><td>${won(P.owed[p])}</td>
      ${r.hasFund ? `<td>${Calc.signedWon(FN.fundNet[p])}</td>` : ''}<td class="${signClass(FN.net[p])}">${Calc.signedWon(FN.net[p])}</td></tr>`).join('');
    const wide = [...P.paid, ...P.owed, ...FN.net, ...FN.fundNet].some((v) => Math.abs(v) >= WIDE_AMOUNT);
    return `<div class="hero">${labelTop(t, `총 ${won(r.total)}원${perHead ? ` · 인당 ${won(perHead)}원` : ''}`)}
        ${sends ? `<div class="sends${FN.transfers.length > 4 ? ' two' : ''}">${sends}</div>` : '<div class="v sm">주고받을 돈 없음</div>'}${accountHtml(t, r)}</div>
      <div class="paper"><div class="sec"><table class="per${names.length > 6 ? ' tight' : ''}${r.hasFund ? ' four' : ''}${wide ? ' wide' : ''}">
        <tr><th></th><th>결제한 돈</th><th>내야 할 돈</th>${r.hasFund ? '<th>공금</th>' : ''}<th>합계</th></tr>${rows}</table>
        <div class="note">합계가 +면 받을 돈, −면 줄 돈${FN.merged ? '<br>보낼 사람이 많아서 횟수를 줄여 합쳤어요' : ''}</div></div>`;
  }
  function fundHtml(t, r) {
    const F = r.fund;
    const pct = F.total ? Math.min(100, (F.spent / F.total) * 100) : 100;
    return `<div class="sec"><div class="sec-t">공금 <span>${F.left >= 0 ? won(F.left) + '원 남음' : won(-F.left) + '원 초과'}</span></div>
        <div class="bar${F.left < 0 ? ' over' : ''}"><div style="width:${pct}%"></div></div>
        <div class="note">${won(F.spent)} / ${won(F.total)}원 사용 · ${esc(t.people[r.final.holder])} 보관</div></div>`;
  }
  const catsHtml = (r) => `<div class="sec cats">${r.byCat.map((c) => { const k = catOf(c.cat); return `
      <div class="r"><span>${k.ico} ${k.name}</span><span>${won(c.amount)}</span></div>`; }).join('')}</div>`;

  function settlement() {
    const { trip, expenses } = book();
    const r = Calc.settle(trip, expenses);
    const perHead = !r.hasFund && expenses.length && expenses.every((e) => e.share === 'both') ? r.total / trip.people.length : 0;
    return { trip, expenses, r, perHead };
  }
  function renderSettle() {
    const { trip: t, expenses, r, perHead } = settlement();
    const split = isSplit();
    const showCats = !split && r.byCat.length;
    $('settle-body').innerHTML = `
      ${r.hasFund && t.people.length === 2 ? pairHtml(t, r) : groupHtml(t, r, perHead)}
      ${r.hasFund ? fundHtml(t, r) : ''}
      ${showCats ? catsHtml(r) : ''}</div>
      ${split ? `<div class="list fill">${expenses.map(splitRow).join('')}</div>` : ''}
      <div class="acts"><button class="share" id="img-btn" aria-label="이미지 저장">${ICON_IMAGE}이미지</button><button class="share" id="share-btn">${ICON_SHARE}공유</button></div>`;
    // Keep the screen scroll-free: categories give way first (they stay in the image).
    const body = $('settle-body');
    if (body.scrollHeight > body.clientHeight) body.querySelector('.cats')?.classList.add('hide');
  }

  const labelOf = (x) => x.memo || (isSplit() ? '결제' : catOf(x.cat).name);
  async function saveImage() {
    const { trip, expenses, r, perHead } = settlement();
    const split = isSplit();
    const cats = split ? [] : r.byCat.map((c) => ({ ...catOf(c.cat), amount: c.amount }));
    const items = split ? expenses.map((e) => ({ name: labelOf(e), who: trip.people[e.payer], amount: e.amount })) : [];
    const blob = await SettleImage.render({ trip, r, cats, items, perHead, md, account: accountToShow(r) });
    const file = new File([blob], `${trip.name.replace(/[\\/:*?"<>|]/g, '-')}-정산.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (err) { if (err && err.name !== 'AbortError') throw err; }
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('이미지를 저장했어요');
  }
  function shareText() {
    const { trip, r } = settlement();
    const text = Calc.shareText(trip, r, state.account);
    const copy = () => copyText(text).then(() => toast('정산 내용을 복사했어요 — 카톡에 붙여넣기')).catch(() => toast('복사하지 못했어요'));
    if (!navigator.share) { copy(); return; }
    navigator.share({ text }).catch((err) => { if (err && err.name !== 'AbortError') copy(); });
  }
  $('settle-body').addEventListener('click', (e) => {
    if (e.target.closest('#settle-back')) show('split');
    else if (e.target.closest('#img-btn')) saveImage().catch(() => toast('이미지를 만들지 못했어요'));
    else if (e.target.closest('#share-btn')) {
      const needsAccount = !state.account && settlement().r.final.transfers.some((t) => t.to === 0);
      if (needsAccount) openAccount('settle'); else shareText();
    }
    else if (isSplit() && e.target.closest('.item')) show('split');
  });

  /* ---------- my account ---------- */
  let accountFrom = 'home';
  function openAccount(from) {
    accountFrom = from;
    $('f-account').value = state.account || '';
    $('account-skip').classList.toggle('hide', from !== 'settle');
    show('account');
  }
  $('go-account').addEventListener('click', () => openAccount('home'));
  $('more-account').addEventListener('click', () => openAccount('more'));
  $('f-account').addEventListener('input', (e) => save({ ...state, account: e.target.value.trim() }));
  $('account-back').addEventListener('click', () => show(accountFrom));
  $('account-skip').addEventListener('click', () => { show('settle'); shareText(); });
  $('account-save').addEventListener('click', () => {
    if (!save({ ...state, account: $('f-account').value.trim() })) return;
    show(accountFrom);
    if (accountFrom === 'settle' && state.account) shareText(); else toast('저장했어요');
  });

  /* ---------- backup ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove();
    return ok ? Promise.resolve() : Promise.reject(new Error('copy failed'));
  }
  let backupFrom = 'home';
  function openBackup(from) {
    backupFrom = from;
    $('bk-area').classList.add('hide');
    show('backup');
  }
  $('go-backup').addEventListener('click', () => openBackup('home'));
  $('more-backup').addEventListener('click', () => openBackup('more'));
  $('backup-back').addEventListener('click', () => show(backupFrom));
  $('bk-copy').addEventListener('click', () => {
    copyText(JSON.stringify(state)).then(() => toast('백업을 복사했어요')).catch(() => {
      $('bk-area').classList.remove('hide'); $('bk-text').value = JSON.stringify(state); $('bk-text').select();
      toast('자동 복사 실패 — 직접 복사해주세요');
    });
  });
  $('bk-open').addEventListener('click', () => {
    $('bk-area').classList.toggle('hide'); $('bk-text').value = ''; $('bk-err').classList.add('hide');
  });
  $('bk-text').addEventListener('input', () => $('bk-err').classList.add('hide'));
  $('bk-restore').addEventListener('click', () => {
    const b = Store.parseBackup($('bk-text').value.trim());
    if (!b) { $('bk-err').textContent = '백업 텍스트 형식이 아니에요. 전체를 다시 붙여넣어주세요.'; $('bk-err').classList.remove('hide'); return; }
    const all = b.kind === 'all';
    const question = all ? `지금 기록을 모두 지우고 백업(여행 ${b.state.trips.length}개, 일반 정산 ${b.state.splits.length}개)으로 바꿀까요?`
      : `'${b.entry.trip.name}' 여행(${b.entry.expenses.length}건)을 추가할까요? 지금 기록은 그대로 있어요.`;
    if (!confirm(question)) return;
    if (!save(all ? { ...(state.account ? { account: state.account } : {}), ...b.state } : { ...state, trips: [...state.trips, b.entry] })) return;
    cur = null; draft = null; toast('복원했어요'); show('home');
  });

  /* ---------- swipe back ---------- */
  const leaveTrip = () => { cur = null; draft = null; show('trips'); };
  function goBack() {
    if (view === 'trips' || view === 'splits') { show('home'); return; }
    if (view === 'split') { $('split-back').click(); return; }
    if (view === 'account' || view === 'backup') { $(`${view}-back`).click(); return; }
    if (view === 'setup') {
      if (!setupTouched || confirm('입력한 내용을 저장하지 않고 나갈까요?')) $('setup-cancel').click();
      return;
    }
    if (view === 'input') {
      if (!mayLeaveInput()) return;
      if (draft.id) $('edit-cancel').click(); else if (isSplit()) show('split'); else leaveTrip();
      return;
    }
    if (view === 'settle' && isSplit()) { show('split'); return; }
    if (view === 'list' && listDay !== null) { $('list-back').click(); return; }
    leaveTrip();
  }
  SwipeBack.attach(document.querySelector('.app'), {
    target: () => document.querySelector('.view.on'), canGoBack: () => view !== 'home', onBack: goBack,
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !cur || isSplit() || !draft || draft.id) return;
    if (draft.madeOn === isoLocal(new Date())) return;
    draft = { ...draft, date: defaultDate(), madeOn: isoLocal(new Date()) };
    if (view === 'input') renderInput();
  });

  show('home');
  if (broken) alert('저장된 기록을 읽지 못했어요. 메인의 백업 · 복원에서 백업을 붙여넣어 주세요.');

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const sw = navigator.serviceWorker;
    const hadVersion = !!sw.controller; // the very first install is not an update
    sw.addEventListener('controllerchange', () => { if (hadVersion) { updateReady = true; applyUpdate(); } });
    sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      // iOS keeps the app open in the background for days, so look for a new version on every return.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {}); // offline: try next time
      });
    }).catch(() => {});
  }
})();
