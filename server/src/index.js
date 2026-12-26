// Greenline HR - API server.
//   npm start     (from the server folder)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { closeAll, describeError, getSession, loadUser, serverNow, signIn, signOut } from './db.js';
import { api } from './routes.js';

const PORT = Number(process.env.PORT) || 4000;
const COOKIE = 'greenline_session';
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

const readCookie = (req) =>
  (req.headers.cookie ?? '')
    .split(';')
    .map((part) => part.trim().split('='))
    .find(([name]) => name === COOKIE)?.[1];

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// ------------------------------------------------------------------ sign in / out

app.post('/api/auth/login', wrap(async (req, res) => {
  const username = String(req.body.username ?? '').trim().toUpperCase();
  const password = String(req.body.password ?? '');
  if (!/^[A-Z][A-Z0-9_$#]{0,127}$/.test(username) || !password) {
    return res.status(400).json({ error: 'Enter your user name and password.' });
  }
  const old = readCookie(req);
  if (old) await signOut(old);

  const { token, user, now } = await signIn(username, password);
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=28800`);
  res.json({ user, now });
}));

app.post('/api/auth/logout', wrap(async (req, res) => {
  await signOut(readCookie(req));
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
}));

// The demo accounts offered on the login page (only when .env names them).
let demoCache = null;
app.get('/api/auth/demo', wrap(async (_req, res) => {
  const names = (process.env.DEMO_ACCOUNTS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const password = process.env.DEMO_PASSWORD;
  if (!names.length || !password) return res.json({ accounts: [] });

  if (!demoCache) {
    const accounts = [];
    for (const username of names) {
      try {
        const { token, user } = await signIn(username.toUpperCase(), password);
        accounts.push({
          username: username.toUpperCase(), empId: user.empId, fullName: user.fullName, gender: user.gender,
          positionTitle: user.positionTitle, level: user.level,
        });
        await signOut(token);
      } catch {
        // a demo account that does not exist is simply not offered
      }
    }
    demoCache = accounts;
  }
  res.json({ accounts: demoCache, password });
}));

// ------------------------------------------------------------------ everything else needs a session

app.use('/api', (req, res, next) => {
  const session = getSession(readCookie(req));
  if (!session) return res.status(401).json({ error: 'Please sign in.' });
  req.session = session;
  req.db = session.db;
  req.user = session.user;
  next();
});

app.get('/api/auth/me', wrap(async (req, res) => {
  // read again, so a changed role or department shows up without signing in again
  req.session.user = await loadUser(req.db);
  res.json({ user: req.session.user, now: await serverNow(req.db) });
}));

app.use('/api', api);
app.use('/api', (_req, res) => res.status(404).json({ error: 'There is no such address.' }));

// ------------------------------------------------------------------ the built web app

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
if (fs.existsSync(path.join(webDir, 'index.html'))) {
  app.use(express.static(webDir, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(webDir, 'index.html')));
}

// ------------------------------------------------------------------ errors

// Oracle errors that mean 'this login is no longer usable' (dropped, locked, new password).
const LOGIN_GONE = [1017, 28000, 28001, 1918, 28, 1012];

app.use((err, req, res, _next) => {
  let { status, message, code } = describeError(err);
  if (req.session && LOGIN_GONE.includes(err?.errorNum)) {
    signOut(readCookie(req));
    status = 401;
    message = 'Your session has ended. Please sign in again.';
  }
  if (status >= 500) console.error(`${req.method} ${req.originalUrl}\n`, err);
  res.status(status).json({ error: message, code });
});

const server = app.listen(PORT, () => {
  console.log(`Greenline HR is running:  http://localhost:${PORT}`);
  console.log(`Oracle:                   ${process.env.DB_CONNECT}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    server.close();
    await closeAll();
    process.exit(0);
  });
}
