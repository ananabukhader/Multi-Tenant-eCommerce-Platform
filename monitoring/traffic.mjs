// Sends a couple of minutes of mixed traffic to a running API so the dashboard has data.
// Usage: node monitoring/traffic.mjs [baseUrl=http://localhost:4000] [seconds=120]
// Needs the dev accounts (npm run seed:dev-accounts). Wrong-password attempts are capped per account
// so nobody gets locked out (the lock starts at 5 failures).
const base = (process.argv[2] || 'http://localhost:4000').replace(/\/$/, '');
const seconds = Number(process.argv[3] || 120);
const PASSWORD = 'Souqly123!';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

const counts = {};
// A tiny cookie jar per session, so each "visitor" keeps its own login.
const newSession = () => ({ cookie: '' });

async function call(session, method, path, body) {
  const headers = { 'content-type': 'application/json' };
  if (session.cookie) headers.cookie = session.cookie;
  let res;
  try {
    res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch (err) {
    console.error(`request failed: ${method} ${path} (${err.message})`);
    return { status: 0, json: null };
  }
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) session.cookie = set.map((c) => c.split(';')[0]).join('; ');
  const json = await res.json().catch(() => null);
  counts[res.status] = (counts[res.status] || 0) + 1;
  return { status: res.status, json };
}

const rows = (json) => (Array.isArray(json) ? json : json?.data ?? json?.items ?? []);

async function login(session, email, password = PASSWORD) {
  return call(session, 'POST', '/api/auth/login', { email, password });
}

const failures = new Map();
async function wrongPassword(session, email) {
  if (!email.startsWith('nobody')) {
    const used = failures.get(email) || 0;
    if (used >= 2) return;
    failures.set(email, used + 1);
  }
  await login(session, email, 'not-the-password');
}

async function main() {
  const admin = newSession();
  const adminLogin = await login(admin, 'admin@souqly.test');
  if (adminLogin.status !== 200) throw new Error(`admin login failed (${adminLogin.status}); seed the dev accounts first`);
  const customers = rows((await call(admin, 'GET', '/api/admin/accounts?role=customer&limit=10')).json).map((a) => a.email);
  const slugs = rows((await call(newSession(), 'GET', '/api/catalog/stores?limit=20')).json).map((s) => s.slug).filter(Boolean);
  const words = ['shirt', 'phone', 'shoes', 'bag', 'watch', 'lamp', 'book'];
  const merchants = ['merchant1@souqly.test', 'merchant2@souqly.test', 'merchant3@souqly.test'];

  const guestActions = [
    (s) => call(s, 'GET', '/api/catalog/categories'),
    (s) => call(s, 'GET', `/api/catalog/products?limit=${pick([10, 20, 40])}`),
    (s) => call(s, 'GET', `/api/catalog/products/${rand(1, 500)}`),
    (s) => call(s, 'GET', '/api/catalog/stores?limit=20'),
    (s) => (slugs.length ? call(s, 'GET', `/api/catalog/stores/${pick(slugs)}`) : call(s, 'GET', '/api/catalog/stores')),
    (s) => call(s, 'GET', `/api/search?q=${pick(words)}`),
  ];
  const errorActions = [
    (s) => call(s, 'GET', `/api/catalog/products/${rand(90000000, 99999999)}`), // 404
    (s) => call(s, 'GET', '/api/does-not-exist'), // 404
    (s) => call(s, 'GET', '/api/admin/stats'), // 401 as guest
    (s) => call(s, 'GET', '/api/catalog/products?limit=abc'), // 400
  ];
  const adminActions = [
    (s) => call(s, 'GET', '/api/admin/stats'),
    (s) => call(s, 'GET', '/api/admin/stores?limit=20'),
    (s) => call(s, 'GET', '/api/admin/accounts?limit=20'),
  ];

  const end = Date.now() + seconds * 1000;
  let n = 0;
  while (Date.now() < end) {
    n += 1;
    const roll = Math.random();
    const s = newSession();
    if (roll < 0.5) {
      await pick(guestActions)(s);
    } else if (roll < 0.62) {
      await pick(errorActions)(s);
    } else if (roll < 0.74) {
      // customer: login, browse, forbidden admin call, logout
      const email = pick(customers.length ? customers : ['nobody@souqly.test']);
      if ((await login(s, email)).status === 200) {
        await call(s, 'GET', '/api/catalog/products?limit=20');
        await call(s, 'GET', '/api/admin/stats'); // 403
        await call(s, 'POST', '/api/auth/logout');
      }
    } else if (roll < 0.82) {
      // merchant: login, list stores, logout
      if ((await login(s, pick(merchants))).status === 200) {
        await call(s, 'GET', '/api/auth/my-stores');
        await call(s, 'POST', '/api/auth/logout');
      }
    } else if (roll < 0.92) {
      await wrongPassword(s, pick([...customers.slice(0, 2), ...merchants.slice(0, 1), 'nobody@souqly.test', 'nobody2@souqly.test']));
    } else {
      await pick(adminActions)(admin);
    }
    await pause(rand(150, 450));
  }
  // A successful login resets the failure counter, so the capped attempts above leave nobody locked.
  for (const email of failures.keys()) await login(newSession(), email);
  console.log(`done: ${n} rounds in ${seconds}s, status counts`, counts);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
