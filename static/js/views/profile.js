import { get, patch, post, del, setTabRole } from '../api.js';
import { state, navigate } from '../store.js';
import {
  h, clear, icon, buildForm, toast, showError, initials, ROLE, fmtDate,
  notify, notifyPermission, requestNotifications,
} from '../ui.js';

// ---------------------------------------------------------------- 2FA (TOTP)

const otp = (name = 'code', label = 'Растау коды') => h('input', {
  class: 'otp-input', name, inputmode: 'numeric', autocomplete: 'one-time-code', maxLength: 6, placeholder: '000000',
  'aria-label': label, oninput: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); },
});

async function mfaCard() {
  const card = h('div', { class: 'card stack' });
  const head = (state) => h('div', { class: 'row between' },
    h('h3', { style: { margin: 0 } }, icon('shield'), ' Екі факторлы аутентификация (2FA)'),
    h('span', { class: `badge ${state ? 's-free' : 's-offline'}` }, state ? 'Қосулы' : 'Өшірулі'));
  const err = h('div', { class: 'field-error', role: 'alert' });

  async function render() {
    err.textContent = '';
    const [me, st] = await Promise.all([get('/auth/me'), get('/auth/2fa')]);
    if (me.demo_locked) {
      clear(card, head(false), h('p', { class: 'muted' },
        'Бұл — ортақ демо-аккаунт, сондықтан оған 2FA қосуға болмайды (басқалар кіре алмай қалады). ' +
        'Тексеру үшін жаңа аккаунт тіркеңіз немесе әкімші арқылы жаңа оператор құрыңыз.'));
      return;
    }
    if (st.enabled) {
      const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Құпиясөз', 'aria-label': 'Құпиясөз' });
      const code = otp();
      clear(card, head(true),
        h('p', { class: 'muted' }, 'Кіру кезінде құпиясөзден кейін Authenticator қосымшасындағы код сұралады.'),
        h('details', {}, h('summary', {}, '2FA-ны өшіру'),
          h('form', { class: 'stack', style: { marginTop: '.75rem' }, onsubmit: async (e) => {
            e.preventDefault();
            try { await post('/auth/2fa/disable', { password: pw.value, code: code.value }); toast('2FA өшірілді', 'success'); render(); } catch (ex) { err.textContent = ex.message; }
          } }, h('div', { class: 'row' }, pw, code), err,
          h('button', { class: 'btn danger', type: 'submit' }, 'Өшіру'))));
      return;
    }
    clear(card, head(false),
      h('p', { class: 'muted' }, 'Аккаунтты қосымша қорғау: кіру кезінде құпиясөзден бөлек, телефондағы қосымша беретін 6 санды код сұралады. Оператор мен әкімшіге міндетті түрде ұсынылады.'),
      h('button', { class: 'btn primary', onclick: setup }, icon('key'), '2FA қосу'));
  }

  async function setup() {
    let data;
    try { data = await post('/auth/2fa/setup'); } catch (ex) { return showError(ex); }
    const code = otp();
    const grouped = data.secret.match(/.{1,4}/g).join(' ');
    clear(card, head(false),
      h('ol', { class: 'steps' },
        h('li', {}, 'Телефонға Google Authenticator немесе Microsoft Authenticator қосымшасын орнатыңыз.'),
        h('li', {}, 'Телефоннан ашсаңыз — батырманы басыңыз, қосымша өзі ашылады. Компьютерден — қосымшада «Кілтті енгізу» таңдап, төмендегі кілтті жазыңыз.',
          h('div', { class: 'row', style: { marginTop: '.5rem' } },
            h('a', { class: 'btn sm', href: data.otpauth_uri }, icon('phone'), 'Қосымшада ашу'),
            h('code', { class: 'secret', 'data-no-i18n': '' }, grouped),
            h('button', { class: 'btn sm ghost', type: 'button', onclick: async () => {
              try { await navigator.clipboard.writeText(data.secret); toast('Көшірілді', 'success'); } catch { /* ignore */ }
            } }, 'Көшіру'))),
        h('li', {}, 'Қосымша көрсеткен 6 санды кодты енгізіп, растаңыз.')),
      h('form', { class: 'row', onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        try { await post('/auth/2fa/enable', { code: code.value }); toast('2FA қосылды', 'success'); render(); } catch (ex) { err.textContent = ex.message; code.select(); }
      } }, code, h('button', { class: 'btn primary', type: 'submit' }, 'Растау'),
      h('button', { class: 'btn ghost', type: 'button', onclick: render }, 'Бас тарту')), err);
    setTimeout(() => code.focus(), 30);
  }

  render().catch(showError);
  return card;
}

// ---------------------------------------------------------------- Telegram-бот

function telegramCard() {
  const card = h('div', { class: 'card stack' });
  let poll = null;
  const head = (on) => h('div', { class: 'row between' },
    h('h3', { style: { margin: 0 } }, icon('send'), ' Telegram-бот'),
    h('span', { class: `badge ${on ? 's-free' : 's-offline'}` }, on ? 'Қосулы' : 'Өшірулі'));

  async function render() {
    clearInterval(poll);
    let st;
    try { st = await get('/telegram/status'); } catch (e) { return showError(e); }
    if (!st.configured) {
      clear(card, head(false), h('p', { class: 'muted' },
        'Telegram-бот әлі бапталмаған. Әкімші серверге TELEGRAM_BOT_TOKEN және TELEGRAM_BOT_USERNAME айнымалыларын қосуы керек.'));
      return;
    }
    const bot = h('a', { href: `https://t.me/${st.bot_username}`, target: '_blank', rel: 'noopener', 'data-no-i18n': '' }, `@${st.bot_username}`);
    if (st.linked) {
      clear(card, head(true),
        h('p', {}, 'Хабарламалар Telegram-ға келеді', st.tg_username ? h('span', { 'data-no-i18n': '' }, ` (@${st.tg_username})`) : null, '. Бот: ', bot),
        h('p', { class: 'small muted' }, 'Ботқа /status жазсаңыз, өтініштеріңіздің қазіргі жағдайы шығады.'),
        h('div', { class: 'row' }, h('button', { class: 'btn danger', onclick: async () => {
          try { await del('/telegram/link'); toast('Telegram өшірілді', 'success'); render(); } catch (e) { showError(e); }
        } }, 'Өшіру')));
      return;
    }
    clear(card, head(false),
      h('p', { class: 'muted' }, state.user.role === 'citizen'
        ? 'Өтініш мәртебесі өзгергенде («Патруль жолға шықты», «Келді», «Аяқталды») хабарлама Telegram-ға келеді.'
        : 'Жаңа шақыру немесе тапсырма туралы хабарлама Telegram-ға бірден келеді.'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: connect }, icon('send'), 'Telegram-ды қосу')),
      h('p', { class: 'small muted' }, 'Бот: ', bot));
  }

  async function connect() {
    let res;
    try { res = await post('/telegram/link'); } catch (e) { return showError(e); }
    window.open(res.url, '_blank', 'noopener');
    clear(card, head(false),
      h('ol', { class: 'steps' },
        h('li', {}, 'Telegram ашылды. Ашылмаса — төмендегі батырманы басыңыз.'),
        h('li', {}, 'Ботта «Start» (Бастау) батырмасын басыңыз.'),
        h('li', {}, 'Осы бет өзі жаңарады. Сілтеме 15 минут жарамды.')),
      h('div', { class: 'row' },
        h('a', { class: 'btn primary', href: res.url, target: '_blank', rel: 'noopener' }, icon('send'), 'Telegram-да ашу'),
        h('button', { class: 'btn ghost', onclick: render }, 'Бас тарту')));
    let tries = 0;
    poll = setInterval(async () => {
      if (!card.isConnected || ++tries > 100) return clearInterval(poll);
      try {
        const st = await get('/telegram/status');
        if (st.linked) { toast('Telegram қосылды', 'success'); render(); }
      } catch { /* желі қатесі — келесі жолы */ }
    }, 3000);
  }

  render();
  return card;
}

// ---------------------------------------------------------------- браузер хабарламалары

function notifyCard() {
  const card = h('div', { class: 'card stack' });
  function render() {
    const p = notifyPermission();
    const label = { granted: 'Рұқсат берілген', denied: 'Бұғатталған', default: 'Сұралмаған', unsupported: 'Қолдау жоқ' }[p];
    clear(card,
      h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, icon('bell'), ' Хабарламалар'),
        h('span', { class: `badge ${p === 'granted' ? 's-free' : 's-offline'}` }, label)),
      h('p', { class: 'muted' }, state.user.role === 'citizen'
        ? 'Өтініш мәртебесі өзгергенде («Патруль жолға шықты», «Келді», «Аяқталды») браузер хабарламасы шығады. Хабарлама email-ге де жіберіледі.'
        : 'Жаңа шақыру немесе тапсырма түскенде браузер хабарламасы мен дыбыстық сигнал беріледі.'),
      p === 'denied' ? h('p', { class: 'small muted' }, 'Браузер баптауларында (мекенжай жолындағы 🔒 белгісі) хабарламаларға рұқсат беріңіз.') : null,
      h('div', { class: 'row' },
        p !== 'granted' && p !== 'unsupported' && p !== 'denied'
          ? h('button', { class: 'btn primary', onclick: async () => { await requestNotifications(); render(); } }, icon('bell'), 'Хабарламаларды қосу') : null,
        p === 'granted' ? h('button', { class: 'btn', onclick: () => notify('QAMQOR 2.0', 'Хабарламалар жұмыс істейді ✓') }, 'Тексеру') : null));
  }
  render();
  return card;
}


// ---------------------------------------------------------------- белсенді сессиялар

function sessionsCard() {
  const card = h('div', { class: 'card stack', style: { marginTop: '1rem' } });
  async function render() {
    let items = [];
    try { items = (await get('/auth/sessions')).items; } catch (e) { showError(e); }
    const others = items.filter((s) => !s.current).length;
    clear(card,
      h('div', { class: 'row between' },
        h('h3', { style: { margin: 0 } }, icon('lock'), ' Белсенді сессиялар'),
        others ? h('button', { class: 'btn danger sm', onclick: async () => {
          try { const r = await post('/auth/sessions/revoke-others'); toast(`${r.revoked} құрылғы шығарылды`, 'success'); render(); } catch (e) { showError(e); }
        } }, icon('logout'), 'Басқа құрылғылардан шығу') : null),
      h('p', { class: 'muted small' }, 'Аккаунтыңызға кірген құрылғылар. Танымайтын құрылғыны көрсеңіз — оны шығарып, құпиясөзді ауыстырыңыз. Жаңа құрылғыдан кірсе, сізге Telegram мен email-ге ескерту келеді.'),
      items.length ? h('table', { class: 'data compact' },
        h('thead', {}, h('tr', {}, ['Құрылғы', 'IP', 'Кірген уақыты', 'Соңғы белсенділік', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, items.map((s) => h('tr', {},
          h('td', {}, s.device || '—', s.current ? h('span', { class: 'chip', style: { marginLeft: '.4rem' } }, 'Осы құрылғы') : null),
          h('td', { class: 'mono small', 'data-no-i18n': '' }, s.ip || '—'),
          h('td', { class: 'small' }, fmtDate(s.created_at)),
          h('td', { class: 'small' }, fmtDate(s.last_seen_at)),
          h('td', {}, s.current ? null : h('button', { class: 'btn ghost sm', onclick: async () => {
            try { await del(`/auth/sessions/${s.id}`); toast('Сессия жабылды', 'success'); render(); } catch (e) { showError(e); }
          } }, 'Шығару')))))) : h('p', { class: 'small muted' }, 'Сессия жоқ.'));
  }
  render();
  return card;
}

export function profileView(root) {
  const u = state.user;
  const info = buildForm([
    { name: 'full_name', label: 'Аты-жөні', required: true, minLength: 3, maxLength: 120 },
    { name: 'phone', label: 'Телефон', type: 'tel', emptyNull: true,
      validate: (v) => !v || /^(\+7|8|7)\d{10}$/.test(v.replace(/[\s()-]/g, '')) ? null : 'Формат: +7XXXXXXXXXX' },
  ], u, { cls: 'form-grid two' });
  const pwd = buildForm([
    { name: 'current_password', label: 'Ағымдағы құпиясөз', type: 'password', required: true, autocomplete: 'current-password' },
    { name: 'new_password', label: 'Жаңа құпиясөз', type: 'password', required: true, minLength: 8, maxLength: 128, autocomplete: 'new-password',
      validate: (v) => /\d/.test(v) && /\p{L}/u.test(v) ? null : 'Әріп пен сан болуы керек' },
    { name: 'confirm', label: 'Жаңа құпиясөзді қайталаңыз', type: 'password', required: true, autocomplete: 'new-password',
      validate: (v, all) => v === all.new_password ? null : 'Сәйкес келмейді' },
  ], {}, { cls: 'form-grid two' });

  async function saveInfo(e) {
    e.preventDefault();
    const d = info.validate();
    if (!d) return;
    try { state.user = (await patch('/auth/me', d)).user; toast('Профиль сақталды', 'success'); profileView(root); } catch (err) { info.setServerError(err); }
  }
  async function savePwd(e) {
    e.preventDefault();
    const d = pwd.validate();
    if (!d) return;
    delete d.confirm;
    try { await patch('/auth/me', d); toast('Құпиясөз өзгертілді', 'success'); e.target.reset(); } catch (err) { pwd.setServerError(err); }
  }

  const mfaPlaceholder = h('div', {});
  mfaCard().then((c) => mfaPlaceholder.replaceWith(c));
  clear(root,
    h('div', { class: 'page-head' }, h('h1', {}, 'Профиль')),
    h('div', { class: 'card row' }, h('div', { class: 'avatar', style: { width: '56px', height: '56px', fontSize: '1.2rem' } }, initials(u.full_name)),
      h('div', {}, h('h2', { style: { margin: 0 } }, u.full_name), h('div', { class: 'muted' }, `${u.email} · ${ROLE[u.role]} · тіркелген ${fmtDate(u.created_at, false)}`))),
    h('div', { class: 'grid-2 even', style: { marginTop: '1rem' } },
      h('form', { class: 'card stack', novalidate: true, onsubmit: saveInfo }, h('h3', {}, 'Жеке деректер'), info.el,
        h('button', { class: 'btn primary', type: 'submit' }, 'Сақтау')),
      h('form', { class: 'card stack', novalidate: true, onsubmit: savePwd }, h('h3', {}, 'Құпиясөзді өзгерту'), pwd.el,
        h('button', { class: 'btn primary', type: 'submit' }, 'Өзгерту'))),
    h('div', { class: 'grid-2 even', style: { marginTop: '1rem' } }, mfaPlaceholder, notifyCard(), telegramCard()),
    sessionsCard(),
    h('div', { class: 'card', style: { marginTop: '1rem' } },
      h('button', { class: 'btn danger', onclick: async () => {
        try { await post('/auth/logout'); } catch { /* ignore */ }
        setTabRole('none');
        state.user = null;
        navigate('/login');
      } }, icon('logout'), 'Жүйеден шығу')));
}
