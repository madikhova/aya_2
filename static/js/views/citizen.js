import { get, post, upload } from '../api.js';
import { state, navigate, getTypes, getDistricts, hashQuery, setHashQuery, getConfig, telLink, waLink } from '../store.js';
import {
  h, clear, icon, badge, typeIcon, typeStyle, fmtDate, timeAgo, buildForm, empty, toast, pagination, select, fmtSize,
} from '../ui.js';
import { makeMap, pinIcon, ALMATY } from './map.js';

function incidentItem(inc) {
  return h('a', { class: 'list-item', href: `#/incidents/${inc.id}` },
    typeIcon(inc.type_icon),
    h('div', { class: 'li-body' },
      h('div', { class: 'li-title' }, `№${inc.number} · ${inc.type_name}`),
      h('div', { class: 'li-sub' }, `${inc.address} · ${timeAgo(inc.created_at)}`)),
    inc.last_message_role && inc.last_message_role !== 'citizen' ? h('span', { class: 'badge b-msg' }, icon('chat'), 'Жауап') : null,
    badge(inc.status));
}

// ---------------------------------------------------------------- басты бет

export async function citizenHome(root) {
  const [types, recent, cfg] = await Promise.all([getTypes(), get('/incidents', { per_page: 5 }), getConfig()]);
  const first = state.user.full_name.split(' ')[0];
  const feature = (ic, color, title, text) => h('div', { class: 'feature' },
    h('span', { class: 'fi', style: { background: color + '22', color } }, icon(ic)), h('div', {}, h('b', {}, title), h('span', {}, text)));
  clear(root,
    h('section', { class: 'hero-sos' },
      h('div', {},
        h('h1', {}, `Қайырлы күн, ${first}!`),
        h('p', { class: 'muted' }, 'Сіздің қауіпсіздігіңіз – біздің басты міндетіміз. Өмірге қауіп төнсе — бірден қоңырау шалыңыз.'),
        h('div', { class: 'actions' },
          h('a', { class: 'btn lg primary', href: '#/report' }, icon('alert'), 'Оқиға туралы хабарлау'),
          h('a', { class: 'btn lg wa-btn', href: waLink(cfg, 'Сәлеметсіз бе! Оқиға туралы хабарлағым келеді.'), target: '_blank', rel: 'noopener noreferrer' }, icon('chat'), 'WhatsApp арқылы жазу'))),
      h('a', { class: 'sos-btn', href: telLink(cfg), 'aria-label': '102 қоңырау шалу' },
        h('span', { class: 'sos-ring' }), h('span', { class: 'sos-ring r2' }),
        h('div', {}, icon('phone'), h('span', { class: 'num' }, '102'), h('span', { class: 'lbl' }, 'Қоңырау шалу')))),
    h('div', { class: 'info-strip' },
      feature('clock', '#3b82f6', 'Тәулік бойы', 'Өтініштер 24/7 қабылданады'),
      feature('car', '#f59e0b', 'Жақын патруль', 'Ең жақын экипаж жіберіледі'),
      feature('shield', '#22c55e', 'Құпиялылық', 'Деректеріңіз қорғалған')),
    h('h2', {}, 'Оқиға түрін таңдаңыз'),
    h('div', { class: 'tiles', style: { marginBottom: '1.2rem' } }, types.map((t) => {
      const [ic, color] = typeStyle(t.icon);
      return h('a', { class: 'tile', href: `#/report?type=${t.id}` },
        h('span', { class: 'ti', style: { background: color + '26', color } }, icon(ic)), t.name_kk);
    })),
    h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Соңғы өтініштерім'), h('a', { href: '#/requests' }, 'Барлығы →')),
      recent.items.length ? recent.items.map(incidentItem) : empty('Әзірге өтініш жоқ')));
}

// ---------------------------------------------------------------- өтініш беру

const ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'webm', 'mp3', 'm4a', 'ogg', 'wav', 'pdf'];
const MAX_MB = 10;

export async function reportView(root, _params, query) {
  const [types, districts, cfg] = await Promise.all([getTypes(), getDistricts(), getConfig()]);
  const coords = { lat: null, lng: null };
  const files = [];

  const form = buildForm([
    { name: 'type_id', label: 'Оқиға түрі', type: 'select', required: true,
      options: [['', '— таңдаңыз —'], ...types.map((t) => [String(t.id), t.name_kk])] },
    { name: 'district', label: 'Аудан', type: 'select', options: [['', '— белгісіз —'], ...districts.map((d) => [d, d])] },
    { name: 'address', label: 'Мекенжай', required: true, minLength: 3, maxLength: 255, full: true, placeholder: 'Алматы қ., Абылай хан даңғылы, 57' },
    { name: 'description', label: 'Сипаттама', type: 'textarea', required: true, minLength: 5, maxLength: 2000, full: true,
      placeholder: 'Не болды? Зардап шеккендер бар ма? Белгілері қандай?' },
  ], { type_id: query.get('type') || '' }, { cls: 'form-grid two' });

  const coordLabel = h('span', { class: 'muted small' }, 'Картадан нүктені басыңыз немесе геолокацияны қолданыңыз');
  const mapEl = h('div', { class: 'map' });
  const fileList = h('div', { class: 'stack small' });
  const fileInput = h('input', { type: 'file', multiple: true, accept: 'image/*,video/*,audio/*,.pdf', class: 'hidden' });

  function renderFiles() {
    clear(fileList, files.map((f, i) => h('div', { class: 'row between list-item' },
      h('span', {}, icon(f.type.startsWith('image') ? 'image' : 'file'), ' ', f.name, ' ', h('span', { class: 'muted' }, fmtSize(f.size))),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Өшіру', onclick: () => { files.splice(i, 1); renderFiles(); } }, icon('x')))));
  }
  fileInput.addEventListener('change', () => {
    for (const f of fileInput.files) {
      const ext = f.name.split('.').pop().toLowerCase();
      if (!ALLOWED_EXT.includes(ext)) { toast(`${f.name}: файл түріне рұқсат жоқ`, 'error'); continue; }
      if (f.size > MAX_MB * 1048576) { toast(`${f.name}: ${MAX_MB} МБ-тан үлкен`, 'error'); continue; }
      if (files.length >= 10) { toast('Ең көбі 10 файл', 'error'); break; }
      files.push(f);
    }
    fileInput.value = '';
    renderFiles();
  });

  const submit = h('button', { class: 'btn primary lg block', type: 'submit' }, icon('send'), 'Жіберу');
  const el = h('form', {
    novalidate: true, class: 'grid-2',
    onsubmit: async (e) => {
      e.preventDefault();
      const data = form.validate();
      if (!data) return;
      const body = { type_id: Number(data.type_id), address: data.address, description: data.description };
      if (data.district) body.district = data.district;
      if (coords.lat !== null) Object.assign(body, coords, { location_source: locSource });
      if (locSource === 'gps' && gpsAccuracy != null) body.gps_accuracy = Math.round(gpsAccuracy);
      try { body.client_tz = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { /* ескі браузер */ }
      submit.disabled = true;
      submit.lastChild.textContent = 'Жіберілуде...';
      try {
        const inc = await post('/incidents', body);
        for (const f of files) {
          try { await upload(`/incidents/${inc.id}/attachments`, f); } catch (err) { toast(`${f.name}: ${err.message}`, 'error'); }
        }
        toast(`№${inc.number} өтініш жіберілді`, 'success');
        navigate(`/incidents/${inc.id}`);
      } catch (err) {
        form.setServerError(err);
        submit.disabled = false;
        submit.lastChild.textContent = 'Жіберу';
      }
    },
  },
  h('div', { class: 'card stack' }, h('h2', {}, 'Оқиға туралы мәлімет'), form.el,
    h('div', { class: 'field' }, h('label', {}, 'Оқиға орнынан фото/видео/аудио'),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => fileInput.click() }, icon('clip'), 'Файл қосу'),
        h('span', { class: 'muted small' }, `JPG, PNG, MP4, MP3, PDF · ${MAX_MB} МБ дейін`)),
      fileInput, fileList)),
  h('div', { class: 'card stack' },
    h('div', { class: 'card-head' }, h('h2', {}, 'Орналасқан жері'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: locate }, icon('locate'), 'Менің орным')),
    mapEl, coordLabel, submit));

  clear(root, h('div', { class: 'page-head' }, h('h1', {}, 'Өтініш беру'),
    h('div', { class: 'row' },
      h('a', { class: 'btn call-btn', href: telLink(cfg) }, icon('phone'), 'Шұғыл жағдайда — 102'),
      h('a', { class: 'btn wa-btn', href: waLink(cfg, 'Сәлеметсіз бе! Оқиға туралы хабарлағым келеді.'), target: '_blank', rel: 'noopener noreferrer' }, icon('chat'), 'WhatsApp'))), el);

  const map = makeMap(mapEl, { center: ALMATY, zoom: 12 });
  let marker = null;
  let locSource = 'map';
  let gpsAccuracy = null;
  function setPoint(lat, lng) {
    coords.lat = Math.round(lat * 1e6) / 1e6;
    coords.lng = Math.round(lng * 1e6) / 1e6;
    coordLabel.textContent = `Координаттар: ${coords.lat}, ${coords.lng}`;
    if (!map) return;
    if (marker) marker.setLatLng([lat, lng]);
    else marker = L.marker([lat, lng], { icon: pinIcon('pin', '#e5484d') }).addTo(map);
    map.setView([lat, lng], Math.max(map.getZoom(), 15));
  }
  if (map) map.on('click', (e) => { locSource = 'map'; gpsAccuracy = null; setPoint(e.latlng.lat, e.latlng.lng); });
  function locate() {
    if (!navigator.geolocation) return toast('Геолокация қолжетімсіз', 'error');
    navigator.geolocation.getCurrentPosition((p) => { locSource = 'gps'; gpsAccuracy = p.coords.accuracy; setPoint(p.coords.latitude, p.coords.longitude); },
      () => toast('Орынды анықтау мүмкін болмады', 'error'), { enableHighAccuracy: true, timeout: 10000 });
  }
  return () => map && map.remove();
}

// ---------------------------------------------------------------- менің өтініштерім

export async function myRequestsView(root) {
  const q = hashQuery();
  const params = { status: q.get('status') || '', page: Number(q.get('page')) || 1, sort: q.get('sort') || 'created_at' };
  const list = h('div');
  const pager = h('div');

  async function load() {
    setHashQuery(params);
    const res = await get('/incidents', { ...params, per_page: 10 });
    clear(list, res.items.length ? res.items.map(incidentItem) : empty('Өтініш табылмады'));
    clear(pager, pagination(res.meta, (p) => { params.page = p; load(); }));
  }
  const filters = h('div', { class: 'toolbar' },
    select([['', 'Барлық мәртебе'], ['open', 'Белсенді'], ['resolved', 'Аяқталды'], ['rejected', 'Қабылданбады'], ['cancelled', 'Қайтарылды']],
      params.status, (v) => { params.status = v; params.page = 1; load(); }, 'Мәртебе'),
    select([['created_at', 'Алдымен жаңалары'], ['updated_at', 'Соңғы жаңартылған'], ['status', 'Мәртебе бойынша']],
      params.sort, (v) => { params.sort = v; load(); }, 'Сұрыптау'));
  clear(root, h('div', { class: 'page-head' }, h('h1', {}, 'Менің өтініштерім'),
    h('a', { class: 'btn primary', href: '#/report' }, icon('plus'), 'Жаңа өтініш')),
  h('div', { class: 'card' }, filters, list, pager));
  await load();
}
