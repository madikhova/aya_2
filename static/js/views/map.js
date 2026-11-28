// Карта (Leaflet + OpenStreetMap). Всплывающие окна строятся из DOM-узлов, а не из HTML-строк.
import { get } from '../api.js';
import { state, getTypes } from '../store.js';
import { h, clear, icon, iconHTML, badge, prioBadge, patrolBadge, typeStyle, fmtTime } from '../ui.js';

const getTypesSafe = () => getTypes().catch(() => []);

export const ALMATY = [43.2389, 76.8897];

export function makeMap(el, { center = ALMATY, zoom = 12 } = {}) {
  if (!window.L) {
    clear(el, h('div', { class: 'map-fallback' }, icon('map'), h('div', {}, 'Карта жүктелмеді (интернет байланысын тексеріңіз).')));
    return null;
  }
  const map = L.map(el, { zoomControl: true, attributionControl: true }).setView(center, zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© OpenStreetMap',
  }).addTo(map);
  setTimeout(() => map.invalidateSize(), 50);
  return map;
}

export function pinIcon(iconName, color, kind = '') {
  return L.divIcon({
    className: '', iconSize: kind === 'camera' ? [24, 24] : [30, 30], iconAnchor: kind ? [15, 15] : [15, 30], popupAnchor: [0, -26],
    html: `<div class="pin ${kind}" style="background:${color}">${iconHTML(iconName)}</div>`,
  });
}

export function incidentMarker(inc) {
  const [ic, color] = typeStyle(inc.type_icon);
  const popup = h('div', { class: 'stack', style: { minWidth: '200px' } },
    h('div', { class: 'row between' }, h('b', {}, `№${inc.number} — ${inc.type_name}`)),
    h('div', { class: 'muted small' }, inc.address),
    h('div', { class: 'row' }, badge(inc.status), prioBadge(inc.priority), h('span', { class: 'muted small' }, fmtTime(inc.created_at))),
    h('a', { class: 'btn primary sm block', href: `#/incidents/${inc.id}` }, 'Толық ақпарат'));
  return L.marker([inc.lat, inc.lng], { icon: pinIcon(ic, color), title: `№${inc.number}` }).bindPopup(popup);
}

export function patrolMarker(p) {
  const color = { free: '#16a34a', busy: '#d97706', offline: '#475569' }[p.status] || '#1e3a8a';
  const popup = h('div', { class: 'stack' }, h('b', {}, p.call_sign),
    h('div', { class: 'muted small' }, `${p.district} ауданы${p.officer_name ? ' · ' + p.officer_name : ''}`), patrolBadge(p.status));
  return L.marker([p.lat, p.lng], { icon: pinIcon('car', color, 'patrol'), title: p.call_sign }).bindPopup(popup);
}

export function cameraMarker(c) {
  return L.marker([c.lat, c.lng], { icon: pinIcon('video', '#0f766e', 'camera'), title: c.code })
    .bindPopup(h('div', {}, h('b', {}, `Камера ${c.code}`), h('div', { class: 'muted small' }, c.address)));
}

// ---------------------------------------------------------------- страница «Карта»

export async function mapView(root) {
  const isStaff = ['operator', 'admin'].includes(state.user.role);
  const types = await getTypesSafe();
  const enabled = new Set(types.map((t) => t.id));
  const layers = { patrols: isStaff, cameras: false };

  const mapEl = h('div', { class: 'map tall' });
  const counters = h('div', { class: 'row' });
  const legend = h('div', { class: 'legend' },
    h('b', {}, 'Оқиғалар'),
    types.map((t) => {
      const [, color] = typeStyle(t.icon);
      const cb = h('input', { type: 'checkbox', checked: true, onchange: () => { cb.checked ? enabled.add(t.id) : enabled.delete(t.id); draw(); } });
      return h('label', {}, cb, h('span', { class: 'sw', style: { background: color } }), t.name_kk);
    }),
    h('b', { style: { marginTop: '.5rem' } }, 'Қабаттар'),
    isStaff ? h('label', {}, h('input', { type: 'checkbox', checked: true, onchange: (e) => { layers.patrols = e.target.checked; draw(); } }), 'Патрульдер') : null,
    h('label', {}, h('input', { type: 'checkbox', onchange: (e) => { layers.cameras = e.target.checked; draw(); } }), 'Бейнебақылау (CCTV)'));

  clear(root,
    h('div', { class: 'page-head' }, h('h1', {}, 'Карта (оқиғалар және патрульдер)'), counters),
    h('div', { class: 'map-layout' }, h('div', { class: 'card' }, legend), mapEl));

  const map = makeMap(mapEl);
  if (!map) return;
  const group = L.layerGroup().addTo(map);
  let data = { incidents: [], patrols: [], cameras: [] };

  async function load() {
    const [inc, pat, cam] = await Promise.all([
      get('/incidents', { status: 'open', per_page: 100, sort: 'created_at' }),
      isStaff ? get('/patrols', { per_page: 100 }) : Promise.resolve({ items: [] }),
      get('/cameras', { per_page: 100 }).catch(() => ({ items: [] })),
    ]);
    data = { incidents: inc.items, patrols: pat.items, cameras: cam.items };
    draw();
  }

  function draw() {
    group.clearLayers();
    const incs = data.incidents.filter((i) => i.lat != null && enabled.has(i.type_id));
    incs.forEach((i) => incidentMarker(i).addTo(group));
    const online = data.patrols.filter((p) => p.lat != null && p.status !== 'offline');
    if (layers.patrols) online.forEach((p) => patrolMarker(p).addTo(group));
    if (layers.cameras) data.cameras.forEach((c) => cameraMarker(c).addTo(group));
    clear(counters,
      h('span', { class: 'badge s-free' }, `Онлайн патрульдер: ${online.length}`),
      h('span', { class: 'badge b-new' }, `Белсенді шақырулар: ${incs.length}`));
  }

  await load();
  const timer = setInterval(() => load().catch(() => {}), 20000);
  return () => { clearInterval(timer); map.remove(); };
}
