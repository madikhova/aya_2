import { post, setTabRole } from '../api.js';
import { state, navigate, homeFor, getConfig } from '../store.js';
import { h, icon, buildForm, clear, toast } from '../ui.js';
import { langSwitcher } from '../i18n.js';

const DEMO = [
  ['Азамат', 'citizen@qamqor.kz'], ['Оператор', 'operator@qamqor.kz'],
  ['Патруль', 'patrol12@qamqor.kz'], ['Әкімші', 'admin@qamqor.kz'],
];
const PATROL_CREWS = [
  ['№12 Алмалы', 'patrol12@qamqor.kz'], ['№3 Медеу', 'patrol3@qamqor.kz'],
  ['№7 Бостандық', 'patrol7@qamqor.kz'], ['№9 Әуезов', 'patrol9@qamqor.kz'],
];

function feature(ic, color, title, text) {
  return h('div', { class: 'feature' }, h('span', { class: 'fi', style: { background: color + '22', color } }, icon(ic)),
    h('div', {}, h('b', {}, title), h('span', {}, text)));
}

/** Левая панель: герб, слоган, преимущества, экстренная связь. */
function heroPanel(cfg) {
  return h('section', { class: 'auth-hero-panel', 'aria-label': 'QAMQOR 2.0 туралы' },
    h('img', { class: 'emblem', src: '/static/img/logo.svg', alt: 'QAMQOR логотипі' }),
    h('div', {}, h('h1', {}, 'QAMQOR ', h('b', {}, '2.0')),
      h('p', { class: 'tagline' }, 'Қауіпсіз қоғам – бірлескен жауапкершілік')),
    h('p', { class: 'lead' }, 'Полицияға оқиға туралы жедел хабарлау, 102 шақыруларын өңдеу және патрульдерді үйлестіру жүйесі.'),
    h('div', { class: 'features' },
      feature('pin', '#3b82f6', 'Геолокация', 'Оқиға орнын картада белгілеп, фото мен видео жіберіңіз'),
      feature('car', '#f59e0b', 'Жақын патруль', 'Оператор ең жақын бос экипажды бірден жібереді'),
      feature('chat', '#22c55e', 'Тікелей байланыс', 'Мәртебені бақылау және оператормен чат')));
}

function authLayout(root, cfg, title, subtitle, card) {
  clear(root, h('div', { class: 'auth-page v2' }, heroPanel(cfg),
    h('section', { class: 'auth-form-panel' }, h('div', { class: 'auth-lang' }, langSwitcher(h)), h('div', { class: 'auth-card stack' },
      h('div', {}, h('h2', {}, title), h('p', { class: 'muted' }, subtitle)), card))));
}

async function finishLogin(res) {
  setTabRole(res.user.role);
  state.user = res.user;
  if (res.user.role === 'patrol') {
    const { get } = await import('../api.js');
    state.patrol = (await get('/auth/me')).patrol || null;
  }
  navigate(homeFor(res.user.role));
}

export async function loginView(root) {
  const cfg = await getConfig();
  const form = buildForm([
    { name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'username', maxLength: 254 },
    { name: 'password', label: 'Құпиясөз', type: 'password', required: true, autocomplete: 'current-password', maxLength: 128 },
  ]);
  const submit = h('button', { class: 'btn primary block lg', type: 'submit' }, 'Кіру');
  const el = h('form', {
    class: 'stack', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      const data = form.validate();
      if (!data) return;
      submit.disabled = true;
      try {
        const res = await post('/auth/login', data);
        if (res.mfa_required) return mfaStep(root, cfg, res.mfa_token);
        await finishLogin(res);
      } catch (err) {
        form.setServerError(err);
      } finally { submit.disabled = false; }
    },
  }, form.el, submit,
  h('a', { class: 'small', href: '#/forgot', style: { textAlign: 'center' } }, 'Құпиясөзді ұмыттыңыз ба?'),
  h('a', { class: 'btn ghost block', href: '#/register' }, 'Тіркелу'));

  const fill = (email) => { form.inputs.email.value = email; form.inputs.password.value = 'Qamqor2026'; submit.focus(); };
  // «Патруль» басқанда экипажды таңдау тізімі шығады (әр экипаж — жеке аккаунт)
  const crews = h('div', { class: 'crew-pick hidden' }, h('span', { class: 'muted small' }, 'Экипаж:'),
    PATROL_CREWS.map(([label, email]) => h('button', {
      class: 'btn sm ghost', type: 'button',
      onclick: (e) => { crews.querySelectorAll('button').forEach((b) => b.classList.remove('primary')); e.currentTarget.classList.add('primary'); fill(email); },
    }, label)));
  const demo = h('div', { class: 'demo-box' }, h('div', {}, 'Демо-аккаунттар (құпиясөз: Qamqor2026):'),
    DEMO.map(([label, email]) => h('button', {
      class: 'btn sm ghost', type: 'button',
      onclick: () => {
        fill(email);
        crews.classList.toggle('hidden', email !== 'patrol12@qamqor.kz');
        if (email === 'patrol12@qamqor.kz') crews.querySelector('button').click();
      },
    }, label)), crews);

  authLayout(root, cfg, 'Жүйеге кіру', 'Email және құпиясөзді енгізіңіз',
    h('div', { class: 'card stack' }, el, demo,
      h('p', { class: 'muted small' }, 'Кеңес: әр рөлді жеке қойындыда ашуға болады — азамат, оператор және патруль бір уақытта жұмыс істейді.')));
}

export async function registerView(root) {
  const cfg = await getConfig();
  const form = buildForm([
    { name: 'full_name', label: 'Аты-жөні', required: true, minLength: 3, maxLength: 120, autocomplete: 'name' },
    { name: 'email', label: 'Email', type: 'email', required: true, maxLength: 254, autocomplete: 'email' },
    { name: 'phone', label: 'Телефон', type: 'tel', placeholder: '+7 7XX XXX XX XX', autocomplete: 'tel', inputmode: 'tel',
      validate: (v) => !v || /^(\+7|8|7)\d{10}$/.test(v.replace(/[\s()-]/g, '')) ? null : 'Формат: +7XXXXXXXXXX' },
    { name: 'password', label: 'Құпиясөз', type: 'password', required: true, minLength: 8, maxLength: 128, autocomplete: 'new-password',
      hint: 'Кемінде 8 таңба, әріп пен сан',
      validate: (v) => /\d/.test(v) && /\p{L}/u.test(v) ? null : 'Құпиясөзде әріп пен сан болуы керек' },
    { name: 'password2', label: 'Құпиясөзді қайталаңыз', type: 'password', required: true, autocomplete: 'new-password',
      validate: (v, all) => v === all.password ? null : 'Құпиясөздер сәйкес келмейді' },
  ]);
  const submit = h('button', { class: 'btn primary block lg', type: 'submit' }, 'Тіркелу');
  const el = h('form', {
    class: 'stack', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      const data = form.validate();
      if (!data) return;
      delete data.password2;
      if (!data.phone) delete data.phone;
      submit.disabled = true;
      try {
        await finishLogin(await post('/auth/register', data));
      } catch (err) { form.setServerError(err); } finally { submit.disabled = false; }
    },
  }, form.el, submit, h('p', { class: 'muted small', style: { textAlign: 'center' } }, 'Аккаунтыңыз бар ма? ', h('a', { href: '#/login' }, 'Кіру')));

  authLayout(root, cfg, 'Тіркелу', 'Азамат ретінде аккаунт ашыңыз', h('div', { class: 'card' }, el));
}

// ---------------------------------------------------------------- 2FA: екінші қадам

function codeInput() {
  return h('input', {
    class: 'otp-input', name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxLength: 6,
    pattern: '[0-9]{6}', placeholder: '000000', required: true, 'aria-label': 'Растау коды',
    oninput: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); },
  });
}

function mfaStep(root, cfg, mfaToken) {
  const input = codeInput();
  const err = h('div', { class: 'field-error', role: 'alert' });
  const submit = h('button', { class: 'btn primary block lg', type: 'submit' }, icon('lock'), 'Растау');
  const form = h('form', {
    class: 'stack', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      if (!/^\d{6}$/.test(input.value)) { err.textContent = '6 саннан тұратын кодты енгізіңіз'; return; }
      submit.disabled = true;
      try {
        await finishLogin(await post('/auth/login/2fa', { mfa_token: mfaToken, code: input.value }));
      } catch (ex) {
        if (ex.status === 401) { toast('Уақыт өтіп кетті. Қайта кіріңіз.', 'error'); return navigate('/login'); }
        err.textContent = ex.message;
        input.select();
      } finally { submit.disabled = false; }
    },
  }, input, err, submit, h('a', { class: 'btn ghost block', href: '#/login', onclick: (e) => { e.preventDefault(); loginView(root); } }, '← Артқа'));
  authLayout(root, cfg, 'Екі факторлы растау', 'Authenticator қосымшасындағы 6 санды кодты енгізіңіз',
    h('div', { class: 'card stack' }, h('div', { class: 'mfa-hint' }, icon('shield'),
      h('span', {}, 'Бұл аккаунт екі факторлы қорғаумен қосылған. Код әр 30 секунд сайын жаңарады.')), form));
  setTimeout(() => input.focus(), 30);
}

// ---------------------------------------------------------------- құпиясөзді қалпына келтіру

export async function forgotView(root) {
  const cfg = await getConfig();
  const form = buildForm([{ name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'email', maxLength: 254 }]);
  const submit = h('button', { class: 'btn primary block lg', type: 'submit' }, icon('mail'), 'Сілтеме жіберу');
  const done = h('div', { class: 'notice success hidden', role: 'status' });
  const el = h('form', {
    class: 'stack', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      const data = form.validate();
      if (!data) return;
      submit.disabled = true;
      try {
        const res = await post('/auth/password/forgot', data);
        done.textContent = res.message;
        done.classList.remove('hidden');
      } catch (err) { form.setServerError(err); } finally { submit.disabled = false; }
    },
  }, form.el, submit, done, h('a', { class: 'btn ghost block', href: '#/login' }, '← Артқа'));
  authLayout(root, cfg, 'Құпиясөзді қалпына келтіру', 'Тіркелген email-ді енгізіңіз — оған қалпына келтіру сілтемесі жіберіледі',
    h('div', { class: 'card stack' }, el));
}

export async function resetView(root, _params, query) {
  const cfg = await getConfig();
  const token = (query && query.get('token')) || '';
  const form = buildForm([
    { name: 'new_password', label: 'Жаңа құпиясөз', type: 'password', required: true, minLength: 8, maxLength: 128,
      autocomplete: 'new-password', hint: 'Кемінде 8 таңба, әріп пен сан',
      validate: (v) => /\d/.test(v) && /\p{L}/u.test(v) ? null : 'Құпиясөзде әріп пен сан болуы керек' },
    { name: 'confirm', label: 'Жаңа құпиясөзді қайталаңыз', type: 'password', required: true, autocomplete: 'new-password',
      validate: (v, all) => v === all.new_password ? null : 'Құпиясөздер сәйкес келмейді' },
  ]);
  const submit = h('button', { class: 'btn primary block lg', type: 'submit' }, 'Сақтау');
  const el = h('form', {
    class: 'stack', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      const data = form.validate();
      if (!data) return;
      submit.disabled = true;
      try {
        const res = await post('/auth/password/reset', { token, new_password: data.new_password });
        toast(res.message, 'success');
        history.replaceState(null, '', '#/login');
        navigate('/login');
      } catch (err) { form.setServerError(err); } finally { submit.disabled = false; }
    },
  }, form.el, submit);
  authLayout(root, cfg, 'Жаңа құпиясөз', 'Жаңа құпиясөзді екі рет енгізіңіз',
    h('div', { class: 'card stack' }, token ? el
      : h('div', { class: 'stack' }, h('p', {}, 'Сілтеме жарамсыз немесе мерзімі өтті. Жаңа сілтеме сұраңыз.'),
        h('a', { class: 'btn primary block', href: '#/forgot' }, 'Жаңа сілтеме сұрау'))));
}
