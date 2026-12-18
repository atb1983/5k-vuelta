#!/usr/bin/env node
const rawBase = process.argv[2] || process.env.FIVEK_VERDE_BASE_URL || 'http://localhost:3010';
const base = String(rawBase).replace(/\/+$/, '');

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(process.env.FIVEK_VERDE_SMOKE_TIMEOUT_MS || 10_000));
  try {
    return await fetch(`${base}${path}`, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const checks = [
  {
    name: 'public health',
    path: '/api/5k-verde/health',
    status: 200,
    validate: async (res) => {
      const data = await res.json();
      if (!data?.ok || data?.service !== '5k-verde') throw new Error('invalid health payload');
    },
  },
  {
    name: 'public config',
    path: '/api/5k-verde/config',
    status: 200,
    validate: async (res) => {
      const data = await res.json();
      if (!data?.ok || !data?.config?.eventName) throw new Error('invalid config payload');
    },
  },
  {
    name: 'public courses',
    path: '/api/5k-verde/courses',
    status: 200,
    validate: async (res) => {
      const data = await res.json();
      if (!data?.ok || !Array.isArray(data.courses) || !data.courses.length) throw new Error('invalid courses payload');
      if (!data.courses[0]?.id || !data.courses[0]?.name) throw new Error('course option missing');
    },
  },
  {
    name: 'public course',
    path: '/api/5k-verde/course',
    status: 200,
    validate: async (res) => {
      const data = await res.json();
      if (!data?.ok || !data?.course?.course?.name) throw new Error('invalid course payload');
      if (!data?.course?.map?.osm?.track) throw new Error('course track missing');
    },
  },
  {
    name: 'public summary',
    path: '/api/5k-verde/summary',
    status: 200,
    validate: async (res) => {
      const data = await res.json();
      if (!data?.ok || !data?.totals) throw new Error('invalid summary payload');
    },
  },
  {
    name: 'public results',
    path: '/api/5k-verde/results',
    status: 200,
    validate: async (res) => {
      const data = await res.json();
      if (!data?.ok || !Array.isArray(data.results)) throw new Error('invalid results payload');
    },
  },
  {
    name: 'private me requires login',
    path: '/api/5k-verde/me',
    status: 401,
  },
  {
    name: 'home page',
    path: '/5k-verde/',
    status: 200,
    validate: async (res) => {
      const html = await res.text();
      if (!html.includes('La Vuelta Verde') || !html.includes('/5k-verde/js/main.js')) throw new Error('home markup missing');
    },
  },
  {
    name: 'results page',
    path: '/5k-verde/results/',
    status: 200,
    validate: async (res) => {
      const html = await res.text();
      if (!html.includes('events-tbody')) throw new Error('results markup missing');
    },
  },
  {
    name: 'course page',
    path: '/5k-verde/course',
    status: 200,
    validate: async (res) => {
      const html = await res.text();
      if (!html.includes('course-map-canvas')) throw new Error('course markup missing');
    },
  },
  {
    name: 'register page',
    path: '/5k-verde/register',
    status: 200,
    validate: async (res) => {
      const html = await res.text();
      if (!html.includes('register-form')) throw new Error('register markup missing');
    },
  },
  {
    name: 'service worker',
    path: '/5k-verde/sw.js',
    status: 200,
    validate: async (res) => {
      const js = await res.text();
      if (!js.includes('5k-verde')) throw new Error('service worker missing');
    },
  },
  {
    name: 'cross-origin mutation blocked',
    path: '/api/5k-verde/auth/register',
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
    body: '{}',
    status: 403,
    validate: async (res) => {
      const data = await res.json();
      if (data?.error !== 'CSRF_ORIGIN') throw new Error('unexpected CSRF response');
    },
  },
];

let failed = 0;
for (const check of checks) {
  try {
    const res = await request(check.path, {
      method: check.method || 'GET',
      headers: { Accept: 'application/json, text/html', ...(check.headers || {}) },
      body: check.body,
    });
    if (res.status !== check.status) throw new Error(`expected HTTP ${check.status}, got ${res.status}`);
    if (check.validate) await check.validate(res);
    console.log(`PASS ${check.name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${check.name}: ${err?.name === 'AbortError' ? 'timeout' : err?.message || 'error'}`);
  }
}

console.log(`5K Verde smoke: ${checks.length - failed}/${checks.length} passed (${base})`);
if (failed > 0) process.exit(1);
