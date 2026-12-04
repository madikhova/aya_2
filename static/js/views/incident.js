// Карточка обращения: единый экран для всех ролей, набор действий зависит от роли.
import { riskCard } from './security.js';
import { get, post, patch, upload } from '../api.js';
import { state, navigate, getConfig, telLink, waLink, waLinkTo, incidentShareText } from '../store.js';
import { openCamera } from './cctv.js';
import {
  h, clear, icon, badge, prioBadge, patrolBadge, typeIcon, fmtDate, fmtTime, fmtSize, toast, showError, modal,
  confirmDialog, STATUS, STATUS_ACTION, PRIORITY, ROLE, empty, spinner, typeStyle, beep,
} from '../ui.js';
import { makeMap, pinIcon, patrolMarker } from './map.js';

const FLOW = ['new', 'accepted', 'assigned', 'en_route', 'on_scene', 'resolved'];
const FLOW_LABEL = {
  new: 'Өтініш қабылданды', accepted: '102 операторы тексерді', assigned: 'Патруль тағайындалды',
  en_route: 'Патруль жолда', on_scene: 'Оқиға орнына келді', resolved: 'Аяқталды',
};

function timeline(inc) {
  const last = {};
  for (const e of inc.events) last[e.status] = e;
  if (['rejected', 'cancelled'].includes(inc.status)) {
    return h('ol', { class: 'timeline' }, inc.events.map((e, i) => h('li', { class: i === inc.events.length - 1 ? 'current' : 'done' },
      h('span', { class: 'dot' }, icon(i === inc.events.length - 1 ? 'x' : 'check')),
      h('div', {}, h('div', {}, STATUS[e.status]), e.note ? h('div', { class: 't-note' }, e.note) : null),
      h('span', { class: 't-time' }, fmtTime(e.created_at)))));
  }
  const idx = FLOW.indexOf(inc.status);
  return h('ol', { class: 'timeline' }, FLOW.map((s, i) => {
    const cls = i < idx || inc.status === 'resolved' ? 'done' : i === idx ? 'current' : 'pending';
    const ev = last[s];
    return h('li', { class: cls },
      h('span', { class: 'dot' }, cls === 'done' ? icon('check') : ''),
      h('div', {}, h('div', {}, FLOW_LABEL[s]), ev && ev.note && ev.note !== FLOW_LABEL[s] ? h('div', { class: 't-note' }, ev.note) : null),
      h('span', { class: 't-time' }, ev ? fmtTime(ev.created_at) : ''));
  }));
}

function infoCard(inc, role) {
  const staff = role !== 'citizen';
  const rows = [
    ['Оқиға түрі', inc.type_name],
    ['Күні', fmtDate(inc.created_at)],
    ['Мекенжай', inc.address],
    ['Аудан', inc.district || '—'],
    inc.lat != null ? ['Координаттар', `${inc.lat.toFixed(5)}, ${inc.lng.toFixed(5)}`] : null,
    ['Сипаттама', inc.description],
    staff ? ['Азамат', `${inc.citizen_name}${inc.citizen_phone ? ' · ' + inc.citizen_phone : ''}`] : null,
    ['Оператор', inc.operator_name || '—'],
    ['Патруль', inc.patrol_call_sign ? `${inc.patrol_call_sign} (${inc.patrol_district})` : '—'],
    ['Басымдық', prioBadge(inc.priority)],
    inc.rating ? ['Баға', `${'★'.repeat(inc.rating)}${'☆'.repeat(5 - inc.rating)}${inc.feedback ? ' — ' + inc.feedback : ''}`] : null,
  ].filter(Boolean);
  return h('div', { class: 'card' }, h('h3', {}, 'Негізгі ақпарат'),
    h('dl', { class: 'kv' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])));
}

function navLinks(inc) {
  if (inc.lat == null) return null;
  return h('div', { class: 'row' },
    h('a', { class: 'btn primary', target: '_blank', rel: 'noopener noreferrer',
      href: `https://www.google.com/maps/dir/?api=1&destination=${inc.lat},${inc.lng}&travelmode=driving` }, icon('nav'), 'Навигацияны бастау'),
    h('a', { class: 'btn ghost', target: '_blank', rel: 'noopener noreferrer',
      href: `https://2gis.kz/almaty/directions/points/%7C${inc.lng}%2C${inc.lat}` }, '2GIS'));
}

// ---------------------------------------------------------------- действия

function actionsCard(inc, reload) {
  const role = state.user.role;
  const card = h('div', { class: 'card stack' }, h('h3', {}, 'Әрекеттер'));

  async function transition(status) {
    let note = null;
    if (status === 'rejected' || (status === 'resolved' && role !== 'patrol')) {
      const ta = h('textarea', { maxlength: 500, placeholder: 'Түсініктеме (міндетті емес)' });
      const ok = await new Promise((res) => modal({
        title: STATUS_ACTION[status] || STATUS[status], body: ta, onClose: () => res(false),
        actions: [{ label: 'Бас тарту', class: 'ghost' }, { label: 'Растау', class: status === 'rejected' ? 'danger' : 'primary', onClick: () => res(true) }],
      }));
      if (!ok) return;
      note = ta.value.trim() || null;
    }
    try {
      await patch(`/incidents/${inc.id}/status`, { status, note });
      toast(`Мәртебе: ${STATUS[status]}`, 'success');
      reload();
    } catch (e) { showError(e); }
  }

  const transitions = inc.allowed_transitions.filter((s) => s !== 'assigned');
  if (role === 'operator' || role === 'admin') {
    const btns = transitions.map((s) => h('button', {
      class: `btn ${s === 'rejected' ? 'ghost' : s === 'accepted' && inc.status === 'assigned' ? 'ghost' : 'primary'}`,
      onclick: () => transition(s),
    }, s === 'accepted' && inc.status === 'assigned' ? 'Патрульді шақырудан алу' : (STATUS_ACTION[s] || STATUS[s])));
    if (['new', 'accepted', 'assigned'].includes(inc.status)) {
      btns.unshift(h('button', { class: 'btn primary', onclick: () => assignModal(inc, reload) }, icon('car'),
        inc.patrol_id ? 'Патрульді ауыстыру' : 'Патруль тағайындау'));
    }
    const prio = h('select', { 'aria-label': 'Басымдық', onchange: async () => {
      try { await patch(`/incidents/${inc.id}/priority`, { priority: prio.value }); toast('Басымдық өзгертілді', 'success'); reload(); } catch (e) { showError(e); }
    } }, Object.entries(PRIORITY).map(([v, l]) => h('option', { value: v }, l)));
    prio.value = inc.priority;
    if (inc.citizen_phone) {
      const hello = `Сәлеметсіз бе! 102 қызметі, өтініш №${inc.number} бойынша хабарласып тұрмыз.`;
      card.append(h('div', { class: 'row' },
        h('a', { class: 'btn ghost', href: `tel:${inc.citizen_phone}` }, icon('phone'), 'Азаматқа қоңырау'),
        h('a', { class: 'btn wa-btn', href: waLinkTo(inc.citizen_phone, hello), target: '_blank', rel: 'noopener noreferrer' }, icon('chat'), 'WhatsApp')));
    }
    card.append(btns.length ? h('div', { class: 'row' }, btns) : h('p', { class: 'muted' }, 'Өтініш жабылған.'),
      h('div', { class: 'field' }, h('label', {}, 'Басымдық'), prio));
  } else if (role === 'patrol') {
    card.append(navLinks(inc) || h('p', { class: 'muted' }, 'Координаттар көрсетілмеген'));
    if (transitions.length) {
      card.append(h('div', { class: 'row' }, transitions.map((s) => h('button', { class: 'btn primary lg', onclick: () => transition(s) },
        s === 'resolved' ? icon('check') : icon('nav'), STATUS_ACTION[s]))));
    }
  } else if (role === 'citizen') {
    if (['new', 'accepted'].includes(inc.status)) {
      card.append(h('button', { class: 'btn ghost', onclick: async () => {
        if (!(await confirmDialog('Өтінішті қайтарып алғыңыз келе ме?', { okLabel: 'Иә, қайтарып алу', danger: true }))) return;
        try { await post(`/incidents/${inc.id}/cancel`); toast('Өтініш қайтарылды', 'success'); reload(); } catch (e) { showError(e); }
      } }, icon('x'), 'Өтінішті қайтарып алу'));
    }
    if (inc.status === 'resolved' && !inc.rating) card.append(ratingForm(inc, reload));
    if (inc.status === 'resolved' && inc.rating) card.append(h('p', {}, 'Бағалағаныңыз үшін рахмет! ', '★'.repeat(inc.rating)));
    const cfg = state.config;
    card.append(h('div', { class: 'row' },
      h('a', { class: 'btn call-btn', href: telLink(cfg) }, icon('phone'), '102 қоңырау шалу'),
      h('a', { class: 'btn wa-btn', href: waLink(cfg, incidentShareText(inc)), target: '_blank', rel: 'noopener noreferrer' }, icon('chat'), 'WhatsApp арқылы жазу')),
    h('p', { class: 'muted small' }, 'WhatsApp-қа өтініш нөмірі, мекенжай және карта сілтемесі автоматты түрде жазылады.'));
  }
  return card;
}

function ratingForm(inc, reload) {
  let rating = 0;
  const stars = h('div', { class: 'stars', role: 'radiogroup', 'aria-label': 'Қызмет сапасы' });
  const paint = () => [...stars.children].forEach((b, i) => b.classList.toggle('on', i < rating));
  for (let i = 1; i <= 5; i++) {
    stars.append(h('button', { type: 'button', 'aria-label': `${i} жұлдыз`, onclick: () => { rating = i; paint(); } }, icon('star')));
  }
  const fb = h('textarea', { maxlength: 1000, placeholder: 'Пікіріңіз (міндетті емес)' });
  return h('div', { class: 'stack' }, h('b', {}, 'Қызмет сапасын бағалаңыз'), stars, fb,
    h('button', { class: 'btn primary', onclick: async () => {
      if (!rating) return toast('Жұлдыз санын таңдаңыз', 'error');
      try { await post(`/incidents/${inc.id}/rate`, { rating, feedback: fb.value.trim() || null }); toast('Рахмет!', 'success'); reload(); } catch (e) { showError(e); }
    } }, 'Жіберу'));
}

async function assignModal(inc, reload) {
  const body = h('div', {}, spinner());
  const m = modal({ title: 'Патруль тағайындау', body });
  try {
    const q = { per_page: 50 };
    if (inc.lat != null) Object.assign(q, { near_lat: inc.lat, near_lng: inc.lng });
    const res = await get('/patrols', q);
    clear(body, res.items.length ? res.items.map((p) => h('div', { class: 'list-item' },
      h('span', { class: 'li-icon', style: { background: '#1e3a8a55', color: '#93c5fd' } }, icon('car')),
      h('div', { class: 'li-body' },
        h('div', { class: 'li-title' }, `${p.call_sign} (${p.district})`),
        h('div', { class: 'li-sub' }, [p.distance_km != null ? `${p.eta_min} мин · ${p.distance_km} км` : null,
          p.officer_name ? `${p.officer_name} (${p.officer_email})` : 'қызметкер бекітілмеген'].filter(Boolean).join(' · '))),
      p.id === inc.patrol_id ? h('span', { class: 'badge b-assigned' }, 'Тағайындалған')
        : p.status === 'free'
          ? h('button', { class: 'btn sm primary', onclick: async () => {
            try { await post(`/incidents/${inc.id}/assign`, { patrol_id: p.id }); toast(`${p.call_sign} тағайындалды`, 'success'); m.close(); reload(); } catch (e) { showError(e); }
          } }, 'Тағайындау')
          : patrolBadge(p.status))) : empty('Патрульдер жоқ'));
  } catch (e) { clear(body, h('p', { class: 'form-error' }, e.message)); }
}

// ---------------------------------------------------------------- чат

function chatCard(inc) {
  const log = h('div', { class: 'chat-log', 'aria-live': 'polite' });
  const input = h('input', { placeholder: 'Хабарлама жазу...', maxlength: 2000, 'aria-label': 'Хабарлама' });
  let lastId = 0;
  let loaded = false;
  const closedForMe = state.user.role === 'citizen' && ['resolved', 'rejected', 'cancelled'].includes(inc.status);

  function add(m) {
    lastId = Math.max(lastId, m.id);
    const mine = m.sender_id === state.user.id;
    log.append(h('div', { class: `msg ${mine ? 'mine' : 'theirs'}` },
      h('div', { class: 'meta' }, mine ? fmtTime(m.created_at) : `${ROLE[m.sender_role] || ''} ${m.sender_name} · ${fmtTime(m.created_at)}`),
      m.body));
    log.scrollTop = log.scrollHeight;
  }
  async function poll() {
    const res = await get(`/incidents/${inc.id}/messages`, { since_id: lastId });
    if (!lastId && !res.items.length) clear(log, h('div', { class: 'empty small' }, 'Хабарлама жоқ. Сұрағыңызды жазыңыз.'));
    else if (res.items.length && !lastId) clear(log);
    const initial = !loaded;
    loaded = true;
    res.items.forEach(add);
    if (!initial && res.items.some((m) => m.sender_id !== state.user.id)) beep();
  }
  const form = h('form', { class: 'chat-form', onsubmit: async (e) => {
    e.preventDefault();
    const body = input.value.trim();
    if (!body) return;
    input.disabled = true;
    try {
      const m = await post(`/incidents/${inc.id}/messages`, { body });
      if (!lastId) clear(log);
      add(m);
      input.value = '';
    } catch (err) { showError(err); } finally { input.disabled = false; input.focus(); }
  } }, input, h('button', { class: 'btn primary', 'aria-label': 'Жіберу' }, icon('send')));
  const closedNote = h('div', { class: 'chat-closed' }, icon('lock'),
    h('span', {}, 'Өтініш жабылған, чат тек оқу режимінде. Қосымша сұрақ болса — жаңа өтініш беріңіз немесе WhatsApp арқылы жазыңыз.'),
    h('a', { class: 'btn sm wa-btn', href: waLink(state.config, `Өтініш №${inc.number} бойынша сұрақ`), target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'));
  if (closedForMe) form.replaceWith(closedNote);

  const card = h('div', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', {}, 'Өтініш чаты'),
    h('span', { class: 'muted small' }, state.user.role === 'citizen' ? 'Оператормен байланыс' : 'Азаматпен байланыс')),
  h('div', { class: 'chat' }, log, form));
  poll().catch(() => {});
  const timer = setInterval(() => poll().catch(() => {}), 4000);
  return { card, stop: () => clearInterval(timer) };
}

// ---------------------------------------------------------------- вложения

function attachmentsCard(inc, reload) {
  const role = state.user.role;
  const items = inc.attachments.map((a) => {
    const src = `/api/attachments/${a.id}`;
    const title = `${a.original_name} · ${ROLE[a.uploader_role]} · ${fmtDate(a.created_at)}${a.note ? ' · ' + a.note : ''}`;
    if (a.kind === 'photo') return h('a', { href: src, target: '_blank', title }, h('img', { src, alt: a.original_name, loading: 'lazy' }));
    if (a.kind === 'video') return h('div', { class: 'file', title }, h('video', { src, controls: true, preload: 'metadata' }));
    if (a.kind === 'audio') return h('div', { class: 'file', title }, icon('mic'), h('audio', { src, controls: true, style: { width: '100%' } }));
    return h('a', { class: 'file', href: src, title }, icon('file'), h('div', {}, a.original_name), h('div', {}, fmtSize(a.size)));
  });
  const canUpload = role !== 'citizen' || !['resolved', 'rejected', 'cancelled'].includes(inc.status);
  const fileInput = h('input', { type: 'file', class: 'hidden', accept: 'image/*,video/*,audio/*,.pdf' });
  const note = h('input', { placeholder: 'Қосымша ақпарат (міндетті емес)', maxlength: 500 });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    if (!f) return;
    if (f.size > 10 * 1048576) return toast('Файл 10 МБ-тан үлкен', 'error');
    try { await upload(`/incidents/${inc.id}/attachments`, f, note.value.trim()); toast('Файл жүктелді', 'success'); reload(); } catch (e) { showError(e); }
    fileInput.value = '';
  });
  return h('div', { class: 'card stack' },
    h('div', { class: 'card-head' }, h('h3', {}, role === 'patrol' ? 'Оқиға орнынан материалдар' : 'Фото / видео / құжаттар'),
      h('span', { class: 'muted small' }, `${inc.attachments.length} файл`)),
    items.length ? h('div', { class: 'gallery' }, items) : h('p', { class: 'muted' }, 'Материал жоқ'),
    canUpload ? h('div', { class: 'row' }, note, h('button', { class: 'btn ghost', onclick: () => fileInput.click() }, icon('plus'), 'Қосу'), fileInput) : null);
}

async function camerasCard(inc) {
  if (state.user.role === 'citizen' || inc.lat == null) return null;
  const res = await get(`/incidents/${inc.id}/cameras`).catch(() => ({ items: [] }));
  if (!res.items.length) return null;
  return h('div', { class: 'card' }, h('h3', {}, 'Жақын бейнебақылау камералары'),
    res.items.map((c) => h('div', { class: 'list-item' },
      h('span', { class: 'li-icon', style: { background: '#0f766e33', color: '#5eead4' } }, icon('video')),
      h('div', { class: 'li-body' }, h('div', { class: 'li-title' }, `Камера ${c.code}`), h('div', { class: 'li-sub' }, `${c.address} · ${c.distance_km} км`)),
      h('button', { class: 'btn sm primary', onclick: () => openCamera(c) }, icon('video'), 'Көру'))));
}

// ---------------------------------------------------------------- страница

export async function incidentView(root, { id }) {
  if (!/^\d+$/.test(id)) throw Object.assign(new Error('Өтініш табылмады'), { status: 404 });
  let inc = await get(`/incidents/${id}`);
  state.config = await getConfig();
  const left = h('div', { class: 'stack' });
  const right = h('div', { class: 'stack' });
  const head = h('div', { class: 'page-head' });
  const mapEl = h('div', { class: 'map' });
  const etaBox = h('div', { class: 'eta-box hidden', role: 'status' });
  const chat = chatCard(inc);
  let map = null;
  let markers = [];

  function back() { history.length > 1 ? history.back() : navigate('/'); }

  function draw() {
    clear(head,
      h('div', {},
        h('button', { class: 'btn sm ghost', onclick: back, style: { marginBottom: '.5rem' } }, '← Артқа'),
        h('div', { class: 'row' }, typeIcon(inc.type_icon, 44),
          h('div', {}, h('h1', {}, `Өтініш №${inc.number}`), h('div', { class: 'muted small' }, `${inc.type_name} · ${fmtDate(inc.created_at)}`)))),
      h('div', { class: 'row' }, badge(inc.status), prioBadge(inc.priority)));
    clear(left,
      riskCard(inc, reload),
      h('div', { class: 'card' }, h('h3', {}, 'Өтініш мәртебесі'), timeline(inc)),
      actionsCard(inc, reload),
      infoCard(inc, state.user.role),
      attachmentsCard(inc, reload));
    drawMap();
  }

  let patrolM = null;
  let routeLine = null;
  function drawMap() {
    if (!map) return;
    markers.forEach((m) => m.remove());
    markers = [];
    patrolM = null;
    if (routeLine) { routeLine.remove(); routeLine = null; }
    const pts = [];
    if (inc.lat != null) {
      const [ic, color] = typeStyle(inc.type_icon);
      markers.push(L.marker([inc.lat, inc.lng], { icon: pinIcon(ic, color) }).addTo(map));
      pts.push([inc.lat, inc.lng]);
    }
    if (inc.patrol_lat != null && !['resolved', 'rejected', 'cancelled'].includes(inc.status)) {
      patrolM = patrolMarker({ lat: inc.patrol_lat, lng: inc.patrol_lng, call_sign: inc.patrol_call_sign, district: inc.patrol_district, status: 'busy' }).addTo(map);
      markers.push(patrolM);
      pts.push([inc.patrol_lat, inc.patrol_lng]);
    }
    updatePatrol(inc);
    if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40] });
    else if (pts.length) map.setView(pts[0], 15);
  }

  // Патруль жолда: орны мен келу уақыты әр 3 секунд сайын жаңарады
  function updatePatrol(fresh) {
    const moving = fresh.status === 'en_route' && fresh.patrol_lat != null;
    etaBox.classList.toggle('hidden', !moving);
    if (!moving || !map) { if (routeLine) { routeLine.remove(); routeLine = null; } return; }
    const sec = fresh.patrol_eta_seconds || 0;
    clear(etaBox, icon('car'), h('b', {}, fresh.patrol_call_sign || 'Патруль'),
      h('span', {}, fresh.patrol_moving ? `Келуіне ~${sec >= 60 ? Math.ceil(sec / 60) + ' мин' : sec + ' с'}` : 'Оқиға орнына жақын'));
    if (patrolM) {
      patrolM.setLatLng([fresh.patrol_lat, fresh.patrol_lng]);
      const el = patrolM.getElement();
      if (el) el.classList.add('moving');
    }
    if (inc.lat != null) {
      const line = [[fresh.patrol_lat, fresh.patrol_lng], [inc.lat, inc.lng]];
      if (routeLine) routeLine.setLatLngs(line);
      else routeLine = L.polyline(line, { color: '#f59e0b', weight: 4, dashArray: '8 8' }).addTo(map);
    }
  }

  async function reload() {
    inc = await get(`/incidents/${id}`);
    draw();
  }

  clear(root, head, h('div', { class: 'grid-2' }, left, right));
  right.append(h('div', { class: 'card' }, h('h3', {}, 'Оқиға орны'), etaBox, inc.lat != null ? mapEl : h('p', { class: 'muted' }, 'Координаттар көрсетілмеген')), chat.card);
  if (inc.lat != null) map = makeMap(mapEl);
  draw();
  camerasCard(inc).then((c) => c && right.append(c));

  // фоновая проверка изменений статуса (не перерисовываем, если пользователь что-то вводит);
  // пока патруль в пути — каждые 3 с, иначе — каждые ~9 с
  let tick = 0;
  const timer = setInterval(async () => {
    tick += 1;
    if (inc.status !== 'en_route' && tick % 3) return;
    try {
      const fresh = await get(`/incidents/${id}`);
      if (fresh.status === inc.status) updatePatrol(fresh);
      const typing = document.activeElement && left.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if (fresh.status !== inc.status) {
        toast(`Өтініш №${fresh.number}: ${STATUS[fresh.status]}`, 'success');
        beep();
      }
      if ((fresh.updated_at !== inc.updated_at || fresh.status !== inc.status || fresh.attachments.length !== inc.attachments.length) && !typing) {
        inc = fresh;
        draw();
      }
    } catch { /* сеть недоступна — попробуем позже */ }
  }, 3000);

  return () => { clearInterval(timer); chat.stop(); map && map.remove(); };
}
