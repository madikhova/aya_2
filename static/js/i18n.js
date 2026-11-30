// Интерфейс тілдері: қазақша (негізгі), орысша, ағылшынша.
//
// Интерфейс мәтіндері кодта қазақша жазылған. Басқа тіл таңдалса, MutationObserver
// экранға шыққан әр мәтін түйінін (және placeholder/title/aria-label атрибуттарын) сөздік
// бойынша аударады. Сондықтан әр бетті қайта жазудың қажеті жоқ — жаңа бет те автоматты аударылады.
// Сервер хабарламалары (қателер, мәртебе тарихы) да осы сөздік арқылы аударылады.
import { DICT, PATTERNS } from './i18n-dict.js';

export const LANGS = [['kk', 'ҚАЗ', 'Қазақша'], ['ru', 'РУС', 'Русский'], ['en', 'ENG', 'English']];
const KEY = 'qamqor_lang';
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

function readLang() {
  try {
    const v = localStorage.getItem(KEY);
    if (LANGS.some(([c]) => c === v)) return v;
  } catch { /* приватный режим */ }
  return 'kk';
}

export const LANG = readLang();
const COL = { ru: 0, en: 1 }[LANG];

/** Бір жолды аудару (бос орындар сақталады). Сөздікте жоқ болса — өзгеріссіз. */
export function t(text) {
  if (COL === undefined || !text) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;
  const out = translateCore(trimmed);
  if (out === trimmed) return text;
  const lead = text.slice(0, text.indexOf(trimmed));
  const tail = text.slice(lead.length + trimmed.length);
  return lead + out + tail;
}

function translateCore(s) {
  const hit = DICT.get(s);
  if (hit) return hit[COL] || s;
  if (!/[А-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІі]/.test(s)) return s;
  for (const [re, ru, en] of PATTERNS) {
    const m = s.match(re);
    if (m) return (COL === 0 ? ru : en)(m, translateCore);
  }
  // «A · B · C» түріндегі құрама жолдар: әр бөлікті жеке аударамыз
  if (s.includes(' · ')) return s.split(' · ').map(translateCore).join(' · ');
  return s;
}

function translateNode(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentNode;
    if (parent && (parent.nodeName === 'SCRIPT' || parent.nodeName === 'STYLE' || parent.closest?.('[data-no-i18n]'))) return;
    const next = t(node.data);
    if (next !== node.data) node.data = next;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE || node.hasAttribute('data-no-i18n')) return;
  for (const a of ATTRS) {
    const v = node.getAttribute(a);
    if (v) { const n = t(v); if (n !== v) node.setAttribute(a, n); }
  }
  // textarea/input мәндері (пайдаланушы енгізген мәтін) аударылмайды
  if (node.nodeName === 'TEXTAREA') return;
  for (const child of node.childNodes) translateNode(child);
}

/** Аударманы іске қосу: бүкіл бетті бір рет аударып, кейінгі өзгерістерді бақылау. */
export function startI18n() {
  document.documentElement.lang = LANG === 'kk' ? 'kk' : LANG;
  if (COL === undefined) return;
  translateNode(document.body);
  document.title = t(document.title);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(translateNode);
      else if (r.type === 'characterData') translateNode(r.target);
      else if (r.type === 'attributes') {
        const v = r.target.getAttribute(r.attributeName);
        if (v) { const n = t(v); if (n !== v) r.target.setAttribute(r.attributeName, n); }
      }
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  // браузердің стандартты терезелері
  const origConfirm = window.confirm.bind(window);
  window.confirm = (msg) => origConfirm(t(String(msg)));
  const origAlert = window.alert.bind(window);
  window.alert = (msg) => origAlert(t(String(msg)));
}

export function setLang(code) {
  try { localStorage.setItem(KEY, code); } catch { /* ignore */ }
  location.reload();
}

/** Тіл ауыстырғыш: ҚАЗ | РУС | ENG. */
export function langSwitcher(h) {
  return h('div', { class: 'lang-switch', role: 'group', 'aria-label': 'Тіл', 'data-no-i18n': '' },
    LANGS.map(([code, short, full]) => h('button', {
      type: 'button', class: code === LANG ? 'active' : '', title: full, 'aria-pressed': String(code === LANG),
      onclick: () => { if (code !== LANG) setLang(code); },
    }, short)));
}
