// Oracle access.
//
// There is no shared application account. When somebody signs in, the server
// opens a small connection pool with THAT person's Oracle user name and
// password, and every request of that person runs through it. So the roles,
// views and grants in the database decide what each screen can show.
import crypto from 'node:crypto';
import oracledb from 'oracledb';

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.autoCommit = true;

const pad = (n) => String(n).padStart(2, '0');

/** DATE columns travel as 'YYYY-MM-DD', or 'YYYY-MM-DDTHH:MM:SS' when they carry a time. */
function formatDate(value) {
  const day = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  if (value.getHours() + value.getMinutes() + value.getSeconds() === 0) return day;
  return `${day}T${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
}

oracledb.fetchTypeHandler = (meta) => {
  if (meta.dbType === oracledb.DB_TYPE_DATE || meta.dbType === oracledb.DB_TYPE_TIMESTAMP) {
    return { converter: (value) => (value == null ? null : formatDate(value)) };
  }
  if (meta.dbType === oracledb.DB_TYPE_CHAR) {
    return { converter: (value) => (value == null ? null : value.trimEnd()) };
  }
  return undefined;
};

const camel = (name) => name.toLowerCase().replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const camelRow = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [camel(k), v]));

const connectString = process.env.DB_CONNECT || 'localhost:1521/freepdb1';
const sessions = new Map(); // token -> { pool, user, lastSeen }
const IDLE_LIMIT_MS = 8 * 60 * 60 * 1000;

function prepareSession(connection, _tag, done) {
  connection.module = 'Greenline HR';
  connection.execute('ALTER SESSION SET CURRENT_SCHEMA = HRPAY').then(() => done(), done);
}

/** A thin wrapper around one person's pool. */
class Db {
  constructor(pool) {
    this.pool = pool;
  }

  async execute(sql, binds = {}, options = {}) {
    const connection = await this.pool.getConnection();
    try {
      return await connection.execute(sql, binds, options);
    } finally {
      await connection.close();
    }
  }

  async rows(sql, binds = {}) {
    const result = await this.execute(sql, binds);
    return result.rows.map(camelRow);
  }

  async row(sql, binds = {}) {
    return (await this.rows(sql, binds))[0] ?? null;
  }

  /** Calls PL/SQL. `out` names the OUT binds: { id: 'number', name: 'string' }. */
  async call(plsql, binds = {}, out = {}) {
    const all = { ...binds };
    for (const [name, type] of Object.entries(out)) {
      all[name] = {
        dir: oracledb.BIND_OUT,
        type: type === 'number' ? oracledb.NUMBER : oracledb.STRING,
        maxSize: 400,
      };
    }
    const result = await this.execute(plsql, all);
    return result.outBinds ?? {};
  }
}

export async function signIn(username, password) {
  const pool = await oracledb.createPool({
    user: username,
    password,
    connectString,
    poolMin: 0,
    poolMax: 5,
    poolIncrement: 1,
    poolTimeout: 300,
    sessionCallback: prepareSession,
  });

  try {
    const db = new Db(pool);
    const user = await loadUser(db);
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { pool, db, user, lastSeen: Date.now() });
    return { token, user, now: await serverNow(db) };
  } catch (err) {
    await pool.close(0).catch(() => {});
    throw err;
  }
}

/** Who is this Oracle session, and which of the three roles does it carry? */
export async function loadUser(db) {
  const profile = await db.row('SELECT * FROM v_my_profile');
  if (!profile) {
    const err = new Error('This Oracle login is not linked to an employee.');
    err.status = 403;
    throw err;
  }
  const roles = (await db.rows('SELECT role FROM session_roles ORDER BY role')).map((r) => r.role);
  const level = roles.includes('HR_ADMIN_ROLE') ? 'ADMIN' : roles.includes('HR_MANAGER_ROLE') ? 'MANAGER' : 'EMPLOYEE';
  const reports = await db.row('SELECT COUNT(*) AS n FROM v_my_team');
  return { ...profile, level, roles, reportCount: reports.n };
}

/** The clock of the database server: the web app takes 'today' from here. */
export async function serverNow(db) {
  return (await db.row('SELECT SYSDATE AS now FROM dual')).now;
}

export function getSession(token) {
  const session = token && sessions.get(token);
  if (!session) return null;
  if (Date.now() - session.lastSeen > IDLE_LIMIT_MS) {
    signOut(token);
    return null;
  }
  session.lastSeen = Date.now();
  return session;
}

export async function signOut(token) {
  const session = sessions.get(token);
  if (!session) return;
  sessions.delete(token);
  await session.pool.close(0).catch(() => {});
}

export async function closeAll() {
  await Promise.all([...sessions.keys()].map(signOut));
}

/** Turns an Oracle error into something a person can read. */
export function describeError(err) {
  const text = String(err?.message ?? err);
  const code = err?.errorNum;

  if (err?.status) return { status: err.status, message: text };

  // our own rules: raise_application_error(-20xxx, '...')
  const own = text.match(/ORA-20\d{3}: ([^\n]+)/);
  if (own) return { status: 400, message: own[1].trim(), code: `ORA-${code}` };

  const known = {
    1017: [401, 'The user name or password is not correct.'],
    28000: [423, 'This login is locked. Ask HR to unlock it.'],
    28001: [401, 'The password of this login has expired.'],
    1045: [403, 'This login is not allowed to connect.'],
    942: [403, 'Oracle refused: your role cannot see this data.'],
    1031: [403, 'Oracle refused: your role is not allowed to do this.'],
    41900: [403, 'Oracle refused: your role is not allowed to do this.'],
    6550: [403, 'Oracle refused: your role cannot run this procedure.'],
    2292: [409, 'It is still in use, so it cannot be removed.'],
    1400: [400, 'A required field is empty.'],
    1407: [400, 'A required field is empty.'],
    2290: [400, 'One of the values is not allowed.'],
    2291: [400, 'That department, position or manager does not exist.'],
    1438: [400, 'That number is too large.'],
    1722: [400, 'A number was expected.'],
    1861: [400, 'A date was not understood.'],
    1843: [400, 'A date was not understood.'],
    12899: [400, 'One of the texts is too long.'],
  };
  if (known[code]) return { status: known[code][0], message: known[code][1], code: `ORA-${String(code).padStart(5, '0')}` };

  if (code === 1) {
    const friendly = [
      [/EMPLOYEE_EMAIL_UK/i, 'Somebody else already uses that email address.'],
      [/DEPARTMENT_NAME_UK/i, 'A department with that name already exists.'],
      [/POSITION_TITLE_UK/i, 'That department already has a position with this title.'],
      [/ATTENDANCE_DAY_UK/i, 'There is already an attendance record for that day.'],
    ].find(([pattern]) => pattern.test(text));
    return { status: 409, message: friendly ? friendly[1] : 'That already exists.', code: 'ORA-00001' };
  }

  if (/NJS-|ORA-125|ORA-12154|ECONNREFUSED/.test(text) && !code) {
    return { status: 503, message: 'The Oracle database cannot be reached.' };
  }
  return { status: 500, message: text.split('\n')[0], code: code ? `ORA-${code}` : undefined };
}

export { oracledb, camelRow };
