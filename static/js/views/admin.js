// Админ-панель: универсальная CRUD-страница + пользователи, патрули, типы, камеры, аудит, мониторинг.
import { get, post, patch, del } from '../api.js';
import { state, getDistricts, resetTypes, hashQuery, setHashQuery } from '../store.js';
import {
  h, clear, icon, dataTable, pagination, searchBox, select, modal, buildForm, confirmDialog, toast, showError,
  fmtDate, timeAgo, ROLE, PRIORITY, PATROL_STATUS, patrolBadge, prioBadge, typeStyle, spinner,
} from '../ui.js';
import { integrityCard } from './security.js';

const yesNo = (v) => h('span', { class: `badge ${v ? 's-free' : 's-offline'}` }, v ? 'Белсенді' : 'Өшірулі');

/**
 * cfg: {title, list, query(defaults), filters:[[key,label,options]], search, columns, sortDefault,
 *       create:{label, path, fields(), payload(d)}, edit:{path(r), fields(r), payload(d)}, remove:{path(r)}, paged}
 */
async function crudPage(root, cfg) {
  const hq = hashQuery();
  const p = { q: hq.get('q') || '', page: Number(hq.get('page')) || 1, sort: hq.get('sort') || cfg.sortDefault?.[0] || '',
    order: hq.get('order') || cfg.sortDefault?.[1] || 'desc' };
  for (const [k] of cfg.filters || []) p[k] = hq.get(k) || '';
  const table = h('div');
  const pager = h('div');

  async function load() {
    if (cfg.paged !== false) setHashQuery(p);
    const res = await get(cfg.list, cfg.paged === false ? cfg.query : { ...p, per_page: 15, ...(typeof cfg.query === 'function' ? cfg.query(p) : cfg.query || {}) });
    if (cfg.onLoad) cfg.onLoad(res);
    const cols = [...cfg.columns];
    if (cfg.edit || cfg.remove) {
      cols.push({ key: '_a', label: 'Әрекет', class: 'actions', render: (r) => h('div', { class: 'row', style: { flexWrap: 'nowrap' } },
        cfg.edit ? h('button', { class: 'icon-btn', title: 'Өңдеу', 'aria-label': 'Өңдеу', onclick: () => openForm(r) }, icon('edit')) : null,
        cfg.remove ? h('button', { class: 'icon-btn', title: 'Өшіру', 'aria-label': 'Өшіру', onclick: () => remove(r) }, icon('trash')) : null) });
    }
    clear(table, dataTable({ columns: cols, rows: res.items, sort: p.sort, order: p.order,
      onSort: (s, o) => { p.sort = s; p.order = o; load(); } }));
    clear(pager, res.meta ? pagination(res.meta, (n) => { p.page = n; load(); }) : h('div'));
  }

  function openForm(row) {
    const spec = row ? cfg.edit : cfg.create;
    const form = buildForm(spec.fields(row), row || {}, { cls: 'form-grid two' });
    modal({
      title: row ? `${cfg.title}: өңдеу` : spec.label, body: form.el,
      actions: [{ label: 'Бас тарту', class: 'ghost' }, { label: 'Сақтау', class: 'primary', onClick: async () => {
        const d = form.validate();
        if (!d) return false;
        try {
          if (row) await patch(spec.path(row), spec.payload(d, row));
          else await post(spec.path, spec.payload(d));
          toast('Сақталды', 'success');
          cfg.onChange && cfg.onChange();
          load();
        } catch (e) { form.setServerError(e); return false; }
      } }],
    });
  }

  async function remove(row) {
    if (!(await confirmDialog('Жазбаны өшіруді растайсыз ба?', { okLabel: 'Өшіру', danger: true }))) return;
    try { await del(cfg.remove.path(row)); toast('Өшірілді', 'success'); cfg.onChange && cfg.onChange(); load(); } catch (e) { showError(e); }
  }

  const toolbar = h('div', { class: 'toolbar' },
    cfg.search ? searchBox(p.q, (v) => { p.q = v; p.page = 1; load(); }, cfg.search) : null,
    (cfg.filters || []).map(([k, label, opts]) => select([['', label], ...opts], p[k], (v) => { p[k] = v; p.page = 1; load(); }, label)));
  clear(root, h('div', { class: 'page-head' }, h('h1', {}, cfg.title),
    cfg.create ? h('button', { class: 'btn primary', onclick: () => openForm(null) }, icon('plus'), cfg.create.label) : null),
  h('div', { class: 'card' }, toolbar.children.length ? toolbar : null, table, pager));
  await load();
}

const strongPassword = { name: 'password', label: 'Құпиясөз', type: 'password', required: true, minLength: 8, maxLength: 128,
  autocomplete: 'new-password', validate: (v) => /\d/.test(v) && /\p{L}/u.test(v) ? null : 'Әріп пен сан болуы керек' };
const phoneField = { name: 'phone', label: 'Телефон', type: 'tel', emptyNull: true, placeholder: '+77XXXXXXXXX',
  validate: (v) => !v || /^(\+7|8|7)\d{10}$/.test(v.replace(/[\s()-]/g, '')) ? null : 'Формат: +7XXXXXXXXXX' };

// ---------------------------------------------------------------- пользователи

export function usersView(root) {
  const roles = Object.entries(ROLE);
  return crudPage(root, {
    title: 'Пайдаланушылар', list: '/admin/users', search: 'Аты, email, телефон...', sortDefault: ['created_at', 'desc'],
    filters: [['role', 'Барлық рөл', roles], ['is_active', 'Кез келген күй', [['1', 'Белсенді'], ['0', 'Бұғатталған']]]],
    columns: [
      { key: 'full_name', label: 'Аты-жөні', sortable: true },
      { key: 'email', label: 'Email', sortable: true },
      { key: 'phone', label: 'Телефон', render: (r) => r.phone || '—' },
      { key: 'role', label: 'Рөл', sortable: true, render: (r) => ROLE[r.role] },
      { key: 'is_active', label: 'Күйі', render: (r) => r.is_active ? yesNo(true) : h('span', { class: 'badge b-new' }, 'Бұғатталған') },
      { key: 'created_at', label: 'Тіркелген', sortable: true, render: (r) => fmtDate(r.created_at, false) },
      { key: 'last_login_at', label: 'Соңғы кіру', sortable: true, render: (r) => r.last_login_at ? timeAgo(r.last_login_at) : '—' },
    ],
    create: { label: 'Пайдаланушы қосу', path: '/admin/users',
      fields: () => [
        { name: 'full_name', label: 'Аты-жөні', required: true, minLength: 3, maxLength: 120 },
        { name: 'email', label: 'Email', type: 'email', required: true },
        phoneField, { name: 'role', label: 'Рөл', type: 'select', options: roles }, { ...strongPassword, full: true }],
      payload: (d) => d },
    edit: { path: (r) => `/admin/users/${r.id}`,
      fields: (r) => [
        { name: 'full_name', label: 'Аты-жөні', required: true, minLength: 3, maxLength: 120 },
        phoneField,
        { name: 'role', label: 'Рөл', type: 'select', options: roles },
        { name: 'is_active', label: 'Белсенді (кіруге рұқсат)', type: 'checkbox' }].map((f) => (r.id === state.user.id && ['role', 'is_active'].includes(f.name) ? { ...f, hint: 'Өз аккаунтыңыз — өзгертуге болмайды' } : f)),
      payload: (d) => ({ ...d, is_active: !!d.is_active }) },
  });
}

// ---------------------------------------------------------------- патрули

export async function patrolsAdminView(root) {
  const districts = await getDistricts();
  const officers = (await get('/admin/users', { role: 'patrol', per_page: 100, sort: 'full_name', order: 'asc' })).items;
  const officerOpts = [['', '— бекітілмеген —'], ...officers.map((u) => [String(u.id), `${u.full_name} (${u.email})`])];
  const fields = (withCoords = true) => [
    { name: 'call_sign', label: 'Шақыру белгісі', required: true, minLength: 2, maxLength: 40, placeholder: 'Патруль №15' },
    { name: 'district', label: 'Аудан', type: 'select', options: districts.map((d) => [d, d]) },
    { name: 'user_id', label: 'Қызметкер', type: 'select', options: officerOpts },
    { name: 'status', label: 'Мәртебе', type: 'select', options: Object.entries(PATROL_STATUS) },
    ...(withCoords ? [{ name: 'lat', label: 'Ендік (lat)', type: 'number', step: 'any', min: -90, max: 90 },
      { name: 'lng', label: 'Бойлық (lng)', type: 'number', step: 'any', min: -180, max: 180 }] : []),
  ];
  const payload = (d) => ({ ...d, user_id: d.user_id ? Number(d.user_id) : null });
  return crudPage(root, {
    title: 'Патрульдер', list: '/patrols', search: 'Шақыру белгісі', sortDefault: ['call_sign', 'asc'],
    filters: [['status', 'Кез келген мәртебе', Object.entries(PATROL_STATUS)], ['district', 'Барлық аудан', districts.map((d) => [d, d])]],
    columns: [
      { key: 'call_sign', label: 'Шақыру белгісі', sortable: true, render: (r) => h('b', {}, r.call_sign) },
      { key: 'district', label: 'Аудан', sortable: true },
      { key: 'officer_name', label: 'Қызметкер', render: (r) => r.officer_name || '—' },
      { key: 'status', label: 'Мәртебе', sortable: true, render: (r) => patrolBadge(r.status) },
      { key: 'active_calls', label: 'Белсенді шақыру' },
      { key: 'updated_at', label: 'Жаңартылды', sortable: true, render: (r) => timeAgo(r.updated_at) },
    ],
    create: { label: 'Патруль қосу', path: '/patrols', fields: () => fields(), payload },
    edit: { path: (r) => `/patrols/${r.id}`, fields: () => fields(), payload },
    remove: { path: (r) => `/patrols/${r.id}` },
  });
}

// ---------------------------------------------------------------- типы происшествий

export function typesView(root) {
  const icons = [['car', 'Көлік'], ['theft', 'Ұрлық'], ['home', 'Үй'], ['shield', 'Қалқан'], ['cyber', 'Кибер'], ['person', 'Адам'], ['alert', 'Ескерту']];
  const common = [
    { name: 'name_kk', label: 'Атауы (қаз.)', required: true, minLength: 2, maxLength: 80 },
    { name: 'name_ru', label: 'Атауы (орыс.)', required: true, minLength: 2, maxLength: 80 },
    { name: 'icon', label: 'Белгіше', type: 'select', options: icons },
    { name: 'default_priority', label: 'Әдепкі басымдық', type: 'select', options: Object.entries(PRIORITY), default: 'medium' },
    { name: 'is_active', label: 'Азаматтарға көрінеді', type: 'checkbox', default: true },
  ];
  return crudPage(root, {
    title: 'Оқиға түрлері (контент)', list: '/incident-types', query: { all: '1' }, paged: false, onChange: resetTypes,
    columns: [
      { key: 'icon', label: '', render: (r) => { const [ic, c] = typeStyle(r.icon); return h('span', { class: 'li-icon', style: { background: c + '26', color: c, width: '32px', height: '32px' } }, icon(ic)); } },
      { key: 'code', label: 'Код' }, { key: 'name_kk', label: 'Қазақша' }, { key: 'name_ru', label: 'Орысша' },
      { key: 'default_priority', label: 'Басымдық', render: (r) => prioBadge(r.default_priority) },
      { key: 'is_active', label: 'Күйі', render: (r) => yesNo(r.is_active) },
    ],
    create: { label: 'Түр қосу', path: '/admin/incident-types',
      fields: () => [{ name: 'code', label: 'Код (латын, a-z_)', required: true, minLength: 2, maxLength: 40, pattern: '^[a-z0-9_]+$', patternMsg: 'Тек a-z, 0-9 және _' }, ...common],
      payload: (d) => d },
    edit: { path: (r) => `/admin/incident-types/${r.id}`, fields: () => common, payload: (d) => d },
    remove: { path: (r) => `/admin/incident-types/${r.id}` },
  });
}

// ---------------------------------------------------------------- камеры

export function camerasAdminView(root) {
  const common = [
    { name: 'address', label: 'Мекенжай', required: true, minLength: 3, maxLength: 255, full: true },
    { name: 'lat', label: 'Ендік (lat)', type: 'number', step: 'any', required: true, min: -90, max: 90 },
    { name: 'lng', label: 'Бойлық (lng)', type: 'number', step: 'any', required: true, min: -180, max: 180 },
    { name: 'stream_url', label: 'Ағын URL (http/https/rtsp)', emptyNull: true, full: true, pattern: '^(https?|rtsp)://\\S+$', patternMsg: 'http://, https:// немесе rtsp:// сілтемесі' },
    { name: 'is_active', label: 'Белсенді', type: 'checkbox', default: true },
  ];
  return crudPage(root, {
    title: 'Бейнебақылау камералары', list: '/cameras', search: 'Код немесе мекенжай', sortDefault: ['code', 'asc'],
    columns: [
      { key: 'code', label: 'Код', sortable: true, render: (r) => h('b', {}, r.code) },
      { key: 'address', label: 'Мекенжай', sortable: true },
      { key: 'coords', label: 'Координаттар', render: (r) => `${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}` },
      { key: 'stream_url', label: 'Ағын', render: (r) => r.stream_url ? 'бар' : '—' },
      { key: 'is_active', label: 'Күйі', render: (r) => yesNo(r.is_active) },
    ],
    create: { label: 'Камера қосу', path: '/admin/cameras',
      fields: () => [{ name: 'code', label: 'Код', required: true, minLength: 2, maxLength: 40, placeholder: 'A-61' }, ...common], payload: (d) => d },
    edit: { path: (r) => `/admin/cameras/${r.id}`, fields: () => common, payload: (d) => d },
    remove: { path: (r) => `/admin/cameras/${r.id}` },
  });
}

// ---------------------------------------------------------------- аудит

const ACTIONS = [
  ['login_success', 'Сәтті кіру'], ['login_failed', 'Сәтсіз кіру'], ['logout', 'Шығу'], ['user_registered', 'Тіркелу'],
  ['incident_created', 'Өтініш құрылды'], ['incident_status', 'Мәртебе өзгерді'], ['incident_priority', 'Басымдық өзгерді'],
  ['incident_rated', 'Бағаланды'], ['attachment_uploaded', 'Файл жүктелді'], ['user_created', 'Пайдаланушы құрылды'],
  ['user_updated', 'Пайдаланушы өзгерді'], ['patrol_created', 'Патруль құрылды'], ['patrol_updated', 'Патруль өзгерді'],
  ['patrol_status', 'Патруль мәртебесі'], ['report_exported', 'Есеп экспорты'],
  ['mfa_enabled', '2FA қосылды'], ['mfa_disabled', '2FA өшірілді'], ['login_mfa_required', '2FA коды сұралды'],
  ['login_mfa_failed', '2FA коды қате'], ['password_reset_requested', 'Құпиясөзді қалпына келтіру сұралды'],
  ['password_reset', 'Құпиясөз қалпына келтірілді'], ['camera_viewed', 'Камера қаралды'],
  ['telegram_linked', 'Telegram қосылды'], ['telegram_unlinked', 'Telegram өшірілді'],
  ['account_locked', 'Аккаунт бұғатталды'], ['login_new_device', 'Жаңа құрылғыдан кіру'], ['session_revoked', 'Сессия жабылды'],
  ['incident_flagged', 'Күдікті өтініш'], ['incident_verdict', 'Тексеру шешімі'], ['tamper_demo', 'Бұрмалау демосы'],
];
const ACTION_LABEL = Object.fromEntries(ACTIONS);

export async function auditView(root) {
  await crudPage(root, {
    title: 'Аудит журналы', list: '/admin/audit-logs', search: 'Email немесе мәлімет', sortDefault: ['created_at', 'desc'],
    filters: [['action', 'Барлық әрекет', ACTIONS]],
    columns: [
      { key: 'created_at', label: 'Уақыты', sortable: true, render: (r) => fmtDate(r.created_at) },
      { key: 'user_name', label: 'Пайдаланушы', render: (r) => r.user_email || '—' },
      { key: 'action', label: 'Әрекет', sortable: true, render: (r) => h('span', { class: `badge ${['login_failed', 'account_locked', 'login_new_device'].includes(r.action) ? 'b-new' : 'b-accepted'}` }, ACTION_LABEL[r.action] || r.action) },
      { key: 'entity', label: 'Нысан', render: (r) => r.entity ? (r.entity_id != null ? `${r.entity} #${r.entity_id}` : r.entity) : '—' },
      { key: 'details', label: 'Мәлімет', render: (r) => r.details || '—' },
      { key: 'ip', label: 'IP' },
    ],
  });
  root.querySelector('.page-head')?.after(h('div', { style: { marginBottom: '1rem' } }, integrityCard()));
}

// ---------------------------------------------------------------- хаттар журналы (email outbox)

const MAIL_KINDS = [['incident_status', 'Өтініш мәртебесі'], ['password_reset', 'Құпиясөзді қалпына келтіру'], ['security_alert', 'Қауіпсіздік ескертуі']];
const MAIL_STATUS = { logged: ['Журналда', 'b-accepted'], queued: ['Кезекте', 'b-assigned'], sent: ['Жіберілді', 's-free'], failed: ['Қате', 'b-new'] };

export async function emailsView(root) {
  let smtpInfo = h('div');
  await crudPage(root, {
    title: 'Хаттар журналы', list: '/admin/emails', search: 'Email немесе тақырып', sortDefault: ['created_at', 'desc'],
    filters: [['kind', 'Барлық түр', MAIL_KINDS], ['view', 'Біріктіріп көрсету', [['all', 'Әр хат бөлек']]]],
    query: (p) => ({ group: p.view === 'all' ? '' : '1' }),
    onLoad: (res) => {
      const next = h('div', { class: `notice ${res.smtp_configured ? 'success' : ''}` }, icon('mail'), ' ',
        res.smtp_configured ? 'SMTP бапталған: хаттар нақты email-ге жіберіледі.'
          : 'SMTP бапталмаған: хаттар тек осы журналға жазылады. Нақты жіберу үшін Render-де SMTP_HOST, SMTP_USER, SMTP_PASSWORD айнымалыларын қосыңыз.');
      smtpInfo.replaceWith(next);
      smtpInfo = next;
    },
    columns: [
      { key: 'created_at', label: 'Уақыты', sortable: true, render: (r) => r.count > 1
        ? h('div', {}, fmtDate(r.created_at), h('div', { class: 'small muted' }, `${fmtDate(r.first_at)} бастап`))
        : fmtDate(r.created_at) },
      { key: 'to_email', label: 'Кімге' },
      { key: 'subject', label: 'Тақырып', render: (r) => r.letters
        ? h('details', {}, h('summary', {}, r.subject, ' ', r.count > 1 ? h('span', { class: 'chip mail-count' }, `${r.count} хат`) : null),
          h('div', { class: 'mail-letters' }, r.letters.map((l) => h('div', { class: 'mail-letter' },
            h('div', { class: 'small muted' }, fmtDate(l.created_at), ' · ', (MAIL_STATUS[l.status] || [l.status])[0]),
            h('pre', { class: 'mail-body', 'data-no-i18n': '' }, l.body)))))
        : h('details', {}, h('summary', {}, r.subject), h('pre', { class: 'mail-body', 'data-no-i18n': '' }, r.body)) },
      { key: 'status', label: 'Күйі', render: (r) => {
        const [label, cls] = MAIL_STATUS[r.status] || [r.status, ''];
        return h('span', { class: `badge ${cls}`, title: r.error || '' }, label);
      } },
    ],
  });
  root.querySelector('.page-head')?.after(smtpInfo);
}

// ---------------------------------------------------------------- мониторинг

export async function systemView(root) {
  const body = h('div');
  async function load() {
    const [sys, health] = await Promise.all([get('/admin/system'), get('/health')]);
    const m = sys.metrics;
    const tile = (label, value, ok = true) => h('div', { class: 'kpi' }, h('span', { class: 'k-icon', style: { background: ok ? '#22c55e26' : '#e5484d26', color: ok ? '#22c55e' : '#e5484d' } }, icon(ok ? 'check' : 'alert')),
      h('div', {}, h('div', { class: 'k-val' }, value), h('div', { class: 'k-lbl' }, label)));
    const up = m.uptime_seconds;
    clear(body,
      h('div', { class: 'kpis' },
        tile('Жүйе күйі', health.status === 'ok' ? 'OK' : 'Ақау', health.status === 'ok'),
        tile(`Дерекқор (${sys.database})`, health.database ? 'Қосулы' : 'Қатынас жоқ', health.database),
        tile('Жұмыс уақыты', `${Math.floor(up / 3600)} сағ ${Math.floor((up % 3600) / 60)} мин`),
        tile('Орташа жауап уақыты', `${m.avg_latency_ms} мс`, m.avg_latency_ms < 500)),
      h('div', { class: 'grid-2 even' },
        h('div', { class: 'card' }, h('h3', {}, 'HTTP сұраулар (процесс іске қосылғаннан бері)'),
          h('dl', { class: 'kv' }, h('dt', {}, 'Барлығы'), h('dd', {}, m.requests_total),
            h('dt', {}, '4xx қателер'), h('dd', {}, m.errors_4xx), h('dt', {}, '5xx қателер'), h('dd', {}, m.errors_5xx)),
          h('p', { class: 'muted small', style: { marginTop: '.8rem' } }, 'Prometheus форматындағы толық метрикалар: ', h('a', { href: '/api/metrics', target: '_blank' }, '/api/metrics'))),
        h('div', { class: 'card' }, h('h3', {}, 'Деректер'),
          h('dl', { class: 'kv' },
            h('dt', {}, 'Пайдаланушылар'), h('dd', {}, sys.counts.users),
            h('dt', {}, 'Барлық өтініштер'), h('dd', {}, sys.counts.incidents),
            h('dt', {}, 'Ашық өтініштер'), h('dd', {}, sys.counts.open_incidents),
            h('dt', {}, 'Бос патрульдер'), h('dd', {}, sys.counts.patrols_free),
            h('dt', {}, 'Сәтсіз кірулер (24 сағ)'), h('dd', {}, h('a', { href: '#/admin/audit?action=login_failed' }, sys.counts.failed_logins_24h)))),
        h('div', { class: 'card' }, h('h3', {}, 'Бизнес-оқиғалар'),
          Object.keys(m.events).length ? h('dl', { class: 'kv' }, Object.entries(m.events).map(([k, v]) => [h('dt', {}, ACTION_LABEL[k] || k), h('dd', {}, v)]))
            : h('p', { class: 'muted' }, 'Әзірге жоқ')),
        sys.network ? h('div', { class: 'card' }, h('h3', {}, 'Клиент IP-ін анықтау'),
          h('dl', { class: 'kv' },
            h('dt', {}, 'Сіздің IP'), h('dd', { class: 'mono', 'data-no-i18n': '' }, sys.network.client_ip),
            h('dt', {}, 'Сенімді тақырып'), h('dd', { class: 'mono', 'data-no-i18n': '' }, sys.network.trusted_header || '—'),
            h('dt', {}, 'CF-Connecting-IP'), h('dd', { class: 'mono', 'data-no-i18n': '' }, sys.network.cf_connecting_ip || '—'),
            h('dt', {}, 'X-Forwarded-For'), h('dd', { class: 'mono small', 'data-no-i18n': '' }, sys.network.x_forwarded_for || '—'),
            h('dt', {}, 'Прокси (remote_addr)'), h('dd', { class: 'mono', 'data-no-i18n': '' }, sys.network.remote_addr || '—'))) : null));
  }
  clear(root, h('div', { class: 'page-head' }, h('h1', {}, 'Жүйе мониторингі'),
    h('button', { class: 'btn ghost', onclick: () => load().catch(showError) }, icon('refresh'), 'Жаңарту')), body);
  body.append(spinner());
  await load();
  const t = setInterval(() => load().catch(() => {}), 10000);
  return () => clearInterval(t);
}
