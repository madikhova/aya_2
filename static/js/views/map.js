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

// ---------------------------------------------------------------- жылу картасы (heatmap)

/** Canvas қабаты: әр оқиға — жартылай мөлдір дақ; қабаттасқан жерлер «қызады» (көк → жасыл → сары → қызыл). */
function heatPalette() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 1;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  [[0.0, '#1e3a8a'], [0.25, '#2563eb'], [0.45, '#22d3ee'], [0.6, '#84cc16'], [0.75, '#facc15'], [0.9, '#f97316'], [1.0, '#dc2626']]
    .forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
}

export function heatLayer(points = []) {
  let map = null;
  let canvas = null;
  let palette = null;
  const layer = L.Layer.extend({
    onAdd(m) {
      map = m;
      canvas = L.DomUtil.create('canvas', 'heat-canvas leaflet-zoom-hide');
      canvas.style.pointerEvents = 'none';
      map.getPanes().overlayPane.appendChild(canvas);
      map.on('moveend zoomend resize', draw);
      draw();
    },
    onRemove() {
      map.off('moveend zoomend resize', draw);
      canvas.remove();
      map = null;
    },
  });
  const inst = new layer();
  inst.setPoints = (pts) => { points = pts; draw(); };

  function draw() {
    if (!map) return;
    const size = map.getSize();
    canvas.width = size.x; canvas.height = size.y;
    L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size.x, size.y);
    const zoom = map.getZoom();
    const r = Math.max(14, Math.min(48, 6 * (zoom - 8)));
    for (const [lat, lng, w] of points) {
      const p = map.latLngToContainerPoint([lat, lng]);
      if (p.x < -r || p.y < -r || p.x > size.x + r || p.y > size.y + r) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, `rgba(0,0,0,${0.35 * w})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    if (!size.x || !size.y) return;
    palette = palette || heatPalette();
    const img = ctx.getImageData(0, 0, size.x, size.y);
    const d = img.data;
    for (let i = 3; i < d.length; i += 4) {
      const a = d[i];
      if (!a) continue;
      const j = Math.min(255, a * 2) * 4;
      d[i - 3] = palette[j]; d[i - 2] = palette[j + 1]; d[i - 1] = palette[j + 2];
      d[i] = Math.min(220, 60 + a * 2);
    }
    ctx.putImageData(img, 0, 0);
  }
  return inst;
}

// ---------------------------------------------------------------- страница «Карта»

const fmtEta = (sec) => (sec >= 60 ? `${Math.ceil(sec / 60)} мин` : `${sec} с`);

export async function mapView(root, _params, query) {
  const isStaff = ['operator', 'admin'].includes(state.user.role);
  const types = await getTypesSafe();
  const enabled = new Set(types.map((t) => t.id));
  const layers = { patrols: isStaff, cameras: false, heat: isStaff && query?.get('heat') === '1' };
  let heatDays = 30;

  const mapEl = h('div', { class: 'map tall' });
  const counters = h('div', { class: 'row' });
  const heatInfo = h('div', { class: 'muted small' });
  const heatPeriod = h('select', { 'aria-label': 'Кезең', disabled: !layers.heat, onchange: (e) => { heatDays = Number(e.target.value); loadHeat(); } },
    [[7, '7 күн'], [30, '30 күн'], [90, '90 күн'], [365, '1 жыл']].map(([v, l]) => h('option', { value: v, selected: v === heatDays }, l)));
  const legend = h('div', { class: 'legend' },
    h('b', {}, 'Оқиғалар'),
    types.map((t) => {
      const [, color] = typeStyle(t.icon);
      const cb = h('input', { type: 'checkbox', checked: true, onchange: () => { cb.checked ? enabled.add(t.id) : enabled.delete(t.id); draw(); } });
      return h('label', {}, cb, h('span', { class: 'sw', style: { background: color } }), t.name_kk);
    }),
    h('b', { style: { marginTop: '.5rem' } }, 'Қабаттар'),
    isStaff ? h('label', {}, h('input', { type: 'checkbox', checked: true, onchange: (e) => { layers.patrols = e.target.checked; drawPatrols(); } }), 'Патрульдер') : null,
    h('label', {}, h('input', { type: 'checkbox', onchange: (e) => { layers.cameras = e.target.checked; draw(); } }), 'Бейнебақылау (CCTV)'),
    isStaff ? h('label', {}, h('input', { type: 'checkbox', checked: layers.heat, onchange: (e) => {
      layers.heat = e.target.checked; heatPeriod.disabled = !layers.heat; toggleHeat();
    } }), icon('flame'), 'Жылу картасы') : null,
    isStaff ? h('div', { class: 'heat-ctl' }, heatPeriod, heatInfo,
      h('div', { class: 'heat-scale', 'aria-hidden': 'true' }), h('div', { class: 'row between muted small' }, h('span', {}, 'Аз'), h('span', {}, 'Көп'))) : null);

  clear(root,
    h('div', { class: 'page-head' }, h('h1', {}, 'Карта (оқиғалар және патрульдер)'), counters),
    h('div', { class: 'map-layout' }, h('div', { class: 'card' }, legend), mapEl));

  const map = makeMap(mapEl);
  if (!map) return;
  const group = L.layerGroup().addTo(map);
  const routes = L.layerGroup().addTo(map);
  const patrolLayer = L.layerGroup().addTo(map);
  const patrolMarkers = new Map();
  const heat = heatLayer();
  let data = { incidents: [], patrols: [], cameras: [] };

  async function loadHeat() {
    if (!layers.heat) return;
    const to = new Date();
    const from = new Date(to.getTime() - (heatDays - 1) * 86400000);
    const iso = (d) => d.toISOString().slice(0, 10);
    const res = await get('/stats/heatmap', { date_from: iso(from), date_to: iso(to) });
    heat.setPoints(res.points);
    heatInfo.textContent = `${res.count} оқиға`;
  }
  function toggleHeat() {
    if (layers.heat) { heat.addTo(map); loadHeat().catch(() => {}); } else { heat.remove(); heatInfo.textContent = ''; }
  }

  async function load() {
    const [inc, cam] = await Promise.all([
      get('/incidents', { status: 'open', per_page: 100, sort: 'created_at' }),
      get('/cameras', { per_page: 100 }).catch(() => ({ items: [] })),
    ]);
    data.incidents = inc.items;
    data.cameras = cam.items;
    draw();
    await loadPatrols();
  }

  async function loadPatrols() {
    if (!isStaff) return;
    data.patrols = (await get('/patrols', { per_page: 100 })).items;
    drawPatrols();
  }

  function draw() {
    group.clearLayers();
    const incs = data.incidents.filter((i) => i.lat != null && enabled.has(i.type_id));
    incs.forEach((i) => incidentMarker(i).addTo(group));
    if (layers.cameras) data.cameras.forEach((c) => cameraMarker(c).addTo(group));
    updateCounters();
  }

  function updateCounters() {
    const incs = data.incidents.filter((i) => i.lat != null && enabled.has(i.type_id));
    const online = data.patrols.filter((p) => p.lat != null && p.status !== 'offline');
    const moving = data.patrols.filter((p) => p.moving);
    clear(counters,
      isStaff ? h('span', { class: 'badge s-free' }, `Онлайн патрульдер: ${online.length}`) : null,
      moving.length ? h('span', { class: 'badge b-en_route' }, icon('car'), ` Жолда: ${moving.length}`) : null,
      h('span', { class: 'badge b-new' }, `Белсенді шақырулар: ${incs.length}`));
  }

  // Патрульдер: маркер қайта құрылмайды, тек орны жылжиды (CSS transition арқылы тегіс қозғалыс)
  function drawPatrols() {
    routes.clearLayers();
    const online = layers.patrols ? data.patrols.filter((p) => p.lat != null && p.status !== 'offline') : [];
    const ids = new Set(online.map((p) => p.id));
    for (const [id, m] of patrolMarkers) if (!ids.has(id)) { patrolLayer.removeLayer(m); patrolMarkers.delete(id); }
    for (const p of online) {
      let m = patrolMarkers.get(p.id);
      const key = `${p.status}|${p.moving ? 1 : 0}`;
      if (!m || m._qKey !== key) {
        if (m) patrolLayer.removeLayer(m);
        m = patrolMarker(p).addTo(patrolLayer);
        m._qKey = key;
        patrolMarkers.set(p.id, m);
      } else {
        m.setLatLng([p.lat, p.lng]);
      }
      const el = m.getElement();
      if (el) el.classList.toggle('moving', !!p.moving);
      if (p.target_lat != null && (p.moving || p.gps)) {
        L.polyline([[p.lat, p.lng], [p.target_lat, p.target_lng]], { color: '#f59e0b', weight: 4, dashArray: '8 8', opacity: 0.9 }).addTo(routes);
        m.bindTooltip(`${p.call_sign} → №${p.incident_number}` + (p.moving ? ` · ${fmtEta(p.eta_seconds)}` : ''),
          { permanent: true, direction: 'top', offset: [0, -14], className: 'eta-tip' });
      } else if (m.getTooltip()) {
        m.unbindTooltip();
      }
    }
    updateCounters();
  }

  await load();
  if (layers.heat) toggleHeat();
  const timer = setInterval(() => load().catch(() => {}), 20000);
  // қозғалыстағы патруль болса — орнын жиі жаңарту (2 с)
  const fast = setInterval(() => { if (data.patrols.some((p) => p.moving)) loadPatrols().catch(() => {}); }, 2000);
  return () => { clearInterval(timer); clearInterval(fast); map.remove(); };
}
