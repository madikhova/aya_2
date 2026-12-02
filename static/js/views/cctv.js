// Видеонаблюдение. У каждой камеры свой кадр (static/img/cams/cam1..6.jpg):
// медленное панорамирование (PTZ), зерно матрицы, сжатие, помехи и экранная подпись как у NVR.
// Если у камеры задан stream_url на видеофайл (.mp4/.webm) — проигрывается настоящее видео.
import { post } from '../api.js';
import { h, icon, modal, toast, showError, fmtDate } from '../ui.js';

const pad = (n) => String(n).padStart(2, '0');
const WEEKDAY = ['Жс', 'Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сн'];
// Кадр каждой камеры (16:9). Панорамирование идёт в пределах всего кадра.
const PROFILES = [
  { name: 'street', src: '/static/img/cams/cam1.jpg' },
  { name: 'crossroad', src: '/static/img/cams/cam2.jpg' },
  { name: 'store', src: '/static/img/cams/cam3.jpg' },
  { name: 'embankment', src: '/static/img/cams/cam4.jpg' },
  { name: 'parking', src: '/static/img/cams/cam5.jpg' },
  { name: 'square', src: '/static/img/cams/cam6.jpg' },
];
const PRESET = { 'A-57': 0, 'A-58': 1, 'A-59': 2, 'A-60': 3, 'B-12': 4, 'B-14': 5 };
const ROAD = [[1090, 505], [1400, 685]]; // ось магистрали со световыми следами
const SIREN = { blue: [215, 443], red: [375, 452] };

const imgCache = new Map();
function sourceImage(src) {
  if (!imgCache.has(src)) {
    imgCache.set(src, new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { imgCache.delete(src); reject(new Error('image')); };
      img.src = src;
    }));
  }
  return imgCache.get(src);
}

function hash(s) {
  let x = 7;
  for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x;
}

export function profileFor(cam) {
  const p = PROFILES[PRESET[cam.code] ?? hash(cam.code) % PROFILES.length];
  return { ...p, channel: (cam.id || hash(cam.code) % 16) };
}

const isVideoUrl = (u) => !!u && /^https?:\/\/\S+\.(mp4|webm|ogv)(\?\S*)?$/i.test(u);

function osdText(ctx, text, x, y, size, align = 'left') {
  ctx.font = `600 ${size}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.lineWidth = Math.max(2, size / 6);
  ctx.strokeStyle = 'rgba(0,0,0,.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#f4f4f4';
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

/** Запускает анимацию «живого» потока в canvas, пока он находится в документе. */
export async function startFeed(canvas, cam) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const W = canvas.width, H = canvas.height;
  const prof = profileFor(cam);
  let img;
  try { img = await sourceImage(prof.src); } catch {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    osdText(ctx, 'NO SIGNAL', W / 2, H / 2, Math.round(W / 18), 'center');
    return;
  }
  // уменьшенный буфер: даёт мягкость и «сжатие» как у реальной IP-камеры
  const low = document.createElement('canvas');
  low.width = Math.round(W * 0.6);
  low.height = Math.round(H * 0.6);
  const lctx = low.getContext('2d');
  const IW = img.naturalWidth, IH = img.naturalHeight;
  prof.x = 0; prof.y = 0; prof.w = IW; prof.h = Math.round(IW * 9 / 16);

  const seed = hash(cam.code);
  const cars = Array.from({ length: 9 }, (_, i) => ({
    t: ((seed >> (i % 16)) % 100) / 100,
    v: 0.0035 + (i % 4) * 0.0012,
    lane: i % 2,             // 0 — к камере (белые фары), 1 — от камеры (красные огни)
    off: ((i * 37) % 9) - 4,
  }));
  let frame = 0;
  let last = 0;
  let glitch = 0;

  function draw(ts) {
    if (!canvas.isConnected) return;
    requestAnimationFrame(draw);
    if (ts - last < 80) return; // ~12 кадров/с, как у типичного NVR
    last = ts;
    frame++;

    // PTZ: медленный «дрейф» и лёгкий зум
    const t = frame / 12;
    const zoom = 1.04 + 0.035 * (0.5 + 0.5 * Math.sin(t / 9 + seed));
    const cw = prof.w / zoom, ch = prof.h / zoom;
    const cx = Math.min(IW - cw, Math.max(0, prof.x + (prof.w - cw) / 2 + Math.sin(t / 7 + seed) * prof.w * 0.02));
    const cy = Math.min(IH - ch, Math.max(0, prof.y + (prof.h - ch) / 2 + Math.cos(t / 11) * prof.h * 0.015));
    const sx = low.width / cw, sy = low.height / ch;
    const map = ([x, y]) => [(x - cx) * sx, (y - cy) * sy];

    lctx.globalCompositeOperation = 'source-over';
    lctx.drawImage(img, cx, cy, cw, ch, 0, 0, low.width, low.height);

    // движение транспорта по магистрали
    if (prof.traffic) {
      lctx.globalCompositeOperation = 'lighter';
      const [a, b] = ROAD;
      for (const c of cars) {
        c.t += c.lane ? -c.v : c.v;
        if (c.t > 1) c.t -= 1;
        if (c.t < 0) c.t += 1;
        const x = a[0] + (b[0] - a[0]) * c.t + c.off;
        const y = a[1] + (b[1] - a[1]) * c.t + (c.lane ? -6 : 6) + c.off * 0.4;
        const [px, py] = map([x, y]);
        const r = (1.2 + c.t * 2.2) * sx * 1.4;
        const color = c.lane ? '255,40,30' : '255,245,215';
        for (const dx of [-r * 1.6, r * 1.6]) {
          const g = lctx.createRadialGradient(px + dx, py, 0, px + dx, py, r * 4);
          g.addColorStop(0, `rgba(${color},.95)`);
          g.addColorStop(1, `rgba(${color},0)`);
          lctx.fillStyle = g;
          lctx.fillRect(px + dx - r * 4, py - r * 4, r * 8, r * 8);
        }
      }
    }

    // проблесковый маячок патрульной машины (сине-красный, двойная вспышка)
    if (prof.siren) {
      lctx.globalCompositeOperation = 'lighter';
      const phase = frame % 8;
      const blueOn = phase === 0 || phase === 2;
      const redOn = phase === 4 || phase === 6;
      const pulse = (pt, rgb, on) => {
        if (!on) return;
        const [px, py] = map(pt);
        const R = (prof.sirenWeak ? 260 : 140) * sx;
        const g = lctx.createRadialGradient(px, py, 0, px, py, R);
        g.addColorStop(0, `rgba(${rgb},${prof.sirenWeak ? 0.35 : 0.85})`);
        g.addColorStop(0.25, `rgba(${rgb},${prof.sirenWeak ? 0.15 : 0.35})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        lctx.fillStyle = g;
        lctx.fillRect(px - R, py - R, R * 2, R * 2);
      };
      pulse(SIREN.blue, '40,110,255', blueOn);
      pulse(SIREN.red, '255,30,30', redOn);
    }
    lctx.globalCompositeOperation = 'source-over';

    // масштабирование на основной холст (мягкость матрицы)
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(low, 0, 0, W, H);

    // обработка «как у камеры»: ИК-режим (ч/б), приглушённые цвета, зерно
    const id = ctx.getImageData(0, 0, W, H);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const n = (Math.random() - 0.5) * (prof.ir ? 34 : 22);
      if (prof.ir) {
        const v = Math.min(255, lum * 1.35 + 12 + n);
        d[i] = d[i + 1] = d[i + 2] = v;
      } else {
        d[i] = lum + (r - lum) * 0.62 + n;
        d[i + 1] = lum + (g - lum) * 0.62 + n;
        d[i + 2] = lum + (b - lum) * 0.62 + n;
      }
    }
    // редкие помехи сигнала: горизонтальный сдвиг полосы
    if (glitch > 0 || Math.random() < 0.012) {
      glitch = glitch > 0 ? glitch - 1 : 3;
      const y0 = Math.floor(Math.random() * H * 0.9), hh = Math.floor(H * 0.04);
      const shift = Math.floor((Math.random() - 0.5) * W * 0.04);
      for (let y = y0; y < y0 + hh; y++) {
        const row = d.slice(y * W * 4, (y + 1) * W * 4);
        d.set(row.subarray(Math.max(0, -shift) * 4, (W - Math.max(0, shift)) * 4), (y * W + Math.max(0, shift)) * 4);
      }
    }
    ctx.putImageData(id, 0, 0);

    // виньетка объектива
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);

    // экранная подпись (OSD) как у видеорегистратора
    const fs = Math.max(9, Math.round(W / 46));
    const now = new Date();
    osdText(ctx, `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()} ${WEEKDAY[now.getDay()]} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
      fs * 0.7, fs * 1.5, fs);
    osdText(ctx, `CH${pad(prof.channel)}${prof.ir ? '  IR' : ''}`, W - fs * 0.7, fs * 1.5, fs, 'right');
    const label = `${cam.code} ${cam.address}`;
    osdText(ctx, label.length > 48 ? label.slice(0, 47) + '…' : label, W - fs * 0.7, H - fs * 0.8, fs, 'right');
    if (Math.floor(frame / 6) % 2) {
      ctx.fillStyle = '#ff2b2b';
      ctx.beginPath(); ctx.arc(fs * 1.1, H - fs * 1.15, fs * 0.38, 0, Math.PI * 2); ctx.fill();
    }
    osdText(ctx, 'REC', fs * 1.8, H - fs * 0.8, fs);
  }
  requestAnimationFrame(draw);
}

/** Элемент потока: настоящее видео (если stream_url — видеофайл) или демо-поток на canvas. */
function feedElement(cam, width, height, cls) {
  if (isVideoUrl(cam.stream_url)) {
    const clock = h('span', { class: 'osd osd-tl' });
    const tick = () => {
      if (!clock.isConnected && clock.dataset.started) return;
      clock.dataset.started = '1';
      const n = new Date();
      clock.textContent = `${pad(n.getDate())}-${pad(n.getMonth() + 1)}-${n.getFullYear()} ${WEEKDAY[n.getDay()]} ${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
      setTimeout(tick, 1000);
    };
    tick();
    return h('div', { class: `feed-video ${cls}` },
      h('video', { src: cam.stream_url, autoplay: true, muted: true, loop: true, playsinline: true }),
      clock, h('span', { class: 'osd osd-br' }, `${cam.code} ${cam.address}`));
  }
  const c = h('canvas', { width, height, class: `feed ${cls}`, 'aria-label': `Камера ${cam.code}: тікелей эфир` });
  queueMicrotask(() => startFeed(c, cam));
  return c;
}

/** Мини-превью для сетки камер. */
export function feedTile(cam) {
  const el = feedElement(cam, 384, 216, '');
  const v = el.querySelector && el.querySelector('video');
  if (v) v.muted = true;
  return el;
}

/** Открыть камеру: запрос доступа (проверка роли + аудит на сервере), затем окно просмотра. */
export async function openCamera(cam) {
  let grant;
  try {
    grant = await post(`/cameras/${cam.id}/view`);
  } catch (e) { showError(e); return; }
  const view = feedElement(cam, 1152, 648, 'feed-lg');
  const target = () => (view.tagName === 'CANVAS' ? view : view.querySelector('video'));
  const box = h('div', { class: 'stack' },
    h('div', { class: 'feed-frame' }, view),
    h('div', { class: 'access-note' }, icon('lock'),
      h('span', {}, `Қолжетімділік берілді: ${grant.viewer} · ${fmtDate(grant.granted_at)}. Көру әрекеті аудит журналына жазылды.`)),
    h('dl', { class: 'kv' },
      h('dt', {}, 'Мекенжай'), h('dd', {}, cam.address),
      h('dt', {}, 'Координаттар'), h('dd', {}, `${Number(cam.lat).toFixed(5)}, ${Number(cam.lng).toFixed(5)}`),
      h('dt', {}, 'Режим'), h('dd', {}, isVideoUrl(cam.stream_url) ? 'Бейне ағыны' : profileFor(cam).ir ? 'Түнгі ИҚ-режим' : 'Түсті режим')),
    h('div', { class: 'row' },
      view.tagName === 'CANVAS' ? h('button', { class: 'btn ghost', onclick: () => {
        h('a', { href: view.toDataURL('image/jpeg', 0.9), download: `cam_${cam.code}_${Date.now()}.jpg` }).click();
        toast('Кадр сақталды', 'success');
      } }, icon('image'), 'Кадрды сақтау') : null,
      h('button', { class: 'btn ghost', onclick: () => target().requestFullscreen && target().requestFullscreen() }, icon('maximize'), 'Толық экран'),
      cam.stream_url ? h('a', { class: 'btn primary', href: cam.stream_url, target: '_blank', rel: 'noopener noreferrer' }, 'Түпнұсқа ағын') : null));
  const m = modal({ title: `Камера ${cam.code} — тікелей эфир`, body: box });
  m.el.classList.add('modal-wide');
}
