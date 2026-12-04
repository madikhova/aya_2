// Киберқауіпсіздік: тәуекел белгілері, өтініштің құрылғы/желі деректері, шабуыл науқандары, тексеру.
import { get, post, del } from '../api.js';
import { state, navigate } from '../store.js';
import { h, clear, icon, badge, fmtDate, timeAgo, toast, showError, empty } from '../ui.js';

const LEVEL_CLASS = { high: 'risk-high', medium: 'risk-medium', low: 'risk-low' };
const VERDICT = { false: ['Жалған хабарлама', 'risk-high'], genuine: ['Расталды', 'risk-ok'] };

/** Тізімдегі кішкентай белгі: «Күдікті 85» / «Тексеру 40». Қалыпты болса — ештеңе. */
export function riskBadge(risk) {
  if (!risk) return null;
  if (risk.verdict) {
    const [label, cls] = VERDICT[risk.verdict];
    return h('span', { class: `risk-badge ${cls}`, title: label }, icon('shield'), label);
  }
  if (risk.level === 'low') return null;
  return h('span', { class: `risk-badge ${LEVEL_CLASS[risk.level]}`, title: risk.reasons.map((r) => r.text).join('\n') },
    icon('shield'), `${risk.level_label} ${risk.score}`);
}

function geoText(geo) {
  if (!geo) return null;
  return [geo.city, geo.country].filter(Boolean).join(', ') + (geo.isp ? ` · ${geo.isp}` : '');
}

function clientRows(c) {
  if (!c) return [];
  const d = c.device || {};
  const loc = c.location_source === 'gps'
    ? `Құрылғы GPS-і${c.gps_accuracy != null ? ` (±${Math.round(c.gps_accuracy)} м)` : ''}`
    : c.location_source === 'map' ? 'Картадан қолмен белгіленген' : 'Көрсетілмеген';
  return [
    ['IP-адрес', c.ip || '—', true],
    ['IP бойынша орны', geoText(c.geo) || (c.ip ? 'Анықталмады (жергілікті желі немесе сервис қолжетімсіз)' : '—'), false],
    ['Құрылғы', d.type ? `${d.type} · ${d.os}` : '—', false],
    ['Браузер / клиент', d.browser || '—', true],
    ['Уақыт белдеуі', c.timezone || '—', true],
    ['Орын көзі', loc, false],
  ];
}

/** Өтініш бетіндегі «Киберқауіпсіздік тексерісі» картасы (тек оператор мен әкімшіге). */
export function riskCard(inc, reload) {
  const risk = inc.risk;
  if (!risk) return null;
  const isAdmin = state.user.role === 'admin';
  const open = !['resolved', 'rejected', 'cancelled'].includes(inc.status);
  const meter = h('div', { class: 'risk-meter', title: `${risk.score}/100` },
    h('span', { class: LEVEL_CLASS[risk.level], style: { width: `${Math.max(4, risk.score)}%` } }));

  async function setVerdict(verdict) {
    let note = null;
    if (verdict === 'false') {
      if (!confirm('Өтінішті «Жалған хабарлама» деп белгілеп, жабасыз ба? Патруль тағайындалған болса, ол босатылады.')) return;
      note = prompt('Қысқа түсініктеме (міндетті емес):', '') || null;
    }
    try {
      await post(`/incidents/${inc.id}/verdict`, note ? { verdict, note } : { verdict });
      toast(verdict === 'false' ? 'Жалған хабарлама деп белгіленді' : 'Өтініш расталды', 'success');
      reload();
    } catch (e) { showError(e); }
  }
  async function blockIp() {
    if (!confirm('Осы өтініш келген желіні (IP) бұғаттау керек пе? Одан келетін жаңа өтініштер «Күдікті» болып белгіленеді, бірақ жойылмайды.')) return;
    try { await post('/security/blocked-ips', { incident_id: inc.id }); toast('Желі бұғатталды', 'success'); } catch (e) { showError(e); }
  }

  const verdictEl = risk.verdict
    ? h('div', { class: `risk-badge ${VERDICT[risk.verdict][1]}` }, icon('shield'), VERDICT[risk.verdict][0], ' · ', fmtDate(risk.verdict_at))
    : h('div', { class: 'row' },
      h('button', { class: 'btn sm', onclick: () => setVerdict('genuine') }, icon('check'), 'Расталды'),
      open ? h('button', { class: 'btn sm danger', onclick: () => setVerdict('false') }, icon('x'), 'Жалған хабарлама') : null);

  return h('div', { class: `card stack risk-card ${LEVEL_CLASS[risk.level]}-border` },
    h('div', { class: 'row between' },
      h('h3', { style: { margin: 0 } }, icon('shield'), ' Киберқауіпсіздік тексерісі'),
      h('span', { class: `risk-badge ${LEVEL_CLASS[risk.level]}` }, `${risk.level_label} · ${risk.score}/100`)),
    meter,
    risk.reasons.length
      ? h('ul', { class: 'risk-reasons' }, risk.reasons.map((r) => h('li', {}, h('b', {}, `+${r.points}`), ' ', r.text)))
      : h('p', { class: 'muted small' }, 'Күдікті белгі табылмады.'),
    risk.campaign ? h('a', { class: 'small', href: '#/security' }, '⚠️ Бұл өтініш шабуыл науқанының бөлігі болуы мүмкін → Киберқауіпсіздік орталығы') : null,
    h('details', { open: risk.level !== 'low' },
      h('summary', {}, 'Құрылғы және желі деректері'),
      h('table', { class: 'kv' }, h('tbody', {}, clientRows(risk.client).map(([k, v, mono]) =>
        h('tr', {}, h('th', {}, k), h('td', mono ? { 'data-no-i18n': '', class: 'mono' } : {}, v))))),
      risk.client?.user_agent ? h('p', { class: 'small muted mono', 'data-no-i18n': '', style: { wordBreak: 'break-all' } }, risk.client.user_agent) : null),
    risk.level !== 'low' && !risk.verdict && open
      ? h('p', { class: 'small risk-hint' }, 'Патруль жібермес бұрын азаматқа қоңырау шалып немесе жақын камерадан тексеріңіз.') : null,
    verdictEl,
    isAdmin && risk.client?.ip ? h('button', { class: 'btn sm ghost', onclick: blockIp }, icon('lock'), 'Осы желіні (IP) бұғаттау') : null);
}

/** Операторға: белсенді шабуыл науқаны болса — қызыл ескерту жолағы. */
export function campaignBanner() {
  const el = h('div');
  async function refresh() {
    try {
      const ov = await get('/security/overview');
      const live = ov.campaigns.filter((c) => c.pending > 0);
      if (!live.length) return clear(el);
      const c = live[0];
      clear(el, h('a', { class: 'attack-banner', href: '#/security' },
        icon('alert'), h('div', {},
          h('b', {}, 'Ықтимал кибершабуыл: жалған хабарламалар толқыны'),
          h('div', { class: 'small' }, `${c.title}: ${c.n} өтініш, ${c.accounts} аккаунт, ${c.districts} аудан. `,
            `Тексерілмеген: ${c.pending}. Патруль жібермес бұрын тексеріңіз.`)),
        h('span', { class: 'btn sm' }, 'Ашу →')));
    } catch { /* рөлге рұқсат жоқ немесе желі қатесі */ }
  }
  refresh();
  el.refresh = refresh;
  return el;
}

// ---------------------------------------------------------------- Киберқауіпсіздік орталығы (бет)

export async function securityView(root) {
  const isAdmin = state.user.role === 'admin';
  const body = h('div', { class: 'stack' });
  let showAll = false;

  async function load() {
    const ov = await get('/security/overview', showAll ? { show: 'all' } : {});
    const s = ov.stats;
    const kpi = (ic, color, value, label) => h('div', { class: 'kpi' },
      h('span', { class: 'k-icon', style: { background: `${color}26`, color } }, icon(ic)),
      h('div', {}, h('div', { class: 'k-val' }, value), h('div', { class: 'k-lbl' }, label)));
    const blocked = isAdmin ? (await get('/security/blocked-ips')).items : [];

    clear(body,
      h('div', { class: 'kpis' },
        kpi('alert', '#e5484d', s.high, 'Күдікті өтініштер (24 сағ)'),
        kpi('shield', '#f59e0b', s.pending, 'Тексеруді күтіп тұр'),
        kpi('x', '#a78bfa', s.confirmed_false, 'Расталған жалған хабарлама'),
        kpi('lock', '#2f6bff', `${ov.blocked_ips} / ${ov.failed_logins}`, 'Бұғатталған желі / сәтсіз кіру'),
        kpi('user', '#f97316', `${ov.locked_accounts} / ${ov.new_device_logins}`, 'Аккаунт бұғаттау / жаңа құрылғы')),

      ov.recent_account_events?.length ? h('div', { class: 'card stack' },
        h('h3', { style: { margin: 0 } }, icon('user'), ' Аккаунттарға шабуыл белгілері'),
        h('table', { class: 'data compact' }, h('tbody', {}, ov.recent_account_events.map((e) => h('tr', {},
          h('td', {}, h('span', { class: `risk-badge ${e.action === 'account_locked' ? 'risk-high' : 'risk-medium'}` },
            e.action === 'account_locked' ? 'Құпиясөзді іріктеу — бұғатталды' : 'Жаңа құрылғыдан кіру')),
          h('td', { class: 'small' }, e.details || e.user_email || '—'),
          h('td', { class: 'small mono', 'data-no-i18n': '' }, e.ip || ''),
          h('td', { class: 'small muted' }, fmtDate(e.created_at))))))) : null,

      h('div', { class: 'card stack' },
        h('h3', { style: { margin: 0 } }, icon('activity'), ' Шабуыл науқандары (24 сағ)'),
        ov.campaigns.length ? ov.campaigns.map((c) => h('div', { class: `campaign ${c.pending ? 'live' : ''}` },
          h('div', { class: 'row between' },
            h('b', {}, c.title),
            h('span', { class: `risk-badge ${c.pending ? 'risk-high' : 'risk-ok'}` }, c.pending ? `Белсенді · ${c.pending} тексерілмеген` : 'Жабылды')),
          h('div', { class: 'small muted' }, `${c.n} өтініш · ${c.accounts} аккаунт · ${c.districts} аудан · `,
            `${fmtDate(c.first_at)} – ${fmtDate(c.last_at)} · ең жоғары баға ${c.max_score}`),
          h('div', { class: 'chips' }, c.incidents.map((i) => h('a', { class: `chip ${i.verdict === 'false' ? 'struck' : ''}`, href: `#/incidents/${i.id}` },
            `№${i.number} · ${i.district || '—'}`))))) : empty('Белсенді шабуыл анықталған жоқ', 'shield')),

      h('div', { class: 'card stack' },
        h('div', { class: 'row between' },
          h('h3', { style: { margin: 0 } }, icon('alert'), ' Күдікті өтініштер (72 сағ)'),
          h('div', { class: 'row' },
            h('button', { class: `btn sm ${showAll ? 'ghost' : 'primary'}`, onclick: () => { showAll = false; load(); } }, 'Тексеруді күтетіндер'),
            h('button', { class: `btn sm ${showAll ? 'primary' : 'ghost'}`, onclick: () => { showAll = true; load(); } }, 'Барлығы'))),
        ov.flagged.length ? h('table', { class: 'data compact' },
          h('thead', {}, h('tr', {}, ['№', 'Уақыты', 'Түрі / мекенжай', 'Баға', 'Себептер', 'Құрылғы / желі', 'Мәртебе'].map((t) => h('th', {}, t)))),
          h('tbody', {}, ov.flagged.map((f) => h('tr', { class: 'clickable', onclick: () => navigate(`/incidents/${f.id}`) },
            h('td', {}, h('b', {}, `#${f.number}`)),
            h('td', {}, timeAgo(f.created_at)),
            h('td', {}, h('div', {}, f.type_name), h('div', { class: 'small muted' }, f.address)),
            h('td', {}, riskBadge({ ...f, verdict: null }) || f.score),
            h('td', { class: 'small' }, f.reasons.slice(0, 3).map((r) => h('div', {}, '• ', r.text))),
            h('td', { class: 'small' },
              h('div', { 'data-no-i18n': '', class: 'mono' }, f.client?.ip || '—'),
              h('div', {}, f.client?.device ? `${f.client.device.type} · ${f.client.device.browser}` : ''),
              h('div', { class: 'muted' }, geoText(f.client?.geo) || '')),
            h('td', {}, f.verdict ? riskBadge(f) : badge(f.status)))))) : empty('Күдікті өтініш жоқ', 'shield')),

      isAdmin ? h('div', { class: 'grid-2 even' },
        h('div', { class: 'card stack' },
          h('h3', { style: { margin: 0 } }, icon('activity'), ' Шабуылды модельдеу (демонстрация)'),
          h('p', { class: 'muted small' }, 'Жүйе 3 жаңа бот-аккаунттан, бір шетелдік желіден (VPN), ұқсас мәтінмен 6 жалған «банк терминалына шабуыл» хабарламасын жасайды. Анықтау модулі оларды «Күдікті» деп белгілеп, науқан ретінде біріктіреді.'),
          h('div', { class: 'row' },
            h('button', { class: 'btn danger', onclick: async () => {
              try { const r = await post('/security/simulate'); toast(`${r.created.length} жалған хабарлама жасалды`, 'success'); load(); } catch (e) { showError(e); }
            } }, icon('alert'), 'Шабуылды бастау'),
            h('button', { class: 'btn ghost', onclick: async () => {
              try { const r = await post('/security/simulate/clear'); toast(`${r.closed} өтініш жабылды`, 'success'); load(); } catch (e) { showError(e); }
            } }, 'Модельдеуді тоқтату'))),
        h('div', { class: 'card stack' },
          h('h3', { style: { margin: 0 } }, icon('lock'), ' Бұғатталған желілер'),
          h('p', { class: 'muted small' }, 'IP дерекқорда тұзды хеш түрінде сақталады. Бұғатталған желіден келген өтініш жойылмайды — «Күдікті» деп белгіленеді.'),
          blocked.length ? h('table', { class: 'data compact' }, h('tbody', {}, blocked.map((b) => h('tr', {},
            h('td', { 'data-no-i18n': '', class: 'mono small' }, `${b.ip_hash.slice(0, 10)}…`),
            h('td', { class: 'small' }, b.reason || ''), h('td', { class: 'small muted' }, fmtDate(b.created_at)),
            h('td', {}, h('button', { class: 'btn sm ghost', onclick: async () => {
              try { await del(`/security/blocked-ips/${b.ip_hash}`); toast('Бұғат алынды', 'success'); load(); } catch (e) { showError(e); }
            } }, 'Алу'))))))
            : h('p', { class: 'small muted' }, 'Бұғатталған желі жоқ.'),
          h('hr'),
          h('p', { class: 'muted small' }, 'Клиент IP-і дұрыс анықталмаған кезде (прокси/Cloudflare адресі жазылған) берілген өтініштердің бағасын түзету: IP-ге негізделген белгілер алынып тасталады.'),
          h('div', {}, h('button', { class: 'btn ghost sm', onclick: async () => {
            try { const r = await post('/security/repair'); toast(`${r.fixed} өтініштің бағасы түзетілді`, 'success'); load(); } catch (e) { showError(e); }
          } }, icon('refresh'), 'Ескі бағаларды түзету')))) : null);
  }

  clear(root,
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Киберқауіпсіздік орталығы'),
        h('div', { class: 'muted small' }, 'Жалған және үйлестірілген хабарламаларды анықтау: шұғыл өтініш ешқашан жойылмайды, тек тексеруге белгіленеді')),
      h('button', { class: 'btn ghost', onclick: () => load().catch(showError) }, icon('refresh'), 'Жаңарту')),
    body,
    isAdmin ? h('div', { style: { marginTop: '1rem' } }, integrityCard({ demo: true })) : null);
  await load();
  const timer = setInterval(() => load().catch(() => {}), 15000);
  return () => clearInterval(timer);
}

// ---------------------------------------------------------------- аудит журналының тұтастығы (хеш-тізбек)

export function integrityCard({ demo = false } = {}) {
  const result = h('div', {}, h('p', { class: 'small muted' }, 'Тексерілуде…'));
  function render(r) {
    const legacy = r.legacy ? h('div', { class: 'small muted' }, `Тізбек енгізілгенге дейінгі ${r.legacy} ескі жазба қорғалмаған (тексерілмейді).`) : null;
    if (r.ok) {
      clear(result, h('div', { class: 'notice success stack-xs' },
        h('b', {}, icon('check'), ' Журнал бүтін: ешбір жазба өзгертілмеген және өшірілмеген'),
        h('div', { class: 'small' }, `${r.checked} жазба тексерілді`, r.head ? ' · тізбек басы ' : '',
          r.head ? h('span', { class: 'mono', 'data-no-i18n': '' }, `#${r.head.seq} ${r.head.hash}…`) : null), legacy));
    } else {
      clear(result, h('div', { class: 'notice danger-notice stack-xs' },
        h('b', {}, icon('alert'), ' Журнал бұзылған! Табылған өзгерістер:'),
        r.problems.map((p) => h('div', { class: 'small' }, '• ', p.text)),
        h('div', { class: 'small muted' }, `${r.checked} жазба тексерілді`), legacy));
    }
  }
  const check = async () => { try { render(await get('/security/audit-chain')); } catch (e) { showError(e); } };
  check();
  return h('div', { class: 'card stack' },
    h('h3', { style: { margin: 0 } }, icon('lock'), ' Аудит журналының тұтастығы'),
    h('p', { class: 'muted small' }, 'Әр жазба алдыңғы жазбаның хешімен байланысқан (HMAC-SHA256 тізбегі). Біреу дерекқорға кіріп жазбаны өзгертсе немесе өшірсе, тексеру нақты қай жазба екенін көрсетеді.'),
    result,
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', onclick: check }, icon('shield'), 'Тұтастықты тексеру'),
      demo ? h('button', { class: 'btn danger', onclick: async () => {
        try { await post('/security/simulate/tamper'); toast('Журналдағы жазба дерекқорда тікелей өзгертілді', 'success'); check(); } catch (e) { showError(e); }
      } }, icon('edit'), 'Бұрмалауды модельдеу') : null,
      demo ? h('button', { class: 'btn ghost', onclick: async () => {
        try { await post('/security/simulate/tamper/restore'); toast('Жазба қалпына келтірілді', 'success'); check(); } catch (e) { showError(e); }
      } }, 'Қалпына келтіру') : null));
}
