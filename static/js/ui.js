import { t } from './i18n.js';
// UI-помощники. Все пользовательские данные выводятся через textContent (h() создаёт TextNode),
// innerHTML используется только для статических SVG-иконок из этого файла.

const ICONS = {
  mail: 'M4 6h16v12H4zM4 6l8 7 8-7',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
  key: 'M15 7a4 4 0 1 1-3.9 4.9L3 20v-3h3v-3h3l2.1-2.1A4 4 0 0 1 15 7zM16 10h.01',
  flame: 'M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z',
  timer: 'M12 9v4l3 2M9 2h6M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  chart: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  car: 'M5 17H3v-5l2.2-5.5A2 2 0 0 1 7 5h10a2 2 0 0 1 1.8 1.5L21 12v5h-2M3 12h18M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 17h6',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  video: 'M23 7l-7 5 7 5V7zM1 5h15v14H1z',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
  clip: 'M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  nav: 'M3 11l19-9-9 19-2-8-8-2z',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  theft: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  cyber: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18M6 6l12 12',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  pin: 'M12 22s-8-6-8-12a8 8 0 0 1 16 0c0 6-8 12-8 12zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  image: 'M3 3h18v18H3zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  tag: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01',
  locate: 'M12 2v3M12 19v3M2 12h3M19 12h3M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  mic: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  chat: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.9-.9L3 21l1.9-5A8.4 8.4 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5z',
  switch: 'M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5',
  maximize: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
};

export function icon(name, cls = 'ic') {
  const span = document.createElement('span');
  span.style.display = 'contents';
  const fill = name === 'star' ? 'currentColor' : 'none';
  span.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name] || ICONS.alert}"/></svg>`;
  return span.firstChild;
}
export const iconHTML = (name) => {
  const fill = name === 'star' ? 'currentColor' : 'none';
  return `<svg viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name] || ICONS.alert}"/></svg>`;
};

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = !!v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  appendAll(el, children);
  return el;
}

function appendAll(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el, ...children) {
  el.replaceChildren();
  appendAll(el, children);
  return el;
}

// ---------------------------------------------------------------- справочники подписей

export const STATUS = {
  new: 'Жаңа', accepted: 'Қабылданды', assigned: 'Патруль тағайындалды', en_route: 'Патруль жолда',
  on_scene: 'Оқиға орнында', resolved: 'Аяқталды', rejected: 'Қабылданбады', cancelled: 'Қайтарылды',
};
export const STATUS_ACTION = {
  accepted: 'Қабылдау', rejected: 'Қабылдамау', resolved: 'Аяқтау', en_route: 'Жолға шықтым',
  on_scene: 'Оқиға орнына келдім', assigned: 'Тағайындау',
};
export const PRIORITY = { low: 'Төмен', medium: 'Орташа', high: 'Жоғары', critical: 'Шұғыл' };
export const PATROL_STATUS = { free: 'Бос', busy: 'Бос емес', offline: 'Желіден тыс' };
export const ROLE = { citizen: 'Азамат', operator: '102 Оператор', patrol: 'Патруль', admin: 'Әкімші' };
export const TYPE_STYLE = {
  car: ['car', '#3b82f6'], theft: ['theft', '#f59e0b'], home: ['home', '#ec4899'], shield: ['shield', '#22c55e'],
  cyber: ['cyber', '#8b5cf6'], person: ['person', '#06b6d4'], alert: ['alert', '#94a3b8'],
};
export const typeStyle = (iconName) => TYPE_STYLE[iconName] || [iconName in ICONS ? iconName : 'alert', '#94a3b8'];

export const badge = (status) => h('span', { class: `badge b-${status}` }, STATUS[status] || status);
export const prioBadge = (p) => h('span', { class: `badge p-${p}` }, PRIORITY[p] || p);
export const patrolBadge = (s) => h('span', { class: `badge s-${s}` }, PATROL_STATUS[s] || s);

export function typeIcon(iconName, size = 40) {
  const [ic, color] = typeStyle(iconName);
  return h('span', { class: 'li-icon', style: { background: color + '26', color, width: size + 'px', height: size + 'px' } }, icon(ic));
}

// ---------------------------------------------------------------- форматирование

const pad = (n) => String(n).padStart(2, '0');
export function fmtDate(iso, withTime = true) {
  if (!iso) return '—';
  const d = new Date(iso);
  const date = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
  return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
}
export const fmtTime = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'жаңа ғана';
  if (s < 3600) return `${Math.floor(s / 60)} мин бұрын`;
  if (s < 86400) return `${Math.floor(s / 3600)} сағ бұрын`;
  return fmtDate(iso, false);
}
export const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' МБ' : Math.ceil(b / 1024) + ' КБ');
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function debounce(fn, ms = 350) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ---------------------------------------------------------------- toast / modal

export function toast(message, type = 'info') {
  const el = h('div', { class: `toast ${type}`, role: type === 'error' ? 'alert' : 'status' }, message);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), type === 'error' ? 6000 : 3500);
}

// ---------------------------------------------------------------- браузер хабарламалары (Notification API)

export const notifySupported = () => 'Notification' in window;
export const notifyPermission = () => (notifySupported() ? Notification.permission : 'unsupported');

export async function requestNotifications() {
  if (!notifySupported()) return 'unsupported';
  try { return await Notification.requestPermission(); } catch { return Notification.permission; }
}

/** Жүйелік хабарлама (браузер рұқсат берсе). Басқанда керекті бет ашылады. */
export function notify(title, body, { url, tag } = {}) {
  if (!notifySupported() || Notification.permission !== 'granted') return false;
  try {
    const n = new Notification(t(title), { body: t(body), tag, icon: '/static/img/logo.svg', badge: '/static/img/logo.svg' });
    n.onclick = () => { window.focus(); if (url) location.hash = url; n.close(); };
    return true;
  } catch { return false; } // мысалы, Android Chrome-да тек Service Worker арқылы
}

export function showError(err) {
  toast(err && err.message ? err.message : 'Белгісіз қате', 'error');
}

export function modal({ title, body, actions = [], onClose }) {
  const close = () => { backdrop.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const foot = actions.length ? h('div', { class: 'modal-foot' }, actions.map((a) => h('button', {
    class: `btn ${a.class || ''}`, type: a.type || 'button',
    onclick: async (e) => { if (a.onClick) { const r = await a.onClick(e); if (r !== false) close(); } else close(); },
  }, a.label))) : null;
  const dialog = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-head' }, h('h2', {}, title),
      h('button', { class: 'icon-btn', 'aria-label': 'Жабу', onclick: close }, icon('x'))),
    h('div', { class: 'modal-body' }, body), foot);
  const backdrop = h('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target === backdrop) close(); } }, dialog);
  document.body.append(backdrop);
  document.addEventListener('keydown', onKey);
  setTimeout(() => { const f = dialog.querySelector('input, select, textarea, button.primary'); f && f.focus(); }, 30);
  return { close, el: dialog };
}

export function confirmDialog(text, { okLabel = 'Растау', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    modal({
      title: 'Растау', body: h('p', {}, text),
      onClose: () => { if (!done) resolve(false); },
      actions: [
        { label: 'Бас тарту', class: 'ghost' },
        { label: okLabel, class: danger ? 'danger' : 'primary', onClick: () => { done = true; resolve(true); } },
      ],
    });
  });
}

export const spinner = () => h('div', { class: 'loading' }, h('div', { class: 'spinner', 'aria-label': 'Жүктелуде' }));
export const empty = (text, ic = 'list') => h('div', { class: 'empty' }, icon(ic), h('p', {}, text));

// ---------------------------------------------------------------- формы с валидацией

const MSG = {
  required: 'Міндетті өріс',
  minLength: (n) => `Кемінде ${n} таңба`,
  maxLength: (n) => `Ең көбі ${n} таңба`,
  min: (n) => `Кемінде ${n}`,
  max: (n) => `Ең көбі ${n}`,
  email: 'Email форматы қате',
  pattern: 'Формат қате',
};

/**
 * fields: [{name, label, type, required, minLength, maxLength, min, max, pattern, patternMsg,
 *           options:[[value,label]], placeholder, full, validate:(v, all)=>msg|null, hint}]
 */
export function buildForm(fields, values = {}, { cls = 'form-grid' } = {}) {
  const inputs = {};
  const errs = {};
  const wrappers = {};
  const formError = h('div', { class: 'form-error hidden', role: 'alert' });

  const nodes = fields.map((f) => {
    const id = `f_${f.name}_${Math.random().toString(36).slice(2, 7)}`;
    let input;
    const common = { id, name: f.name, required: !!f.required, placeholder: f.placeholder || '' };
    if (f.type === 'select') {
      input = h('select', common, (f.options || []).map(([v, l]) => h('option', { value: v }, l)));
      input.value = values[f.name] ?? f.default ?? (f.options?.[0]?.[0] ?? '');
    } else if (f.type === 'textarea') {
      input = h('textarea', { ...common, maxlength: f.maxLength, rows: f.rows || 4 });
      input.value = values[f.name] ?? '';
    } else if (f.type === 'checkbox') {
      input = h('input', { id, name: f.name, type: 'checkbox', checked: values[f.name] ?? f.default ?? false });
    } else {
      input = h('input', {
        ...common, type: f.type || 'text', maxlength: f.maxLength, min: f.min, max: f.max, step: f.step,
        autocomplete: f.autocomplete || 'off', inputmode: f.inputmode,
      });
      input.value = values[f.name] ?? '';
    }
    inputs[f.name] = input;
    errs[f.name] = h('div', { class: 'err', id: id + '_err' });
    input.setAttribute('aria-describedby', id + '_err');
    input.addEventListener('input', () => setFieldError(f.name, null));
    const label = h('label', { for: id }, f.label, f.required ? ' *' : '');
    const w = f.type === 'checkbox'
      ? h('div', { class: 'field' + (f.full ? ' full' : '') }, h('label', { class: 'row', for: id }, input, f.label), errs[f.name])
      : h('div', { class: 'field' + (f.full ? ' full' : '') }, label, input, f.hint ? h('div', { class: 'muted small' }, f.hint) : null, errs[f.name]);
    wrappers[f.name] = w;
    return w;
  });

  function setFieldError(name, msg) {
    if (!wrappers[name]) return false;
    wrappers[name].classList.toggle('invalid', !!msg);
    errs[name].textContent = msg || '';
    return true;
  }

  function data() {
    const out = {};
    for (const f of fields) {
      const el = inputs[f.name];
      if (f.type === 'checkbox') out[f.name] = el.checked;
      else if (f.type === 'number') out[f.name] = el.value === '' ? null : Number(el.value);
      else out[f.name] = el.value.trim();
      if (f.emptyNull && out[f.name] === '') out[f.name] = null;
    }
    return out;
  }

  function validate() {
    const d = data();
    let ok = true;
    for (const f of fields) {
      const v = d[f.name];
      let msg = null;
      const blank = v === '' || v === null;
      if (f.required && blank) msg = MSG.required;
      else if (!blank && typeof v === 'string') {
        if (f.minLength && v.length < f.minLength) msg = MSG.minLength(f.minLength);
        else if (f.maxLength && v.length > f.maxLength) msg = MSG.maxLength(f.maxLength);
        else if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v)) msg = MSG.email;
        else if (f.pattern && !new RegExp(f.pattern).test(v)) msg = f.patternMsg || MSG.pattern;
      } else if (!blank && typeof v === 'number') {
        if (f.min !== undefined && v < f.min) msg = MSG.min(f.min);
        else if (f.max !== undefined && v > f.max) msg = MSG.max(f.max);
      }
      if (!msg && f.validate) msg = f.validate(v, d);
      setFieldError(f.name, msg);
      if (msg) ok = false;
    }
    formError.classList.add('hidden');
    return ok ? d : null;
  }

  // ошибки сервера: {details:[{field,message}]} → под полями, остальное — общим блоком
  function setServerError(err) {
    let unmatched = [];
    for (const d of err.details || []) {
      if (!setFieldError(d.field, d.message)) unmatched.push(`${d.field}: ${d.message}`);
    }
    if (!err.details?.length || unmatched.length) {
      formError.textContent = unmatched.length ? `${err.message}. ${unmatched.join('; ')}` : err.message;
      formError.classList.remove('hidden');
    }
  }

  const el = h('div', { class: 'stack' }, formError, h('div', { class: cls }, nodes));
  return { el, inputs, data, validate, setServerError, setFieldError };
}

// ---------------------------------------------------------------- таблица и пагинация

/** columns: [{key, label, sortable, render:(row)=>Node|string, class}] */
export function dataTable({ columns, rows, sort, order, onSort, onRowClick, emptyText = 'Дерек жоқ' }) {
  if (!rows.length) return empty(emptyText);
  const head = h('tr', {}, columns.map((c) => {
    const active = c.sortable && sort === c.key;
    const th = h('th', {
      class: c.sortable ? 'sortable' : '', scope: 'col',
      'aria-sort': active ? (order === 'asc' ? 'ascending' : 'descending') : null,
      tabindex: c.sortable ? '0' : null,
    }, c.label, active ? h('span', { class: 'arrow' }, order === 'asc' ? '↑' : '↓') : null);
    if (c.sortable) {
      const go = () => onSort(c.key, active && order === 'desc' ? 'asc' : 'desc');
      th.addEventListener('click', go);
      th.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    }
    return th;
  }));
  const body = rows.map((r) => h('tr', { class: onRowClick ? 'clickable' : '', onclick: onRowClick ? (e) => { if (!e.target.closest('button, a, select')) onRowClick(r); } : null },
    columns.map((c) => h('td', { 'data-label': c.label, class: c.class || '' }, c.render ? c.render(r) : (r[c.key] ?? '—')))));
  return h('div', { class: 'table-wrap' }, h('table', { class: 'data responsive' }, h('thead', {}, head), h('tbody', {}, body)));
}

export function pagination(meta, onPage) {
  if (!meta || meta.total === 0) return h('div');
  const { page, pages, total, per_page: pp } = meta;
  const from = (page - 1) * pp + 1;
  const to = Math.min(page * pp, total);
  const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...nums].sort((a, b) => a - b);
  const btns = [];
  let prev = 0;
  for (const n of sorted) {
    if (n - prev > 1) btns.push(h('span', { class: 'muted' }, '…'));
    btns.push(h('button', { class: `btn sm ${n === page ? 'primary' : 'ghost'}`, 'aria-current': n === page ? 'page' : null, onclick: () => onPage(n) }, n));
    prev = n;
  }
  return h('nav', { class: 'pagination', 'aria-label': 'Беттер' },
    h('span', { class: 'muted' }, `${from}–${to} / ${total}`),
    h('div', { class: 'pages' },
      h('button', { class: 'btn sm ghost', disabled: page <= 1, onclick: () => onPage(page - 1), 'aria-label': 'Алдыңғы' }, '‹'),
      btns,
      h('button', { class: 'btn sm ghost', disabled: page >= pages, onclick: () => onPage(page + 1), 'aria-label': 'Келесі' }, '›')));
}

export function searchBox(value, onInput, placeholder = 'Іздеу...') {
  const input = h('input', { type: 'search', value, placeholder, 'aria-label': placeholder });
  input.addEventListener('input', debounce(() => onInput(input.value.trim()), 350));
  return h('div', { class: 'search' }, icon('search'), input);
}

export function select(options, value, onChange, label) {
  const s = h('select', { 'aria-label': label, onchange: () => onChange(s.value) },
    options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = value ?? '';
  return s;
}

// ---------------------------------------------------------------- сигнал о новых событиях

let audioCtx = null;
/** Короткий двухтональный сигнал (как у диспетчерской). Браузер может блокировать звук до первого клика. */
export function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18].forEach((t, i) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = i ? 660 : 880;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.15, audioCtx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.16);
      o.connect(g).connect(audioCtx.destination);
      o.start(audioCtx.currentTime + t);
      o.stop(audioCtx.currentTime + t + 0.17);
    });
  } catch { /* звук недоступен */ }
}

/** Отслеживает новые id между опросами и вызывает onNew для появившихся (первый опрос — без уведомлений). */
export function newItemsWatcher(onNew) {
  let known = null;
  return (items) => {
    const ids = new Set(items.map((i) => i.id));
    if (known) {
      const fresh = items.filter((i) => !known.has(i.id));
      if (fresh.length) onNew(fresh);
    }
    known = known ? new Set([...known, ...ids]) : ids;
  };
}

export const unreadBadge = (inc) => inc.last_message_role === 'citizen'
  ? h('span', { class: 'badge b-msg', title: 'Азаматтан жаңа хабарлама' }, icon('chat'), 'Жаңа хабарлама')
  : null;
