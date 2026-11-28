// Общее состояние клиента и кэш справочников.
import { get } from './api.js';

export const state = { user: null, patrol: null };

let typesCache = null;
let configCache = null;

/** Публичные настройки: номер «102» для звонка и WhatsApp (задаются на сервере через EMERGENCY_PHONE). */
export async function getConfig() {
  if (!configCache) {
    try { configCache = await get('/config'); } catch { configCache = { emergency_phone: '102', whatsapp_phone: '', emergency_label: '102' }; }
  }
  return configCache;
}
export const telLink = (cfg) => `tel:${cfg.emergency_phone}`;
export const waLink = (cfg, text = '') => `https://wa.me/${cfg.whatsapp_phone}${text ? '?text=' + encodeURIComponent(text) : ''}`;
export const waLinkTo = (phone, text = '') => `https://wa.me/${(phone || '').replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}`;

/** Текст для WhatsApp-сообщения по обращению. */
export function incidentShareText(inc) {
  const lines = [`QAMQOR 2.0 · Өтініш №${inc.number}`, `Түрі: ${inc.type_name}`, `Мекенжай: ${inc.address}`];
  if (inc.lat != null) lines.push(`Карта: https://maps.google.com/?q=${inc.lat},${inc.lng}`);
  lines.push(`Сипаттама: ${inc.description}`);
  return lines.join('\n');
}
let districtsCache = null;

export async function getTypes(force = false) {
  if (!typesCache || force) typesCache = (await get('/incident-types')).items;
  return typesCache;
}
export async function getDistricts() {
  if (!districtsCache) districtsCache = (await get('/districts')).items;
  return districtsCache;
}
export const resetTypes = () => { typesCache = null; };

export function navigate(path) {
  if (location.hash === '#' + path) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = path;
}

export function homeFor(role) {
  return { citizen: '/home', operator: '/ops', patrol: '/patrol', admin: '/ops' }[role] || '/login';
}

/** Параметры списка хранятся в query-строке hash, чтобы фильтры переживали обновление страницы. */
export function hashQuery() {
  const i = location.hash.indexOf('?');
  return new URLSearchParams(i >= 0 ? location.hash.slice(i + 1) : '');
}
export function setHashQuery(params) {
  const base = location.hash.split('?')[0] || '#/';
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v !== null && v !== undefined) q.set(k, v);
  const next = base + (q.toString() ? '?' + q : '');
  if (next !== location.hash) history.replaceState(null, '', next);
}
