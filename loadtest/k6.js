// Нагрузочный тест QAMQOR 2.0 (k6).
//   k6 run loadtest/k6.js                                  — локально (http://localhost:8000)
//   BASE_URL=https://qamqor.onrender.com k6 run loadtest/k6.js
//   PROFILE=stress k6 run loadtest/k6.js                    — стресс-тест до 200 VU
//   docker run --rm -i --network host -e BASE_URL=http://localhost:8000 grafana/k6 run - <loadtest/k6.js
//
// Требует демо-данных (SEED_DEMO=true). Логин выполняется один раз в setup(),
// поэтому лимит попыток входа не мешает тесту.
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://localhost:8000';
const PASSWORD = __ENV.DEMO_PASSWORD || 'Qamqor2026';

const PROFILES = {
  smoke: [{ duration: '20s', target: 5 }],
  load: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  stress: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 100 },
    { duration: '1m', target: 200 },
    { duration: '30s', target: 0 },
  ],
};

export const options = {
  stages: PROFILES[__ENV.PROFILE || 'load'],
  thresholds: {
    http_req_failed: ['rate<0.01'],                 // < 1% ошибок
    http_req_duration: ['p(95)<500', 'p(99)<1500'], // p95 < 500 мс
    'list_duration': ['p(95)<400'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const listDuration = new Trend('list_duration', true);
const businessErrors = new Rate('business_errors');

function login(email) {
  const r = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } });
  check(r, { 'login 200': (x) => x.status === 200 });
  return r.json('access_token');
}

export function setup() {
  return { operator: login('operator@qamqor.kz'), citizen: login('nurlan@example.kz') };
}

const auth = (t) => ({ headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } });
const QUERIES = ['', 'абай', 'көлік', '100', 'достық'];
const SORTS = ['created_at', 'priority', 'status', 'type'];

export default function (tokens) {
  const op = auth(tokens.operator);
  const cit = auth(tokens.citizen);

  group('public', () => {
    check(http.get(`${BASE}/api/health`), { 'health 200': (r) => r.status === 200 });
    check(http.get(`${BASE}/api/incident-types`), { 'types 200': (r) => r.status === 200 });
  });

  group('operator dashboard', () => {
    const q = QUERIES[Math.floor(Math.random() * QUERIES.length)];
    const sort = SORTS[Math.floor(Math.random() * SORTS.length)];
    const page = 1 + Math.floor(Math.random() * 3);
    const r = http.get(`${BASE}/api/incidents?q=${encodeURIComponent(q)}&sort=${sort}&page=${page}&per_page=20`, op);
    listDuration.add(r.timings.duration);
    check(r, { 'list 200': (x) => x.status === 200, 'list has meta': (x) => x.json('meta.total') !== undefined });
    check(http.get(`${BASE}/api/incidents/counts`, op), { 'counts 200': (x) => x.status === 200 });
    check(http.get(`${BASE}/api/patrols?near_lat=43.25&near_lng=76.94`, op), { 'patrols 200': (x) => x.status === 200 });
    const items = r.json('items') || [];
    if (items.length) {
      const id = items[0].id;
      check(http.get(`${BASE}/api/incidents/${id}`, op), { 'detail 200': (x) => x.status === 200 });
      check(http.get(`${BASE}/api/incidents/${id}/messages`, op), { 'chat 200': (x) => x.status === 200 });
    }
  });

  if (Math.random() < 0.2) {
    group('stats', () => {
      check(http.get(`${BASE}/api/stats/summary`, op), { 'stats 200': (x) => x.status === 200 });
    });
  }

  // 10% итераций: гражданин создаёт обращение и сразу отзывает его (не копим открытые)
  if (Math.random() < 0.1) {
    group('citizen report', () => {
      const body = JSON.stringify({ type_id: 2, address: 'k6 жүктеме тесті, 1', description: 'Нагрузочный тест k6' });
      // 429 (лимит 5 открытых обращений) — ожидаемая бизнес-реакция, не сбой
      const r = http.post(`${BASE}/api/incidents`, body, { ...cit, responseCallback: http.expectedStatuses(201, 429) });
      const ok = check(r, { 'create 201/429': (x) => x.status === 201 || x.status === 429 });
      businessErrors.add(!ok);
      if (r.status === 201) http.post(`${BASE}/api/incidents/${r.json('id')}/cancel`, null, cit);
    });
  }

  sleep(0.5 + Math.random());
}
