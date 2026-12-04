import {
  R_MALE, R_FEMALE, estimate, levelFromBac, parseNumber,
} from './calc.js?v=1.7';

const PRESETS = {
  soju: {
    name: '소주', abv: 16.5, glass: 50,
    units: [{ label: '반잔 25cc', cc: 25 }, { label: '1잔 50cc', cc: 50 }, { label: '1병 360cc', cc: 360 }],
  },
  beer: {
    name: '맥주', abv: 5, glass: 250,
    units: [{ label: '반잔 125cc', cc: 125 }, { label: '1잔 250cc', cc: 250 }, { label: '캔 355cc', cc: 355 }, { label: '500cc', cc: 500 }],
  },
  wine: {
    name: '와인', abv: 14, glass: 150,
    units: [{ label: '반잔 75cc', cc: 75 }, { label: '1잔 150cc', cc: 150 }, { label: '1병 750cc', cc: 750 }],
  },
  makgeolli: {
    name: '막걸리', abv: 7, glass: 300,
    units: [{ label: '반사발 150cc', cc: 150 }, { label: '1사발 300cc', cc: 300 }, { label: '1병 750cc', cc: 750 }],
  },
  whiskey: {
    name: '위스키', abv: 40, glass: 40,
    units: [{ label: '반잔 20cc', cc: 20 }, { label: '1잔 40cc', cc: 40 }, { label: '더블 80cc', cc: 80 }],
  },
  custom: {
    name: '직접 입력', abv: 14, glass: 50,
    units: [{ label: '반잔 25cc', cc: 25 }, { label: '+50cc', cc: 50 }, { label: '+100cc', cc: 100 }],
  },
};

const STORE = 'bac-calc-v1';
const $ = (id) => document.getElementById(id);

function isBlank(v) {
  return v == null || String(v).trim() === '';
}

function drinkGlass(type) {
  return (PRESETS[type] || PRESETS.custom).glass;
}

function drinkStep(type) {
  return drinkGlass(type) / 2;
}

function defaultDrink(id = 1, type = 'wine') {
  const p = PRESETS[type] || PRESETS.wine;
  return { id, type, abv: p.abv, cc: String(p.glass) };
}

function freshState() {
  return {
    weight: '70',
    r: R_MALE,
    drinks: [defaultDrink(1, 'wine')],
    mode: 'ago',
    hours: '1.5',
    minutes: '0',
    drankAt: '',
  };
}

function applyDefaults(raw) {
  const s = { ...freshState(), ...(raw || {}) };
  if (isBlank(s.weight) || !(parseNumber(s.weight) > 0)) s.weight = '70';
  if (s.mode !== 'ago' && s.mode !== 'at') s.mode = 'ago';
  if (s.mode === 'ago') {
    const hBlank = isBlank(s.hours);
    const mBlank = isBlank(s.minutes);
    if (hBlank && mBlank) {
      s.hours = '1.5';
      s.minutes = '0';
    } else {
      if (hBlank) s.hours = '0';
      if (mBlank) s.minutes = '0';
    }
  }
  if (!Array.isArray(s.drinks) || !s.drinks.length) s.drinks = [defaultDrink(1, 'wine')];
  s.drinks = s.drinks.map((d, i) => {
    const type = PRESETS[d.type] ? d.type : 'wine';
    const p = PRESETS[type];
    const abv = !isBlank(d.abv) && parseNumber(d.abv) > 0 ? d.abv : p.abv;
    const cc = !isBlank(d.cc) && parseNumber(d.cc) > 0 ? d.cc : String(p.glass);
    return { id: d.id || i + 1, type, abv, cc };
  });
  return s;
}

let state = freshState();
let nextId = 2;

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

function onInputChange(el, fn) {
  el.addEventListener('input', fn);
  el.addEventListener('change', fn);
}

function bindRepeat(el, apply, filter) {
  let delayId = 0;
  let repeatId = 0;
  const stop = () => {
    clearTimeout(delayId);
    clearInterval(repeatId);
    delayId = 0;
    repeatId = 0;
  };
  const start = (ev) => {
    if (filter && !filter(ev)) return;
    if (ev.type === 'pointerdown' && ev.button != null && ev.button !== 0) return;
    ev.preventDefault();
    apply(ev);
    stop();
    delayId = setTimeout(() => {
      repeatId = setInterval(() => apply(ev), 80);
    }, 400);
  };
  el.addEventListener('pointerdown', start);
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
  el.addEventListener('contextmenu', (e) => {
    if (!filter || filter(e)) e.preventDefault();
  });
}

function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (s && typeof s === 'object') {
      state = applyDefaults({ ...state, ...s });
      nextId = Math.max(2, ...state.drinks.map((d) => Number(d.id) || 0)) + 1;
    }
  } catch {}
}

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {}
}

function syncFromDom() {
  const weight = $('weight');
  const hours = $('hours');
  const minutes = $('minutes');
  const drankAt = $('drank-at');
  if (weight) state.weight = weight.value;
  if (hours) state.hours = hours.value;
  if (minutes) state.minutes = minutes.value;
  if (drankAt) state.drankAt = drankAt.value;
  for (const d of state.drinks) {
    const abv = document.querySelector(`[data-abv="${d.id}"]`);
    const vol = document.querySelector(`[data-vol="${d.id}"]`);
    if (abv) d.abv = abv.value;
    if (vol) d.cc = vol.value;
  }
}

function elapsedHours() {
  if (state.mode === 'at') {
    if (!state.drankAt) return { hours: null, reason: 'time' };
    const t = new Date(state.drankAt).getTime();
    if (Number.isNaN(t)) return { hours: null, reason: 'time' };
    const h = (Date.now() - t) / 3600000;
    if (h < 0) return { hours: null, reason: 'future' };
    return { hours: h, reason: null };
  }
  const h = parseNumber(state.hours);
  const m = parseNumber(state.minutes);
  const hours = (Number.isFinite(h) ? h : 0) + (Number.isFinite(m) ? m : 0) / 60;
  if (!Number.isFinite(h) && !Number.isFinite(m) && String(state.hours).trim() === '' && String(state.minutes).trim() === '') {
    return { hours: null, reason: 'time' };
  }
  if (hours < 0) return { hours: null, reason: 'time' };
  return { hours: Math.max(0, hours), reason: null };
}

function fmtBac(n) {
  return (Math.round(n * 1000) / 1000).toFixed(3);
}

function fmtDuration(hours) {
  const totalMin = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h <= 0 && m <= 0) return '곧';
  if (h <= 0) return `약 ${m}분`;
  if (m === 0) return `약 ${h}시간`;
  return `약 ${h}시간 ${m}분`;
}

function fmtWhen(remainingHours) {
  const when = new Date(Date.now() + remainingHours * 3600000);
  const now = new Date();
  const sameDay = when.getFullYear() === now.getFullYear()
    && when.getMonth() === now.getMonth()
    && when.getDate() === now.getDate();
  const hh = String(when.getHours()).padStart(2, '0');
  const mm = String(when.getMinutes()).padStart(2, '0');
  const day = sameDay ? '오늘' : `${when.getMonth() + 1}/${when.getDate()}`;
  return `${fmtDuration(remainingHours)} 후 (${day} ${hh}:${mm})`;
}

function badgeText(level) {
  if (level === 'cancel') return '면허취소 기준(0.08%) 이상으로 추정';
  if (level === 'suspend') return '면허정지 기준(0.03%) 이상이거나 그 근처';
  return '단속 기준(0.03%) 미만으로 추정';
}

function glassText(d) {
  const glass = drinkGlass(d.type);
  const cc = parseNumber(d.cc);
  if (!(cc > 0) || !glass) return '';
  const n = Math.round((cc / glass) * 10) / 10;
  const label = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return `약 ${label}잔`;
}

function updateGlassLabels() {
  for (const d of state.drinks) {
    const el = document.querySelector(`[data-glasses="${d.id}"]`);
    if (el) el.textContent = glassText(d);
  }
}

function renderDrinks() {
  const box = $('drinks');
  box.innerHTML = state.drinks.map((d) => {
    const p = PRESETS[d.type] || PRESETS.custom;
    const opts = Object.entries(PRESETS).map(([k, v]) =>
      `<option value="${k}" ${d.type === k ? 'selected' : ''}>${v.name}</option>`
    ).join('');
    const units = p.units.map((u) =>
      `<button type="button" class="unit" data-add="${d.id}" data-add-cc="${u.cc}">+ ${u.label}</button>`
    ).join('');
    return `<div class="drink" data-id="${d.id}">
      <div class="drink-top">
        <select data-type="${d.id}" aria-label="술 종류">${opts}</select>
        <button type="button" class="icon-btn" data-del="${d.id}" aria-label="삭제">×</button>
      </div>
      <div class="row" style="margin-top:8px">
        <label class="field">도수 (%)
          <input type="text" inputmode="decimal" value="${esc(d.abv)}" data-abv="${d.id}" aria-label="도수">
        </label>
        <label class="field">양 (cc) · 반 잔 ${drinkStep(d.type)}cc 단위
          <div class="stepper">
            <button type="button" class="step" data-vol-step="${d.id}" data-dir="-1" aria-label="양 줄이기">−</button>
            <input type="text" inputmode="decimal" value="${esc(d.cc)}" data-vol="${d.id}" placeholder="${p.glass}" aria-label="양">
            <button type="button" class="step" data-vol-step="${d.id}" data-dir="1" aria-label="양 늘리기">＋</button>
          </div>
          <div class="glasses" data-glasses="${d.id}">${glassText(d)}</div>
        </label>
      </div>
      <div class="units">${units}</div>
    </div>`;
  }).join('');
}

function applyModeUI() {
  $('sex-m').classList.toggle('on', state.r === R_MALE);
  $('sex-f').classList.toggle('on', state.r === R_FEMALE);
  $('mode-ago').classList.toggle('on', state.mode === 'ago');
  $('mode-at').classList.toggle('on', state.mode === 'at');
  $('ago-fields').hidden = state.mode !== 'ago';
  $('at-fields').hidden = state.mode !== 'at';
}

let applyingForm = false;

function renderForm() {
  applyingForm = true;
  try {
    $('weight').value = state.weight;
    $('hours').value = state.hours;
    $('minutes').value = state.minutes;
    $('drank-at').value = state.drankAt;
    applyModeUI();
    renderDrinks();
    renderResult();
  } finally {
    applyingForm = false;
  }
}

function missingList() {
  const missing = [];
  const weight = parseNumber(state.weight);
  if (!(weight > 0)) missing.push('체중');
  const drinks = state.drinks.filter((d) => parseNumber(d.cc) > 0 && parseNumber(d.abv) > 0);
  const anyVol = state.drinks.some((d) => parseNumber(d.cc) > 0);
  const anyAbv = state.drinks.some((d) => parseNumber(d.abv) > 0);
  if (!drinks.length) {
    if (!anyVol) missing.push('술의 양');
    else if (!anyAbv) missing.push('술의 도수');
    else missing.push('술의 양과 도수');
  }
  const elapsed = elapsedHours();
  if (elapsed.reason === 'future') missing.push('마신 시각(미래가 아니라 지난 시각)');
  else if (elapsed.reason === 'time' || elapsed.hours === null) missing.push('마신 시간');
  return { missing, weight, drinks, elapsed };
}

function renderResult() {
  const card = $('result-card');
  const box = $('result');
  const { missing, weight, drinks, elapsed } = missingList();
  if (missing.length) {
    card.className = 'card result';
    box.innerHTML = `<p class="empty">계산하려면 다음을 입력해 주세요: <b>${missing.join(', ')}</b></p>`;
    return;
  }
  const est = estimate({
    weightKg: weight,
    r: state.r,
    drinks: drinks.map((d) => ({ cc: parseNumber(d.cc), abv: parseNumber(d.abv) })),
    hoursElapsed: elapsed.hours,
  });
  const level = levelFromBac(est.maxNow);
  card.className = `card result level-${level}`;
  const range = (est.minNow === 0 && est.maxNow === 0)
    ? '0%'
    : `${fmtBac(est.minNow)} ~ ${fmtBac(est.maxNow)}%`;
  const to03 = est.toSuspend.already
    ? '이미 0.03% 미만으로 추정됩니다.'
    : fmtWhen(est.toSuspend.remaining);
  const to0 = est.toZero.already
    ? '이미 거의 0%로 추정됩니다.'
    : fmtWhen(est.toZero.remaining);
  box.innerHTML = `
    <div class="label">현재 추정 혈중농도</div>
    <div class="bac">${range}</div>
    <div class="peak">최고 농도 약 ${fmtBac(est.peak)}% · 알코올 ${est.grams.toFixed(1)}g</div>
    <div class="badge level-${level}">${badgeText(level)}</div>
    <div class="times">
      <div><b>0.03% 미만까지 (느린 분해 기준)</b><span>${to03}</span></div>
      <div><b>0%까지 (느린 분해 기준)</b><span>${to0}</span></div>
    </div>
    <p class="hint">범위는 시간당 0.015%(빠름) ~ 0.010%(느림) 분해를 가정한 값입니다. 예상 시각은 느린 분해 기준입니다.</p>
  `;
}

function tick() {
  if (applyingForm) return;
  syncFromDom();
  save();
  updateGlassLabels();
  renderResult();
}

function stepWeight(dir) {
  syncFromDom();
  const n = parseNumber(state.weight);
  const next = !Number.isFinite(n) || n <= 0 ? 70 : n + dir;
  state.weight = String(Math.min(300, Math.max(1, Math.round(next))));
  $('weight').value = state.weight;
  tick();
}

function stepVolume(id, dir) {
  syncFromDom();
  const d = state.drinks.find((x) => x.id === id);
  if (!d) return;
  const step = drinkStep(d.type);
  const n = parseNumber(d.cc);
  const base = Number.isFinite(n) && n > 0 ? n : 0;
  const next = Math.max(0, Math.round(base + dir * step));
  d.cc = next === 0 ? '' : String(next);
  const input = document.querySelector(`[data-vol="${id}"]`);
  if (input) input.value = d.cc;
  tick();
}

function stepAgo(dir) {
  syncFromDom();
  const h = parseNumber(state.hours);
  const m = parseNumber(state.minutes);
  const total = Math.round(((Number.isFinite(h) ? h : 0) * 60) + (Number.isFinite(m) ? m : 0));
  const next = Math.min(72 * 60, Math.max(0, total + dir * 30));
  state.hours = String(Math.floor(next / 60));
  state.minutes = String(next % 60);
  $('hours').value = state.hours;
  $('minutes').value = state.minutes;
  tick();
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function toLocalInput(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultDrankAt() {
  return toLocalInput(new Date(Date.now() - 90 * 60 * 1000));
}

function stepDrankAt(dir) {
  syncFromDom();
  const cur = state.drankAt ? new Date(state.drankAt) : new Date(Date.now() - 90 * 60 * 1000);
  const t = cur.getTime();
  const base = Number.isNaN(t) ? Date.now() - 90 * 60 * 1000 : t;
  let next = base + dir * 30 * 60 * 1000;
  if (next > Date.now()) next = Date.now();
  state.drankAt = toLocalInput(new Date(next));
  $('drank-at').value = state.drankAt;
  tick();
}


let resetNoteTimer = 0;
function showResetNotice() {
  const el = $('reset-note');
  if (!el) return;
  el.hidden = false;
  el.textContent = '입력이 초기화됐어요';
  clearTimeout(resetNoteTimer);
  resetNoteTimer = setTimeout(() => {
    el.hidden = true;
  }, 2500);
}

function bind() {
  onInputChange($('weight'), tick);
  onInputChange($('hours'), tick);
  onInputChange($('minutes'), tick);
  onInputChange($('drank-at'), tick);

  $('sex-m').addEventListener('click', () => {
    syncFromDom();
    state.r = R_MALE;
    applyModeUI();
    tick();
  });
  $('sex-f').addEventListener('click', () => {
    syncFromDom();
    state.r = R_FEMALE;
    applyModeUI();
    tick();
  });
  $('mode-ago').addEventListener('click', () => {
    syncFromDom();
    state.mode = 'ago';
    applyModeUI();
    tick();
  });
  $('mode-at').addEventListener('click', () => {
    syncFromDom();
    state.mode = 'at';
    if (!state.drankAt) state.drankAt = defaultDrankAt();
    $('drank-at').value = state.drankAt;
    applyModeUI();
    tick();
  });

  bindRepeat($('weight-minus'), () => stepWeight(-1));
  bindRepeat($('weight-plus'), () => stepWeight(1));
  bindRepeat($('ago-minus'), () => stepAgo(-1));
  bindRepeat($('ago-plus'), () => stepAgo(1));
  bindRepeat($('at-minus'), () => stepDrankAt(-1));
  bindRepeat($('at-plus'), () => stepDrankAt(1));

  $('add-drink').addEventListener('click', () => {
    syncFromDom();
    state.drinks.push(defaultDrink(nextId++, 'wine'));
    renderDrinks();
    tick();
  });

  bindRepeat($('drinks'), (ev) => {
    const btn = ev.target.closest('[data-vol-step]');
    if (!btn) return;
    stepVolume(Number(btn.dataset.volStep), Number(btn.dataset.dir));
  }, (ev) => !!ev.target.closest('[data-vol-step]'));

  $('drinks').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      syncFromDom();
      const id = Number(del.dataset.del);
      if (state.drinks.length === 1) {
        state.drinks[0] = defaultDrink(nextId++, 'wine');
      } else {
        state.drinks = state.drinks.filter((d) => d.id !== id);
      }
      renderDrinks();
      tick();
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) {
      syncFromDom();
      const id = Number(add.dataset.add);
      const d = state.drinks.find((x) => x.id === id);
      if (d) {
        const cur = parseNumber(d.cc);
        d.cc = String(Math.round((Number.isFinite(cur) && cur > 0 ? cur : 0) + Number(add.dataset.addCc)));
      }
      renderDrinks();
      tick();
    }
  });

  $('drinks').addEventListener('change', (e) => {
    const t = e.target.closest('[data-type]');
    if (t) {
      syncFromDom();
      const d = state.drinks.find((x) => x.id === Number(t.dataset.type));
      if (d) {
        d.type = t.value;
        const p = PRESETS[d.type];
        if (p) {
          d.abv = p.abv;
          if (!(parseNumber(d.cc) > 0)) d.cc = String(p.glass);
        }
      }
      renderDrinks();
      tick();
      return;
    }
    tick();
  });
  $('drinks').addEventListener('input', tick);

  $('calc-btn').addEventListener('click', () => {
    tick();
    $('result-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('reset').addEventListener('click', () => {
    state = freshState();
    nextId = 2;
    try { localStorage.removeItem(STORE); } catch {}
    renderForm();
    showResetNotice();
  });
}

const APP_VERSION = '1.7';
const SHARE_URL = 'https://sulkkae.pages.dev/';
const SHARE_TITLE = '술깨 · 혈중알코올농도 계산기';
const SHARE_TEXT = '위드마크 공식으로 혈중알코올농도를 추정하는 간단한 계산기예요. 추정치이며 운전 판단에 쓰지 마세요.';

function shareMessage() {
  return `${SHARE_TITLE}\n\n${SHARE_TEXT}\n\n${SHARE_URL}`;
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const t = document.createElement('textarea');
    t.value = text;
    t.setAttribute('readonly', '');
    t.style.position = 'fixed';
    t.style.left = '-9999px';
    document.body.appendChild(t);
    t.focus();
    t.select();
    t.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    t.remove();
    return !!ok;
  } catch {
    return false;
  }
}


function bindFeedback() {
  const sheet = $('feedback-sheet');
  const form = $('feedback-form');
  const message = $('feedback-message');
  const count = $('feedback-count');
  const status = $('feedback-status');
  const submit = $('feedback-submit');
  if (!sheet || !form || !message) return;

  const open = () => {
    sheet.hidden = false;
    document.body.classList.add('sheet-open');
    status.hidden = true;
    status.textContent = '';
    status.className = 'feedback-status';
    form.hidden = false;
    submit.disabled = false;
    message.focus();
  };
  const close = () => {
    sheet.hidden = true;
    document.body.classList.remove('sheet-open');
  };

  const updateCount = () => {
    const n = [...message.value].length;
    if (count) count.textContent = `${n} / 1000`;
  };
  message.addEventListener('input', updateCount);
  updateCount();

  $('feedback-open')?.addEventListener('click', open);
  $('feedback-close')?.addEventListener('click', close);
  $('feedback-backdrop')?.addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheet.hidden) close();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = message.value.trim();
    if (!text) {
      status.hidden = false;
      status.className = 'feedback-status err';
      status.textContent = '내용을 입력해 주세요.';
      return;
    }
    if ([...text].length > 1000) {
      status.hidden = false;
      status.className = 'feedback-status err';
      status.textContent = '1,000자 이내로 적어 주세요.';
      return;
    }
    submit.disabled = true;
    status.hidden = false;
    status.className = 'feedback-status';
    status.textContent = '보내는 중…';
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: text,
          version: APP_VERSION,
          website: ($('feedback-website') || {}).value || '',
        }),
      });
      if (res.status === 429) throw new Error('조금 뒤에 다시 시도해 주세요.');
      if (!res.ok) throw new Error('보내지 못했어요. 잠시 후 다시 시도해 주세요.');
      form.hidden = true;
      message.value = '';
      updateCount();
      status.className = 'feedback-status ok';
      status.textContent = '고맙습니다, 잘 받았어요';
    } catch (err) {
      status.className = 'feedback-status err';
      status.textContent = err && err.message ? err.message : '보내지 못했어요. 잠시 후 다시 시도해 주세요.';
      submit.disabled = false;
    }
  });
}

function bindShare() {
  const sheet = $('share-sheet');
  const nativeBtn = $('share-native');
  const copyBtn = $('share-copy');
  const copyMsg = $('share-copy-msg');
  if (!sheet) return;

  const open = () => {
    sheet.hidden = false;
    document.body.classList.add('sheet-open');
    nativeBtn.hidden = !navigator.share;
    $('share-close')?.focus();
  };
  const close = () => {
    sheet.hidden = true;
    document.body.classList.remove('sheet-open');
  };

  $('share-open')?.addEventListener('click', open);
  $('share-close')?.addEventListener('click', close);
  $('share-backdrop')?.addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheet.hidden) close();
  });

  nativeBtn?.addEventListener('click', async () => {
    try {
      await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url: SHARE_URL });
      close();
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  });

  copyBtn?.addEventListener('click', async () => {
    const ok = await copyText(SHARE_URL);
    if (copyMsg) copyMsg.hidden = !ok;
    if (copyBtn) copyBtn.textContent = ok ? '복사됨' : '복사에 실패했어요';
    setTimeout(() => {
      if (copyBtn) copyBtn.textContent = '링크 복사';
      if (copyMsg) copyMsg.hidden = true;
    }, 2000);
  });

  const body = encodeURIComponent(shareMessage());
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const sms = $('share-sms');
  const mail = $('share-mail');
  if (sms) sms.href = ios ? `sms:&body=${body}` : `sms:?body=${body}`;
  if (mail) mail.href = `mailto:?subject=${encodeURIComponent(SHARE_TITLE)}&body=${body}`;

  $('share-qr-save')?.addEventListener('click', async (e) => {
    try {
      const res = await fetch(new URL('qr.png', SHARE_URL));
      if (!res.ok) return;
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = '혈중알코올농도계산기-QR.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      e.preventDefault();
    } catch {
      /* fall through to the static download link */
    }
  });
}

load();
bind();
bindShare();
bindFeedback();
renderForm();
setInterval(() => { if (state.mode === 'at') { syncFromDom(); renderResult(); } }, 30000);
