// Панель патруля: тапсырмалар, мәртебе, геопозиция.
import { get, patch } from '../api.js';
import { state, hashQuery, setHashQuery } from '../store.js';
import {
  h, clear, icon, badge, prioBadge, patrolBadge, typeIcon, timeAgo, pagination, empty, toast, showError,
  STATUS_ACTION, PATROL_STATUS, beep, newItemsWatcher, unreadBadge, notify,
} from '../ui.js';

const NEXT = { assigned: 'en_route', en_route: 'on_scene', on_scene: 'resolved' };

export async function patrolView(root) {
  const me = await get('/auth/me');
  state.patrol = me.patrol;
  if (!state.patrol) {
    clear(root, h('div', { class: 'card empty' }, h('h2', {}, 'Патрульге бекітілмегенсіз'), h('p', {}, 'Әкімшіге хабарласыңыз.')));
    return;
  }
  const q = hashQuery();
  const p = { tab: q.get('tab') || 'active', page: Number(q.get('page')) || 1 };
  const header = h('div', { class: 'card' });
  const list = h('div');
  const pager = h('div');
  const tabs = h('div', { class: 'tabs' });
  let watchId = null;

  function drawHeader() {
    const pt = state.patrol;
    const sel = h('select', { 'aria-label': 'Патруль мәртебесі', onchange: async () => {
      try { state.patrol = await patch('/patrols/me/status', { status: sel.value }); toast('Мәртебе жаңартылды', 'success'); } catch (e) { showError(e); }
      drawHeader();
    } }, Object.entries(PATROL_STATUS).map(([v, l]) => h('option', { value: v }, l)));
    sel.value = pt.status;
    const share = h('input', { type: 'checkbox', checked: watchId !== null, onchange: () => toggleWatch(share.checked) });
    clear(header, h('div', { class: 'row between' },
      h('div', { class: 'row' }, h('span', { class: 'li-icon', style: { background: '#1e3a8a55', color: '#93c5fd', width: '48px', height: '48px' } }, icon('car')),
        h('div', {}, h('h2', { style: { margin: 0 } }, pt.call_sign), h('div', { class: 'muted small' }, `${pt.district} ауданы · ${state.user.full_name}`))),
      h('div', { class: 'row' }, patrolBadge(pt.status), sel)),
    h('div', { class: 'row', style: { marginTop: '.8rem' } },
      h('button', { class: 'btn ghost sm', onclick: () => sendLocation() }, icon('locate'), 'Орнымды жаңарту'),
      h('label', { class: 'row small' }, share, 'Геопозицияны автоматты жіберу'),
      h('span', { class: 'muted small' }, pt.lat != null ? `Соңғы орын: ${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)} · ${timeAgo(pt.updated_at)}` : 'Орын белгісіз')));
  }

  function sendLocation(silent = false) {
    if (!navigator.geolocation) return toast('Геолокация қолжетімсіз', 'error');
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        state.patrol = await patch('/patrols/me/location', { lat: pos.coords.latitude, lng: pos.coords.longitude });
        if (!silent) toast('Орын жаңартылды', 'success');
        drawHeader();
      } catch (e) { showError(e); }
    }, () => !silent && toast('Орынды анықтау мүмкін болмады', 'error'), { enableHighAccuracy: true, timeout: 10000 });
  }
  function toggleWatch(on) {
    if (on) { sendLocation(true); watchId = setInterval(() => sendLocation(true), 30000); } else { clearInterval(watchId); watchId = null; }
  }

  const watchTasks = newItemsWatcher((fresh) => {
    beep();
    fresh.forEach((i) => toast(`Жаңа тапсырма №${i.number}: ${i.type_name}, ${i.address}`, 'error'));
    notify(`Жаңа тапсырма №${fresh[0].number}`, `${fresh[0].type_name}, ${fresh[0].address}`, { url: `/incidents/${fresh[0].id}`, tag: 'new-task' });
    document.title = '🚨 Жаңа тапсырма — QAMQOR';
    setTimeout(() => { document.title = 'QAMQOR 2.0'; }, 8000);
  });

  async function load() {
    setHashQuery(p);
    const activeNow = await get('/incidents', { status: 'assigned,en_route,on_scene', per_page: 50 });
    watchTasks(activeNow.items);
    const status = p.tab === 'active' ? 'assigned,en_route,on_scene' : 'resolved';
    const [res, counts] = await Promise.all([
      get('/incidents', { status, page: p.page, per_page: 10, sort: p.tab === 'active' ? 'priority' : 'updated_at' }),
      get('/incidents/counts'),
    ]);
    const active = counts.assigned + counts.en_route + counts.on_scene;
    clear(tabs,
      h('button', { class: 'tab' + (p.tab === 'active' ? ' active' : ''), onclick: () => { p.tab = 'active'; p.page = 1; load(); } }, 'Белсенді', h('span', { class: 'count' }, active)),
      h('button', { class: 'tab' + (p.tab === 'done' ? ' active' : ''), onclick: () => { p.tab = 'done'; p.page = 1; load(); } }, 'Аяқталған', h('span', { class: 'count' }, counts.resolved)));
    clear(list, res.items.length ? res.items.map(taskCard) : empty(p.tab === 'active' ? 'Белсенді тапсырма жоқ' : 'Аяқталған тапсырма жоқ'));
    clear(pager, pagination(res.meta, (n) => { p.page = n; load(); }));
  }

  function taskCard(inc) {
    const next = NEXT[inc.status];
    return h('div', { class: 'card', style: { marginBottom: '.7rem' } },
      h('div', { class: 'row between' },
        h('div', { class: 'row' }, typeIcon(inc.type_icon),
          h('div', {}, h('b', {}, `№${inc.number} — ${inc.type_name}`), h('div', { class: 'muted small' }, `${inc.address} · ${timeAgo(inc.created_at)}`))),
        h('div', { class: 'row' }, prioBadge(inc.priority), badge(inc.status), unreadBadge(inc))),
      h('p', { class: 'small', style: { margin: '.6rem 0' } }, inc.description),
      h('div', { class: 'row' },
        next ? h('button', { class: 'btn primary', onclick: async () => {
          try { await patch(`/incidents/${inc.id}/status`, { status: next }); toast('Мәртебе жаңартылды', 'success'); load(); } catch (e) { showError(e); }
        } }, STATUS_ACTION[next]) : null,
        inc.lat != null && next ? h('a', { class: 'btn ghost', target: '_blank', rel: 'noopener noreferrer',
          href: `https://www.google.com/maps/dir/?api=1&destination=${inc.lat},${inc.lng}&travelmode=driving` }, icon('nav'), 'Навигация') : null,
        h('a', { class: 'btn ghost', href: `#/incidents/${inc.id}` }, 'Толығырақ')));
  }

  clear(root, h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Менің тапсырмаларым'),
    h('p', { class: 'muted small' }, 'Оператор тағайындаған шақырулар осында бірден шығады (дыбыстық сигналмен).'))), header,
    h('div', { class: 'card' }, tabs, list, pager));
  drawHeader();
  await load();
  const timer = setInterval(() => load().catch(() => {}), 8000);
  return () => { clearInterval(timer); if (watchId) clearInterval(watchId); };
}
