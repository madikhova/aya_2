// Панель оператора 102: шақырулар тізімі (іздеу, сүзгі, сұрыптау, беттеу) және бейнебақылау.
import { riskBadge, campaignBanner } from './security.js';
import { get, patch } from '../api.js';
import { state, navigate, getTypes, getDistricts, hashQuery, setHashQuery } from '../store.js';
import {
  h, clear, icon, badge, prioBadge, typeIcon, fmtDate, fmtTime, timeAgo, dataTable, pagination, searchBox, select,
  toast, showError, PRIORITY, empty, beep, newItemsWatcher, unreadBadge, notify,
} from '../ui.js';
import { feedTile, openCamera } from './cctv.js';

const TABS = [
  ['', 'Барлығы', 'all'], ['new', 'Жаңа', 'new'], ['accepted,assigned', 'Қабылданды', null],
  ['en_route,on_scene', 'Жолда', null], ['resolved', 'Аяқталды', 'resolved'], ['rejected,cancelled', 'Жабылған', null],
];

export async function opsView(root) {
  const [types, districts] = await Promise.all([getTypes(), getDistricts()]);
  const q = hashQuery();
  const p = {
    q: q.get('q') || '', status: q.get('status') || '', type_id: q.get('type_id') || '', priority: q.get('priority') || '',
    district: q.get('district') || '', date_from: q.get('date_from') || '', date_to: q.get('date_to') || '',
    sort: q.get('sort') || 'created_at', order: q.get('order') || 'desc', page: Number(q.get('page')) || 1, per_page: Number(q.get('per_page')) || 10,
  };
  const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
  const tableEl = h('div');
  const pagerEl = h('div');
  const updated = h('span', { class: 'muted small' });
  const banner = campaignBanner();

  const columns = [
    { key: 'number', label: '№', sortable: true, render: (r) => h('div', { class: 'stack-xs' }, h('b', {}, `#${r.number}`), riskBadge(r.risk)) },
    { key: 'created_at', label: 'Уақыты', sortable: true, render: (r) => h('span', { title: fmtDate(r.created_at) }, isToday(r.created_at) ? fmtTime(r.created_at) : fmtDate(r.created_at)) },
    { key: 'type', label: 'Оқиға түрі', sortable: true, render: (r) => h('span', { class: 'row', style: { flexWrap: 'nowrap' } }, typeIcon(r.type_icon, 30), r.type_name) },
    { key: 'address', label: 'Мекенжай', render: (r) => r.address },
    { key: 'priority', label: 'Басымдық', sortable: true, render: (r) => prioBadge(r.priority) },
    { key: 'status', label: 'Мәртебе', sortable: true, render: (r) => h('div', { class: 'row', style: { gap: '.3rem' } }, badge(r.status), unreadBadge(r)) },
    { key: 'patrol', label: 'Патруль', render: (r) => r.patrol_call_sign || '—' },
    { key: 'act', label: 'Әрекет', class: 'actions', render: (r) => r.status === 'new'
      ? h('button', { class: 'btn sm primary', onclick: async () => {
        try { await patch(`/incidents/${r.id}/status`, { status: 'accepted' }); toast(`#${r.number} қабылданды`, 'success'); navigate(`/incidents/${r.id}`); } catch (e) { showError(e); }
      } }, 'Қабылдау')
      : h('a', { class: 'btn sm ghost', href: `#/incidents/${r.id}` }, 'Ашу') },
  ];

  async function loadCounts() {
    const c = await get('/incidents/counts');
    const val = (k) => k.split(',').reduce((s, x) => s + (x ? c[x] || 0 : 0), 0);
    clear(tabsEl, TABS.map(([v, label]) => h('button', {
      class: 'tab' + (p.status === v ? ' active' : ''), role: 'tab', 'aria-selected': String(p.status === v),
      onclick: () => { p.status = v; p.page = 1; load(); },
    }, label, h('span', { class: 'count' }, v ? val(v) : c.all))));
  }

  const watchNew = newItemsWatcher((fresh) => {
    beep();
    fresh.slice(0, 3).forEach((i) => toast(`Жаңа шақыру #${i.number}: ${i.type_name}, ${i.address}`, 'error'));
    const first = fresh[0];
    notify(`Жаңа шақыру #${first.number}`, `${first.type_name}, ${first.address}`, { url: `/incidents/${first.id}`, tag: 'new-call' });
  });
  async function checkNew() {
    const fresh = await get('/incidents', { status: 'new', per_page: 20, sort: 'created_at' });
    watchNew(fresh.items);
  }

  async function load() {
    setHashQuery(p);
    const [res] = await Promise.all([get('/incidents', p), loadCounts(), checkNew()]);
    clear(tableEl, dataTable({
      columns, rows: res.items, sort: p.sort, order: p.order, emptyText: 'Сүзгіге сәйкес шақыру жоқ',
      onSort: (s, o) => { p.sort = s; p.order = o; load(); },
      onRowClick: (r) => navigate(`/incidents/${r.id}`),
    }));
    clear(pagerEl, h('div', { class: 'pager-row' },
      pagination(res.meta, (n) => { p.page = n; load(); }),
      select([['10', '10 / бет'], ['20', '20 / бет'], ['50', '50 / бет']], String(p.per_page), (v) => { p.per_page = Number(v); p.page = 1; load(); }, 'Бет өлшемі')));
    updated.textContent = `Жаңартылды: ${fmtTime(new Date().toISOString())}`;
    banner.refresh();
  }

  const reset = () => { history.replaceState(null, '', '#/ops'); navigate('/ops'); };
  const dateInput = (key, label) => h('input', { type: 'date', value: p[key], 'aria-label': label, title: label, onchange: (e) => { p[key] = e.target.value; p.page = 1; load(); } });

  clear(root,
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, '102 Оператор — шақырулар'), updated),
      h('div', { class: 'row' },
        h('a', { class: 'btn ghost', href: '#/map' }, icon('map'), 'Карта'),
        h('button', { class: 'btn ghost', onclick: () => load().catch(showError) }, icon('refresh'), 'Жаңарту'))),
    banner,
    h('div', { class: 'card' },
      tabsEl,
      h('div', { class: 'toolbar' },
        searchBox(p.q, (v) => { p.q = v; p.page = 1; load(); }, 'Нөмір, мекенжай, сипаттама, азамат...'),
        select([['', 'Барлық түр'], ...types.map((t) => [String(t.id), t.name_kk])], p.type_id, (v) => { p.type_id = v; p.page = 1; load(); }, 'Оқиға түрі'),
        select([['', 'Кез келген басымдық'], ...Object.entries(PRIORITY)], p.priority, (v) => { p.priority = v; p.page = 1; load(); }, 'Басымдық'),
        select([['', 'Барлық аудан'], ...districts.map((d) => [d, d])], p.district, (v) => { p.district = v; p.page = 1; load(); }, 'Аудан'),
        dateInput('date_from', 'Басталу күні'), dateInput('date_to', 'Аяқталу күні'),
        h('button', { class: 'btn sm ghost', onclick: reset }, 'Тазалау')),
      tableEl, pagerEl));

  await load();
  // новые вызовы появляются без перезагрузки страницы
  const timer = setInterval(() => load().catch(() => {}), 10000);
  return () => clearInterval(timer);
}

function isToday(iso) {
  const d = new Date(iso);
  const n = new Date();
  return d.toDateString() === n.toDateString();
}

// ---------------------------------------------------------------- бейнебақылау

export async function camerasView(root) {
  const q = { q: '', page: 1 };
  const grid = h('div');
  const pager = h('div');
  async function load() {
    const res = await get('/cameras', { ...q, per_page: 12 });
    clear(grid, res.items.length ? h('div', { class: 'cam-grid' }, res.items.map((c) => h('div', { class: 'cam' },
      h('button', { class: 'screen', 'aria-label': `Камера ${c.code} ашу`, onclick: () => openCamera(c) }, feedTile(c)),
      h('div', { class: 'info' }, h('div', {}, h('b', {}, `Камера ${c.code}`), h('div', { class: 'muted small' }, c.address)),
        h('button', { class: 'btn sm primary', onclick: () => openCamera(c) }, icon('video'), 'Көру'))))) : empty('Камера табылмады', 'video'));
    clear(pager, pagination(res.meta, (n) => { q.page = n; load(); }));
  }
  clear(root, h('div', { class: 'page-head' },
    h('div', {}, h('h1', {}, 'Бейнебақылау (CCTV)'),
      h('p', { class: 'muted small' }, 'Қала камералары тікелей эфирде. Әр көру рөл бойынша тексеріледі және аудит журналына жазылады.'))),
  h('div', { class: 'card' },
    h('div', { class: 'toolbar' }, searchBox('', (v) => { q.q = v; q.page = 1; load(); }, 'Камера коды немесе мекенжай')),
    grid, pager));
  await load();
}
