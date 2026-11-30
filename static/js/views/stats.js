// Статистика және есептер: KPI, динамика (сызықтық график), түрлер бойынша (дөңгелек диаграмма), аудандар.
import { get } from '../api.js';
import { getTypes, getDistricts, hashQuery, setHashQuery } from '../store.js';
import { h, clear, icon, typeStyle, isoDay, select, empty, STATUS, PRIORITY } from '../ui.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  children.flat().forEach((c) => c != null && el.append(c instanceof Node ? c : document.createTextNode(String(c))));
  return el;
}

function lineChart(points) {
  const W = 640, H = 230, L = 34, R = 10, T = 14, B = 28;
  const max = Math.max(4, ...points.map((p) => p.count));
  const x = (i) => L + (i * (W - L - R)) / Math.max(1, points.length - 1);
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const v = Math.round(max * f);
    return [s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: '#22304d', 'stroke-dasharray': '3 4' }),
      s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', fill: '#8d9ab5', 'font-size': 11 }, v)];
  });
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.count).toFixed(1)}`).join(' ');
  const area = `${path} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const step = Math.ceil(points.length / 8);
  const labels = points.map((p, i) => (i % step === 0 || i === points.length - 1)
    ? s('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', fill: '#8d9ab5', 'font-size': 11 }, p.date.slice(8, 10) + '.' + p.date.slice(5, 7)) : null);
  const dots = points.map((p, i) => s('circle', { cx: x(i), cy: y(p.count), r: 3, fill: '#2f6bff' }, s('title', {}, `${p.date}: ${p.count}`)));
  return s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Оқиғалар динамикасы' },
    s('defs', {}, s('linearGradient', { id: 'ga', x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: 0, 'stop-color': '#2f6bff', 'stop-opacity': 0.35 }), s('stop', { offset: 1, 'stop-color': '#2f6bff', 'stop-opacity': 0 }))),
    grid, s('path', { d: area, fill: 'url(#ga)' }), s('path', { d: path, fill: 'none', stroke: '#2f6bff', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
    dots, labels);
}

function donut(items, total) {
  const R = 80, r = 52, C = 95;
  let a0 = -Math.PI / 2;
  const arcs = items.filter((i) => i.count > 0).map((it) => {
    const a1 = a0 + (it.count / total) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad, ang) => `${C + rad * Math.cos(ang)},${C + rad * Math.sin(ang)}`;
    const d = it.count === total
      ? `M${C - R},${C} a${R},${R} 0 1,0 ${2 * R},0 a${R},${R} 0 1,0 ${-2 * R},0 M${C - r},${C} a${r},${r} 0 1,1 ${2 * r},0 a${r},${r} 0 1,1 ${-2 * r},0`
      : `M${p(R, a0)} A${R},${R} 0 ${large} 1 ${p(R, a1)} L${p(r, a1)} A${r},${r} 0 ${large} 0 ${p(r, a0)} Z`;
    a0 = a1;
    return s('path', { d, fill: it.color, 'fill-rule': 'evenodd', stroke: '#121c31', 'stroke-width': 2 }, s('title', {}, `${it.name}: ${it.count}`));
  });
  return s('svg', { viewBox: '0 0 190 190', role: 'img', 'aria-label': 'Оқиға түрлері' }, arcs,
    s('text', { x: C, y: C + 2, 'text-anchor': 'middle', fill: '#e8edf7', 'font-size': 26, 'font-weight': 700 }, total),
    s('text', { x: C, y: C + 22, 'text-anchor': 'middle', fill: '#8d9ab5', 'font-size': 11 }, 'барлығы'));
}

function kpi(iconName, color, value, label) {
  return h('div', { class: 'kpi' }, h('span', { class: 'k-icon', style: { background: color + '26', color } }, icon(iconName)),
    h('div', {}, h('div', { class: 'k-val' }, value), h('div', { class: 'k-lbl' }, label)));
}

// ---------------------------------------------------------------- жауап беру уақыты

const mins = (v) => (v == null ? '—' : `${v} мин`);

function responseSection(r) {
  const stages = r.stages;
  const maxAvg = Math.max(1, ...stages.map((st) => st.avg || 0));
  const arrive = stages.find((st) => st.key === 'arrive');
  const accept = stages.find((st) => st.key === 'accept');
  const maxHist = Math.max(1, ...r.histogram.map((b) => b.count));
  const table = (title, rows, label = (x) => x) => h('div', { class: 'card' }, h('h3', {}, title),
    rows.length ? h('table', { class: 'data compact' },
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Орташа'), h('th', {}, 'Медиана'), h('th', {}, 'Саны'))),
      h('tbody', {}, rows.map((x) => h('tr', {}, h('td', {}, label(x.name)),
        h('td', { class: x.avg <= r.target_minutes ? 'ok' : 'warn' }, mins(x.avg)), h('td', {}, mins(x.median)), h('td', {}, x.count)))))
      : empty('Дерек жоқ', 'clock'));
  return h('section', { class: 'stack', style: { marginTop: '1.25rem' } },
    h('div', { class: 'page-head', style: { marginBottom: 0 } }, h('h2', {}, icon('timer'), ' Жауап беру уақыты бойынша есеп'),
      h('span', { class: 'muted small' }, `Норматив: оқиға орнына ${r.target_minutes} минут ішінде жету`)),
    h('div', { class: 'kpis' },
      kpi('bell', '#2f6bff', mins(accept.avg), 'Орташа қабылдау уақыты'),
      kpi('car', '#f59e0b', mins(arrive.avg), 'Орташа келу уақыты'),
      kpi('clock', '#a78bfa', mins(arrive.median), 'Келу уақытының медианасы'),
      kpi('check', r.within_target_pct >= 80 ? '#22c55e' : '#e5484d', r.within_target_pct != null ? `${r.within_target_pct}%` : '—',
        `${r.target_minutes} минут ішінде жеткен`)),
    h('div', { class: 'grid-2' },
      h('div', { class: 'card' }, h('h3', {}, 'Кезеңдер (өтініш түскеннен бастап)'),
        stages.map((st) => h('div', { class: 'bar-row stage' }, h('span', {}, st.label),
          h('div', { class: 'bar' }, h('span', { style: { width: `${((st.avg || 0) / maxAvg) * 100}%`, background: '#f59e0b' } })),
          h('b', { title: st.p90 != null ? `90%: ${st.p90} мин` : '' }, mins(st.avg))))),
      h('div', { class: 'card' }, h('h3', {}, 'Келу уақытының таралуы'),
        h('div', { class: 'histo' }, r.histogram.map((b) => h('div', { class: 'histo-col' },
          h('b', {}, b.count),
          h('div', { class: 'histo-bar', style: { height: `${(b.count / maxHist) * 120}px` } }),
          h('span', {}, `${b.range} мин`))))),
      table('Басымдық бойынша', r.by_priority, (n) => PRIORITY[n] || n),
      table('Аудандар бойынша', r.by_district),
      table('Патрульдер бойынша', r.by_patrol)));
}

export async function statsView(root) {
  const [types, districts] = await Promise.all([getTypes(), getDistricts()]);
  const iconById = Object.fromEntries(types.map((t) => [t.id, t.icon]));
  const q = hashQuery();
  const today = new Date();
  const monthAgo = new Date(Date.now() - 29 * 86400000);
  const p = { date_from: q.get('date_from') || isoDay(monthAgo), date_to: q.get('date_to') || isoDay(today), district: q.get('district') || '' };
  const body = h('div');
  const exportLink = h('a', { class: 'btn ghost', download: '' }, icon('download'), 'Excel (CSV)');

  async function load() {
    setHashQuery(p);
    exportLink.href = '/api/stats/export.csv?' + new URLSearchParams(Object.entries(p).filter(([, v]) => v));
    const [d, rt] = await Promise.all([get('/stats/summary', p), get('/stats/response-times', p)]);
    const items = d.by_type.map((t) => ({ ...t, color: typeStyle(iconById[t.id])[1] }));
    const top = items.slice(0, 3);
    const maxDistrict = Math.max(1, ...d.by_district.map((x) => x.count));
    clear(body,
      h('div', { class: 'kpis' },
        kpi('activity', '#2f6bff', d.total, 'Жалпы оқиғалар'),
        ...top.map((t) => kpi(typeStyle(iconById[t.id])[0], t.color, t.count, t.name)),
        kpi('clock', '#22c55e', d.avg_response_minutes != null ? `${d.avg_response_minutes} мин` : '—', 'Орташа келу уақыты'),
        kpi('star', '#fbbf24', d.avg_rating != null ? d.avg_rating.toFixed(1) : '—', 'Азаматтардың орташа бағасы'),
        kpi('check', '#22c55e', d.by_status.resolved, STATUS.resolved),
        kpi('x', '#94a3b8', d.by_status.rejected + d.by_status.cancelled, 'Қабылданбаған / қайтарылған'),
      ),
      d.total === 0 ? h('div', { class: 'card' }, empty('Таңдалған кезеңде дерек жоқ', 'chart')) : h('div', { class: 'grid-2' },
        h('div', { class: 'card chart' }, h('h3', {}, 'Оқиғалардың динамикасы'), lineChart(d.by_day)),
        h('div', { class: 'card' }, h('h3', {}, 'Оқиға түрлері'),
          h('div', { class: 'donut-wrap' }, donut(items, d.total),
            h('div', { class: 'donut-legend' }, items.map((t) => h('div', {},
              h('span', { class: 'sw', style: { background: t.color } }), t.name,
              h('span', { class: 'v' }, `${Math.round((t.count / d.total) * 100)}%`)))))),
        h('div', { class: 'card' }, h('h3', {}, 'Аудандар бойынша'),
          d.by_district.map((x) => h('div', { class: 'bar-row' }, h('span', {}, x.district),
            h('div', { class: 'bar' }, h('span', { style: { width: `${(x.count / maxDistrict) * 100}%` } })), h('b', {}, x.count)))),
        h('div', { class: 'card' }, h('h3', {}, 'Мәртебелер бойынша'),
          Object.entries(d.by_status).filter(([, v]) => v).map(([k, v]) => h('div', { class: 'bar-row' }, h('span', {}, STATUS[k]),
            h('div', { class: 'bar' }, h('span', { style: { width: `${(v / d.total) * 100}%`, background: '#a78bfa' } })), h('b', {}, v))))),
      d.total === 0 ? null : responseSection(rt));
  }

  const date = (key, label) => h('input', { type: 'date', value: p[key], 'aria-label': label, onchange: (e) => { p[key] = e.target.value; load().catch(showErr); } });
  const showErr = (e) => clear(body, h('div', { class: 'form-error' }, e.message));
  clear(root,
    h('div', { class: 'page-head' }, h('h1', {}, 'Статистика және есептер'),
      h('div', { class: 'row' }, h('a', { class: 'btn ghost', href: '#/map?heat=1' }, icon('flame'), 'Жылу картасы'), exportLink, h('button', { class: 'btn ghost', onclick: () => window.print() }, icon('print'), 'PDF / Басып шығару'))),
    h('div', { class: 'toolbar' }, date('date_from', 'Басталуы'), h('span', { class: 'muted' }, '—'), date('date_to', 'Аяқталуы'),
      select([['', 'Алматы қ. (барлығы)'], ...districts.map((x) => [x, x])], p.district, (v) => { p.district = v; load().catch(showErr); }, 'Аудан')),
    body);
  await load();
}
