import { patch, post, setTabRole } from '../api.js';
import { state, navigate } from '../store.js';
import { h, clear, icon, buildForm, toast, initials, ROLE, fmtDate } from '../ui.js';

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

  clear(root,
    h('div', { class: 'page-head' }, h('h1', {}, 'Профиль')),
    h('div', { class: 'card row' }, h('div', { class: 'avatar', style: { width: '56px', height: '56px', fontSize: '1.2rem' } }, initials(u.full_name)),
      h('div', {}, h('h2', { style: { margin: 0 } }, u.full_name), h('div', { class: 'muted' }, `${u.email} · ${ROLE[u.role]} · тіркелген ${fmtDate(u.created_at, false)}`))),
    h('div', { class: 'grid-2 even', style: { marginTop: '1rem' } },
      h('form', { class: 'card stack', novalidate: true, onsubmit: saveInfo }, h('h3', {}, 'Жеке деректер'), info.el,
        h('button', { class: 'btn primary', type: 'submit' }, 'Сақтау')),
      h('form', { class: 'card stack', novalidate: true, onsubmit: savePwd }, h('h3', {}, 'Құпиясөзді өзгерту'), pwd.el,
        h('button', { class: 'btn primary', type: 'submit' }, 'Өзгерту'))),
    h('div', { class: 'card', style: { marginTop: '1rem' } },
      h('button', { class: 'btn danger', onclick: async () => {
        try { await post('/auth/logout'); } catch { /* ignore */ }
        setTabRole('none');
        state.user = null;
        navigate('/login');
      } }, icon('logout'), 'Жүйеден шығу')));
}
