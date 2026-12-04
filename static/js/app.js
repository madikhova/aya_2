// Точка входа SPA: роутер на hash, каркас (боковое меню на десктопе / нижняя навигация на мобильных).
import { get, post, setTabRole } from './api.js';
import { state, navigate, homeFor } from './store.js';
import { h, clear, icon, initials, ROLE, STATUS, spinner, toast, showError, beep, notify } from './ui.js';
import { startI18n, langSwitcher } from './i18n.js';
import { loginView, registerView, forgotView, resetView } from './views/auth.js';
import { securityView } from './views/security.js';
import { citizenHome, reportView, myRequestsView } from './views/citizen.js';
import { incidentView } from './views/incident.js';
import { opsView, camerasView } from './views/operator.js';
import { mapView } from './views/map.js';
import { patrolView } from './views/patrol.js';
import { statsView } from './views/stats.js';
import { usersView, patrolsAdminView, typesView, camerasAdminView, auditView, systemView, emailsView } from './views/admin.js';
import { profileView } from './views/profile.js';

const STAFF = ['operator', 'admin'];
const ROUTES = [
  ['/login', loginView, null],
  ['/register', registerView, null],
  ['/forgot', forgotView, null],
  ['/reset', resetView, null],
  ['/home', citizenHome, ['citizen']],
  ['/report', reportView, ['citizen']],
  ['/requests', myRequestsView, ['citizen']],
  ['/incidents/:id', incidentView, ['citizen', 'operator', 'patrol', 'admin']],
  ['/ops', opsView, STAFF],
  ['/map', mapView, ['operator', 'admin', 'patrol']],
  ['/cameras', camerasView, ['operator', 'admin', 'patrol']],
  ['/stats', statsView, STAFF],
  ['/patrol', patrolView, ['patrol']],
  ['/admin/users', usersView, ['admin']],
  ['/admin/patrols', patrolsAdminView, ['admin']],
  ['/admin/types', typesView, ['admin']],
  ['/admin/cameras', camerasAdminView, ['admin']],
  ['/admin/audit', auditView, ['admin']],
  ['/admin/system', systemView, ['admin']],
  ['/admin/emails', emailsView, ['admin']],
  ['/security', securityView, ['operator', 'admin']],
  ['/profile', profileView, ['citizen', 'operator', 'patrol', 'admin']],
];

const NAV = {
  citizen: [['/home', 'home', 'Басты бет'], ['/report', 'plus', 'Хабарлау'], ['/requests', 'list', 'Өтініштер'], ['/profile', 'user', 'Профиль']],
  operator: [['/ops', 'bell', 'Шақырулар'], ['/map', 'map', 'Карта'], ['/cameras', 'video', 'Бейнебақылау'], ['/security', 'shield', 'Киберқауіпсіздік'], ['/stats', 'chart', 'Статистика'], ['/profile', 'user', 'Профиль']],
  patrol: [['/patrol', 'list', 'Тапсырмалар'], ['/map', 'map', 'Карта'], ['/cameras', 'video', 'Камералар'], ['/profile', 'user', 'Профиль']],
  admin: [['/ops', 'bell', 'Шақырулар'], ['/map', 'map', 'Карта'], ['/security', 'shield', 'Киберқауіпсіздік'], ['/stats', 'chart', 'Статистика'],
    ['—', null, 'Басқару'], ['/admin/users', 'users', 'Пайдаланушылар'], ['/admin/patrols', 'car', 'Патрульдер'],
    ['/admin/types', 'tag', 'Оқиға түрлері'], ['/admin/cameras', 'video', 'Камералар'], ['/admin/audit', 'file', 'Аудит журналы'],
    ['/admin/system', 'activity', 'Жүйе мониторингі'], ['/admin/emails', 'mail', 'Хаттар журналы'], ['/profile', 'user', 'Профиль']],
};
// на мобильных в нижней панели помещается до 5 пунктов
const MOBILE_NAV = { admin: ['/ops', '/map', '/security', '/stats', '/admin/system'], operator: ['/ops', '/map', '/security', '/stats', '/profile'] };

const app = document.getElementById('app');
let cleanup = null;

function match(path) {
  for (const [pattern, view, roles] of ROUTES) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    const m = path.match(re);
    if (m) return { view, roles, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

async function logout() {
  try { await post('/auth/logout'); } catch { /* сессия уже недействительна */ }
  setTabRole('none');
  state.user = null;
  state.patrol = null;
  navigate('/login');
}

function switchRole() {
  // Вход под другой ролью в этой вкладке без выхода из сессий в других вкладках
  setTabRole('none');
  state.user = null;
  state.patrol = null;
  navigate('/login');
}

let clockTimer = null;
function shell(path) {
  const u = state.user;
  const items = NAV[u.role];
  const isActive = (p) => path === p || (p !== '/' && path.startsWith(p + '/'));
  const brand = () => h('a', { class: 'brand', href: '#' + homeFor(u.role) }, h('img', { src: '/static/img/logo.svg', alt: '' }),
    h('span', {}, 'QAMQOR ', h('b', {}, '2.0')), h('span', { class: 'brand-sub' }, 'Қауіпсіз қоғам – бірлескен жауапкершілік'));
  const sidebar = h('aside', { class: 'sidebar', 'aria-label': 'Негізгі мәзір' }, brand(),
    items.map(([p, ic, label]) => p === '—' ? h('div', { class: 'nav-section' }, label)
      : h('a', { class: 'nav' + (isActive(p) ? ' active' : ''), href: '#' + p }, icon(ic), label)),
    h('div', { class: 'spacer' }),
    h('a', { class: 'nav', href: '#', onclick: (e) => { e.preventDefault(); switchRole(); } }, icon('switch'), 'Басқа рөлмен кіру'),
    h('a', { class: 'nav', href: '#', onclick: (e) => { e.preventDefault(); logout(); } }, icon('logout'), 'Шығу'));
  const mobileItems = MOBILE_NAV[u.role] ? items.filter(([p]) => MOBILE_NAV[u.role].includes(p)) : items.filter(([p]) => p !== '—');
  const bottom = h('nav', { class: 'bottom-nav', 'aria-label': 'Мобильді мәзір' },
    mobileItems.map(([p, ic, label]) => h('a', { href: '#' + p, class: isActive(p) ? 'active' : '' }, icon(ic), label)));
  const clock = h('span', { class: 'live-clock' }, h('span', { class: 'pulse-dot' }), h('span', {}, ''));
  const tick = () => {
    const d = new Date();
    clock.lastChild.textContent = `Жүйе белсенді · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  };
  tick();
  clearInterval(clockTimer);
  clockTimer = setInterval(tick, 1000);
  const top = h('div', { class: 'topbar-wrap' }, h('header', { class: 'topbar' }, brand(), clock, h('div', { class: 'grow' }),
    langSwitcher(h),
    h('span', { class: `role-chip role-${u.role}` }, ROLE[u.role]),
    h('a', { class: 'user-chip', href: '#/profile', title: 'Профиль' },
      h('div', { style: { textAlign: 'right' } }, h('div', {}, u.full_name), h('div', { class: 'muted small' }, u.email)),
      h('div', { class: 'avatar' }, initials(u.full_name))),
    h('button', { class: 'icon-btn', 'aria-label': 'Басқа рөлмен кіру', title: 'Басқа рөлмен кіру', onclick: switchRole }, icon('switch')),
    h('button', { class: 'icon-btn', 'aria-label': 'Шығу', title: 'Шығу', onclick: logout }, icon('logout'))),
  h('div', { class: 'siren', 'aria-hidden': 'true' }));
  const main = h('main', { class: 'main', id: 'main' });
  clear(app, h('div', { class: 'shell' }, sidebar, h('div', {}, top, main)), bottom);
  return main;
}

// ---------------------------------------------------------------- азаматқа: өтініш мәртебесі өзгергенде хабарлама
let watch = { userId: null, timer: null, known: null };
function stopWatch() { clearInterval(watch.timer); watch = { userId: null, timer: null, known: null }; }
function ensureCitizenWatch() {
  const u = state.user;
  if (!u || u.role !== 'citizen') return stopWatch();
  if (watch.userId === u.id) return;
  stopWatch();
  watch.userId = u.id;
  const poll = async () => {
    if (!state.user || state.user.id !== watch.userId) return stopWatch();
    let res;
    try { res = await get('/incidents', { per_page: 20, sort: 'updated_at', order: 'desc' }); } catch { return; }
    const now = new Map(res.items.map((i) => [i.id, i]));
    if (watch.known) {
      for (const [id, inc] of now) {
        const before = watch.known.get(id);
        if (before && before !== inc.status) {
          beep();
          const onPage = location.hash.split('?')[0] === `#/incidents/${id}`;
          if (!onPage) toast(`Өтініш №${inc.number}: ${STATUS[inc.status]}`, 'success');
          if (document.hidden || !onPage) {
            notify(`Өтініш №${inc.number}`, STATUS[inc.status], { url: `/incidents/${id}`, tag: `inc-${id}` });
          }
        }
      }
    }
    watch.known = new Map([...now].map(([id, i]) => [id, i.status]));
  };
  poll();
  watch.timer = setInterval(poll, 12000);
}

async function render() {
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const query = new URLSearchParams(qs || '');

  if (path === '/' || path === '') return navigate(state.user ? homeFor(state.user.role) : '/login');
  const route = match(path);
  if (!route) { navigate(state.user ? homeFor(state.user.role) : '/login'); return; }

  if (!route.roles) { // публичные страницы
    clearInterval(clockTimer);
    if (state.user && path !== '/reset') return navigate(homeFor(state.user.role));
    clear(app);
    cleanup = await route.view(app, route.params, query);
    return;
  }
  if (!state.user) { stopWatch(); return navigate('/login'); }
  ensureCitizenWatch();
  if (!route.roles.includes(state.user.role)) {
    toast('Бұл бетке рұқсатыңыз жоқ', 'error');
    return navigate(homeFor(state.user.role));
  }
  const main = shell(path);
  main.append(spinner());
  try {
    const result = await route.view(main, route.params, query);
    cleanup = typeof result === 'function' ? result : null;
  } catch (e) {
    clear(main, h('div', { class: 'card empty' }, h('h2', {}, 'Қате'), h('p', {}, e.message || 'Бетті жүктеу мүмкін болмады'),
      h('button', { class: 'btn', onclick: render }, icon('refresh'), 'Қайталау')));
    if (e.status !== 404) console.error(e);
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);
window.addEventListener('auth:expired', () => {
  if (!state.user) return;
  setTabRole('none');
  state.user = null;
  toast('Сессия аяқталды. Қайта кіріңіз.', 'error');
  navigate('/login');
});
window.addEventListener('unhandledrejection', (e) => { if (e.reason && e.reason.status !== undefined) showError(e.reason); });

(async function boot() {
  startI18n();
  app.append(spinner());
  try {
    const me = await get('/auth/me');
    state.user = me.user;
    state.patrol = me.patrol || null;
    setTabRole(me.user.role);
  } catch { state.user = null; }
  render();
})();
