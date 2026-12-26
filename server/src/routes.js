// Every route below runs in Oracle as the person who is signed in (req.db).
// The level (ADMIN / MANAGER / EMPLOYEE) only picks WHICH view to read; if a
// route asked for more than the role allows, Oracle itself would refuse.
import { Router } from 'express';

export const api = Router();

// ------------------------------------------------------------------ helpers

const h = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res))
    .then((value) => {
      if (value !== undefined) res.json(value);
    })
    .catch(next);

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  throw err;
}

const isAdmin = (req) => req.user.level === 'ADMIN';
const isManager = (req) => req.user.level !== 'EMPLOYEE';

/** The view each level reads for a subject. */
function views(req) {
  const pick = (admin, manager, employee) =>
    req.user.level === 'ADMIN' ? admin : req.user.level === 'MANAGER' ? manager : employee;
  return {
    people: pick('v_employee_full', 'v_employee_directory', 'v_employee_directory'),
    attendance: pick('v_attendance_all', 'v_team_attendance', 'v_my_attendance'),
    leave: pick('v_leave_all', 'v_team_leave', 'v_my_leave'),
    balance: pick('v_leave_balance', 'v_team_leave_balance', 'v_my_leave_balance'),
  };
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function monthOf(value) {
  if (!MONTH.test(value ?? '')) fail(400, 'A month must look like 2026-12.');
  return value;
}
function dayOf(value, what = 'date') {
  if (!DAY.test(value ?? '')) fail(400, `The ${what} is missing or not a date.`);
  return value;
}
function idOf(value, what = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) fail(400, `The ${what} is not valid.`);
  return n;
}
const text = (value) => {
  const s = value == null ? '' : String(value).trim();
  return s === '' ? null : s;
};
const m2 = (dateText) => (dateText ? dateText.slice(0, 7) : null);

const M = `TO_DATE(:m, 'YYYY-MM')`;
const D = `TO_DATE(:d, 'YYYY-MM-DD')`;

/** May this person see the attendance and leave of employee `id`? */
async function assertCanSeeTime(req, id) {
  if (isAdmin(req) || id === req.user.empId) return;
  if (req.user.level === 'MANAGER') {
    const hit = await req.db.row('SELECT COUNT(*) AS n FROM v_my_team WHERE emp_id = :id', { id });
    if (hit.n > 0) return;
  }
  fail(403, 'Only the person, the manager and HR can see this.');
}

// ------------------------------------------------------------------ home

api.get('/home', h(async (req) => {
  const { db, user } = req;
  const v = views(req);
  const me = user.empId;

  const [now, balances, today, monthRows, whosOut, reports, timeOffUsed, headcount, myRequests] = await Promise.all([
    db.row(`SELECT SYSDATE AS now, pkg_attendance.is_working_day(SYSDATE) AS working_day FROM dual`),
    db.rows(`SELECT leave_type, entitlement, used_days, pending_days, remaining_days
             FROM v_my_leave_balance ORDER BY sort_order`),
    db.row(`SELECT work_date, check_in, check_out, status, hours_worked, note
            FROM v_my_attendance WHERE work_date = TRUNC(SYSDATE)`),
    db.rows(`SELECT status, COUNT(*) AS days, NVL(SUM(hours_worked), 0) AS hours
             FROM v_my_attendance
             WHERE work_date BETWEEN TRUNC(SYSDATE, 'MM') AND TRUNC(SYSDATE)
             GROUP BY status`),
    db.rows(`SELECT * FROM v_who_is_out
             WHERE end_date >= TRUNC(SYSDATE) AND start_date <= TRUNC(SYSDATE) + 14
             ORDER BY start_date, full_name`),
    db.rows(`SELECT emp_id, full_name, gender, position_title, dept_name FROM v_my_team ORDER BY full_name`),
    db.rows(`SELECT TO_CHAR(start_date, 'YYYY-MM') AS month, leave_type, SUM(days) AS days
             FROM ${v.leave}
             WHERE status = 'APPROVED' AND start_date >= ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -7)
             AND start_date < ADD_MONTHS(TRUNC(SYSDATE, 'MM'), 1)
             GROUP BY TO_CHAR(start_date, 'YYYY-MM'), leave_type`),
    db.rows(`SELECT dept_id, dept_name, headcount FROM v_dept_headcount ORDER BY headcount DESC, dept_name`),
    db.rows(`SELECT * FROM v_my_leave ORDER BY requested_at DESC FETCH FIRST 5 ROWS ONLY`),
  ]);

  let team = reports;
  let teamKind = 'reports';
  if (team.length === 0 && user.managerId) {
    teamKind = 'peers';
    team = await db.rows(
      `SELECT emp_id, full_name, gender, position_title, dept_name FROM v_employee_directory
       WHERE manager_id = :mgr AND emp_id <> :me AND status = 'ACTIVE' ORDER BY full_name`,
      { mgr: user.managerId, me },
    );
  }

  const out = {
    now: now.now,
    workingDay: now.workingDay === 1,
    balances, today, monthAttendance: monthRows, whosOut, team, teamKind,
    timeOffUsed, headcount, myRequests,
    approvals: [], todayBoard: null, payroll: null,
  };

  if (isManager(req)) {
    out.approvals = await db.rows(
      `SELECT * FROM ${v.leave} WHERE status = 'PENDING' AND emp_id <> :me ORDER BY requested_at`, { me });
    out.todayBoard = await db.row(
      `SELECT COUNT(CASE WHEN status IN ('PRESENT', 'LATE', 'HALF_DAY') THEN 1 END) AS present,
              COUNT(CASE WHEN status = 'LATE' THEN 1 END)   AS late,
              COUNT(CASE WHEN status = 'LEAVE' THEN 1 END)  AS on_leave,
              COUNT(CASE WHEN status = 'ABSENT' THEN 1 END) AS absent
       FROM ${v.attendance} WHERE work_date = TRUNC(SYSDATE)`);
  }
  if (isAdmin(req)) {
    out.payroll = {
      current: await db.row(`SELECT * FROM v_payroll_monthly WHERE pay_month = TRUNC(SYSDATE, 'MM')`),
      last: await db.row(`SELECT * FROM v_payroll_monthly WHERE status = 'FINAL'
                          ORDER BY pay_month DESC FETCH FIRST 1 ROWS ONLY`),
      month: m2(now.now),
    };
  }
  return out;
}));

api.get('/search', h(async (req) => {
  const q = text(req.query.q);
  if (!q) return [];
  return req.db.rows(
    `SELECT emp_id, full_name, gender, position_title, dept_name
     FROM v_employee_directory
     WHERE status = 'ACTIVE'
     AND (LOWER(full_name) LIKE :q OR LOWER(position_title) LIKE :q OR LOWER(dept_name) LIKE :q)
     ORDER BY full_name FETCH FIRST 8 ROWS ONLY`,
    { q: `%${q.toLowerCase()}%` },
  );
}));

// ------------------------------------------------------------------ people

api.get('/employees', h(async (req) => {
  // HR reads V_EMPLOYEE_FULL (with salary). Everybody else reads the directory
  // view, which simply has no salary column.
  return req.db.rows(
    `SELECT e.*,
            (SELECT COUNT(*) FROM v_who_is_out w
             WHERE w.emp_id = e.emp_id AND TRUNC(SYSDATE) BETWEEN w.start_date AND w.end_date) AS out_today
     FROM ${views(req).people} e
     ORDER BY e.full_name`,
  );
}));

api.get('/employees/:id', h(async (req) => {
  const { db, user } = req;
  const id = idOf(req.params.id, 'employee number');
  const self = id === user.empId;

  let employee;
  if (isAdmin(req)) employee = await db.row('SELECT * FROM v_employee_full WHERE emp_id = :id', { id });
  else if (self) employee = await db.row('SELECT * FROM v_my_profile');
  else employee = await db.row('SELECT * FROM v_employee_directory WHERE emp_id = :id', { id });
  if (!employee) fail(404, 'That employee does not exist.');

  const [reports, manager, outNow] = await Promise.all([
    db.rows(`SELECT emp_id, full_name, gender, position_title FROM v_employee_directory
             WHERE manager_id = :id AND status = 'ACTIVE' ORDER BY full_name`, { id }),
    employee.managerId
      ? db.row(`SELECT emp_id, full_name, gender, position_title FROM v_employee_directory WHERE emp_id = :m`,
               { m: employee.managerId })
      : null,
    db.row(`SELECT start_date, end_date FROM v_who_is_out
            WHERE emp_id = :id AND TRUNC(SYSDATE) BETWEEN start_date AND end_date`, { id }),
  ]);

  const managesThem = employee.managerId === user.empId;
  return {
    employee, reports, manager, outNow,
    can: { pay: isAdmin(req) || self, time: isAdmin(req) || self || managesThem, edit: isAdmin(req) },
  };
}));

function employeeBinds(body) {
  const required = {
    firstName: 'first name', lastName: 'last name', email: 'email', gender: 'gender',
    hireDate: 'hire date', deptId: 'department', positionId: 'position', basicSalary: 'basic salary',
  };
  for (const [key, label] of Object.entries(required)) {
    if (text(body[key]) == null) fail(400, `Please fill in the ${label}.`);
  }
  return {
    firstName: text(body.firstName), lastName: text(body.lastName), email: text(body.email),
    phone: text(body.phone), gender: text(body.gender),
    birthDate: text(body.birthDate), address: text(body.address),
    hireDate: dayOf(body.hireDate, 'hire date'),
    deptId: idOf(body.deptId, 'department'), positionId: idOf(body.positionId, 'position'),
    managerId: text(body.managerId) ? idOf(body.managerId, 'manager') : null,
    basicSalary: Number(body.basicSalary), bankAccount: text(body.bankAccount),
    status: text(body.status) ?? 'ACTIVE',
  };
}

api.post('/employees', h(async (req) => {
  const out = await req.db.call(
    `BEGIN
       INSERT INTO employee (first_name, last_name, email, phone, gender, birth_date, address, hire_date,
                             dept_id, position_id, manager_id, basic_salary, bank_account, status)
       VALUES (:firstName, :lastName, :email, :phone, :gender, TO_DATE(:birthDate, 'YYYY-MM-DD'), :address,
               TO_DATE(:hireDate, 'YYYY-MM-DD'), :deptId, :positionId, :managerId, :basicSalary, :bankAccount, :status)
       RETURNING emp_id INTO :id;
     END;`,
    employeeBinds(req.body), { id: 'number' });
  return { empId: out.id };
}));

api.put('/employees/:id', h(async (req) => {
  const id = idOf(req.params.id, 'employee number');
  await req.db.execute(
    `UPDATE employee
     SET first_name = :firstName, last_name = :lastName, email = :email, phone = :phone, gender = :gender,
         birth_date = TO_DATE(:birthDate, 'YYYY-MM-DD'), address = :address,
         hire_date = TO_DATE(:hireDate, 'YYYY-MM-DD'), dept_id = :deptId, position_id = :positionId,
         manager_id = :managerId, basic_salary = :basicSalary, bank_account = :bankAccount, status = :status
     WHERE emp_id = :id`,
    { ...employeeBinds(req.body), id });
  return { ok: true };
}));

api.get('/employees/:id/attendance', h(async (req) => {
  const id = idOf(req.params.id, 'employee number');
  const m = monthOf(req.query.month);
  await assertCanSeeTime(req, id);
  const [rows, days] = await Promise.all([
    req.db.rows(
      `SELECT work_date, check_in, check_out, status, hours_worked, note
       FROM ${views(req).attendance}
       WHERE emp_id = :id AND work_date BETWEEN ${M} AND LAST_DAY(${M})
       ORDER BY work_date`, { id, m }),
    monthDays(req, m),
  ]);
  return { month: m, rows, days };
}));

/** Every day of a month with its "is a working day" flag, straight from PKG_ATTENDANCE. */
function monthDays(req, m) {
  return req.db.rows(
    `SELECT LEVEL AS day,
            TO_CHAR(${M} + LEVEL - 1, 'YYYY-MM-DD') AS work_date,
            pkg_attendance.is_working_day(${M} + LEVEL - 1) AS working,
            CASE WHEN ${M} + LEVEL - 1 > TRUNC(SYSDATE) THEN 1 ELSE 0 END AS future
     FROM dual
     CONNECT BY LEVEL <= TO_NUMBER(TO_CHAR(LAST_DAY(${M}), 'DD'))`, { m });
}

api.get('/employees/:id/leave', h(async (req) => {
  const id = idOf(req.params.id, 'employee number');
  await assertCanSeeTime(req, id);
  const v = views(req);
  const [balances, requests] = await Promise.all([
    req.db.rows(`SELECT leave_type, entitlement, used_days, pending_days, remaining_days
                 FROM ${v.balance} WHERE emp_id = :id ORDER BY sort_order`, { id }),
    req.db.rows(`SELECT * FROM ${v.leave} WHERE emp_id = :id ORDER BY start_date DESC`, { id }),
  ]);
  return { balances, requests };
}));

api.get('/employees/:id/pay', h(async (req) => {
  const id = idOf(req.params.id, 'employee number');
  const { db } = req;
  if (isAdmin(req)) {
    const [payslips, allowances, deductions] = await Promise.all([
      db.rows('SELECT * FROM v_salary_sheet WHERE emp_id = :id ORDER BY pay_month DESC', { id }),
      db.rows('SELECT * FROM allowance WHERE emp_id = :id ORDER BY NVL(end_month, DATE \'9999-01-01\') DESC, start_month DESC, allowance_id', { id }),
      db.rows('SELECT * FROM deduction WHERE emp_id = :id ORDER BY NVL(end_month, DATE \'9999-01-01\') DESC, start_month DESC, deduction_id', { id }),
    ]);
    return { payslips, allowances, deductions };
  }
  if (id !== req.user.empId) fail(403, 'Pay information is visible to the person and to HR only.');
  const [payslips, allowances, deductions] = await Promise.all([
    db.rows('SELECT * FROM v_my_payslips ORDER BY pay_month DESC'),
    db.rows('SELECT * FROM v_my_allowances ORDER BY NVL(end_month, DATE \'9999-01-01\') DESC, start_month DESC, allowance_id'),
    db.rows('SELECT * FROM v_my_deductions ORDER BY NVL(end_month, DATE \'9999-01-01\') DESC, start_month DESC, deduction_id'),
  ]);
  return { payslips, allowances, deductions };
}));

api.get('/payslips/:empId/:month', h(async (req) => {
  const id = idOf(req.params.empId, 'employee number');
  const m = monthOf(req.params.month);
  const { db } = req;
  const admin = isAdmin(req);
  if (!admin && id !== req.user.empId) fail(403, 'A payslip is visible to the person and to HR only.');

  const slip = admin
    ? await db.row(`SELECT * FROM v_salary_sheet WHERE emp_id = :id AND pay_month = ${M}`, { id, m })
    : await db.row(`SELECT * FROM v_my_payslips WHERE pay_month = ${M}`, { m });
  if (!slip) fail(404, 'There is no payslip for that month.');

  const running = `start_month <= ${M} AND (end_month IS NULL OR end_month >= ${M})`;
  const [allowances, deductions] = await Promise.all(admin
    ? [db.rows(`SELECT allowance_type AS item, amount, note FROM allowance WHERE emp_id = :id AND ${running} ORDER BY amount DESC`, { id, m }),
       db.rows(`SELECT deduction_type AS item, amount, note FROM deduction WHERE emp_id = :id AND ${running} ORDER BY amount DESC`, { id, m })]
    : [db.rows(`SELECT allowance_type AS item, amount, note FROM v_my_allowances WHERE ${running} ORDER BY amount DESC`, { m }),
       db.rows(`SELECT deduction_type AS item, amount, note FROM v_my_deductions WHERE ${running} ORDER BY amount DESC`, { m })]);
  return { slip, allowances, deductions };
}));

// allowances and deductions share one shape
for (const kind of ['allowance', 'deduction']) {
  api.post(`/employees/:id/${kind}s`, h(async (req) => {
    const id = idOf(req.params.id, 'employee number');
    const b = req.body;
    if (!text(b.type)) fail(400, 'Choose a type.');
    if (!(Number(b.amount) > 0)) fail(400, 'The amount must be more than zero.');
    await req.db.execute(
      `INSERT INTO ${kind} (emp_id, ${kind}_type, amount, start_month, end_month, note)
       VALUES (:id, :typ, :amount, TO_DATE(:startMonth, 'YYYY-MM'), TO_DATE(:endMonth, 'YYYY-MM'), :note)`,
      { id, typ: text(b.type), amount: Number(b.amount), startMonth: monthOf(b.startMonth),
        endMonth: text(b.endMonth) ? monthOf(b.endMonth) : null, note: text(b.note) });
    return { ok: true };
  }));

  api.put(`/${kind}s/:id/end`, h(async (req) => {
    const result = await req.db.execute(
      `UPDATE ${kind} SET end_month = TO_DATE(:endMonth, 'YYYY-MM') WHERE ${kind}_id = :id`,
      { id: idOf(req.params.id), endMonth: monthOf(req.body.endMonth) });
    if (result.rowsAffected === 0) fail(404, `That ${kind} does not exist.`);
    return { ok: true };
  }));

  api.delete(`/${kind}s/:id`, h(async (req) => {
    await req.db.execute(`DELETE FROM ${kind} WHERE ${kind}_id = :id`, { id: idOf(req.params.id) });
    return { ok: true };
  }));
}

// ------------------------------------------------------------------ attendance

const todayRow = (db) =>
  db.row(`SELECT work_date, check_in, check_out, status, hours_worked, note
          FROM v_my_attendance WHERE work_date = TRUNC(SYSDATE)`);

api.post('/attendance/check-in', h(async (req) => {
  await req.db.call('BEGIN pkg_attendance.check_in; END;');
  return todayRow(req.db);
}));

api.post('/attendance/check-out', h(async (req) => {
  await req.db.call('BEGIN pkg_attendance.check_out; END;');
  return todayRow(req.db);
}));

/** The people whose attendance this person may see. */
function peopleInScope(req) {
  if (isAdmin(req)) {
    return { sql: `SELECT emp_id, full_name, gender, dept_name, position_title, hire_date
                   FROM v_employee_directory WHERE status = 'ACTIVE'`, binds: {} };
  }
  return { sql: `SELECT emp_id, full_name, gender, dept_name, position_title, hire_date
                 FROM v_employee_directory
                 WHERE status = 'ACTIVE' AND (manager_id = :me OR emp_id = :me)`, binds: { me: req.user.empId } };
}

api.get('/attendance/day', h(async (req) => {
  if (!isManager(req)) fail(403, 'Only managers and HR see the attendance of other people.');
  const d = dayOf(req.query.date);
  const people = peopleInScope(req);
  const [rows, info] = await Promise.all([
    req.db.rows(
      `SELECT p.emp_id, p.full_name, p.gender, p.dept_name, p.position_title,
              a.check_in, a.check_out, a.status, a.hours_worked, a.note
       FROM (${people.sql}) p
       LEFT JOIN ${views(req).attendance} a ON a.emp_id = p.emp_id AND a.work_date = ${D}
       WHERE p.hire_date <= ${D}
       ORDER BY p.full_name`, { ...people.binds, d }),
    req.db.row(`SELECT pkg_attendance.is_working_day(${D}) AS working,
                       CASE WHEN ${D} > TRUNC(SYSDATE) THEN 1 ELSE 0 END AS future FROM dual`, { d }),
  ]);
  return { date: d, working: info.working === 1, future: info.future === 1, rows };
}));

api.get('/attendance/grid', h(async (req) => {
  if (!isManager(req)) fail(403, 'Only managers and HR see the attendance of other people.');
  const m = monthOf(req.query.month);
  const people = peopleInScope(req);
  const [persons, marks, days] = await Promise.all([
    req.db.rows(`SELECT * FROM (${people.sql}) WHERE hire_date <= LAST_DAY(${M}) ORDER BY dept_name, full_name`,
                { ...people.binds, m }),
    req.db.rows(
      `SELECT emp_id, TO_NUMBER(TO_CHAR(work_date, 'DD')) AS day, status, hours_worked
       FROM ${views(req).attendance}
       WHERE work_date BETWEEN ${M} AND LAST_DAY(${M})`, { m }),
    monthDays(req, m),
  ]);
  return { month: m, people: persons, marks, days };
}));

api.put('/attendance/mark', h(async (req) => {
  const b = req.body;
  await req.db.call(
    `BEGIN pkg_attendance.mark(:empId, ${D}, :status, :checkIn, :checkOut, :note); END;`,
    { empId: idOf(b.empId, 'employee number'), d: dayOf(b.date), status: text(b.status),
      checkIn: text(b.checkIn), checkOut: text(b.checkOut), note: text(b.note) });
  return { ok: true };
}));

api.delete('/attendance/mark', h(async (req) => {
  await req.db.call(`BEGIN pkg_attendance.clear_mark(:empId, ${D}); END;`,
    { empId: idOf(req.query.empId, 'employee number'), d: dayOf(req.query.date) });
  return { ok: true };
}));

// ------------------------------------------------------------------ leave ("time off")

api.get('/leave', h(async (req) => {
  const scope = req.query.scope ?? 'mine';
  const v = views(req).leave;
  if (scope === 'mine') return req.db.rows('SELECT * FROM v_my_leave ORDER BY start_date DESC');
  if (!isManager(req)) return scope === 'inbox' ? [] : fail(403, 'Only managers and HR see the requests of other people.');
  if (scope === 'inbox') {
    return req.db.rows(`SELECT * FROM ${v} WHERE status = 'PENDING' AND emp_id <> :me ORDER BY requested_at`,
                       { me: req.user.empId });
  }
  return req.db.rows(`SELECT * FROM ${v} ORDER BY requested_at DESC`);
}));

api.get('/leave/balance', h((req) =>
  req.db.rows(`SELECT leave_type, entitlement, used_days, pending_days, remaining_days
               FROM v_my_leave_balance ORDER BY sort_order`)));

api.get('/leave/days', h(async (req) => {
  const row = await req.db.row(
    `SELECT pkg_attendance.working_days(TO_DATE(:s, 'YYYY-MM-DD'), TO_DATE(:e, 'YYYY-MM-DD')) AS days FROM dual`,
    { s: dayOf(req.query.start, 'first day'), e: dayOf(req.query.end, 'last day') });
  return { days: row.days };
}));

api.get('/leave/calendar', h(async (req) => {
  const m = monthOf(req.query.month);
  const [rows, days] = await Promise.all([
    req.db.rows(`SELECT * FROM v_who_is_out
                 WHERE start_date <= LAST_DAY(${M}) AND end_date >= ${M}
                 ORDER BY start_date, full_name`, { m }),
    monthDays(req, m),
  ]);
  return { month: m, rows, days };
}));

api.post('/leave', h(async (req) => {
  const b = req.body;
  const out = await req.db.call(
    `BEGIN pkg_leave.request_leave(:typ, TO_DATE(:s, 'YYYY-MM-DD'), TO_DATE(:e, 'YYYY-MM-DD'), :reason, :id); END;`,
    { typ: text(b.leaveType), s: dayOf(b.startDate, 'first day'), e: dayOf(b.endDate, 'last day'), reason: text(b.reason) },
    { id: 'number' });
  return { leaveId: out.id };
}));

api.post('/leave/:id/cancel', h(async (req) => {
  await req.db.call('BEGIN pkg_leave.cancel_leave(:id); END;', { id: idOf(req.params.id) });
  return { ok: true };
}));

api.post('/leave/:id/decide', h(async (req) => {
  await req.db.call('BEGIN pkg_leave.decide_leave(:id, :decision, :note); END;',
    { id: idOf(req.params.id), decision: text(req.body.decision), note: text(req.body.note) });
  return { ok: true };
}));

api.delete('/leave/:id', h(async (req) => {
  await req.db.call('BEGIN pkg_leave.delete_leave(:id); END;', { id: idOf(req.params.id) });
  return { ok: true };
}));

// ------------------------------------------------------------------ payroll (HR)

api.get('/payroll/periods', h(async (req) => {
  const { db } = req;
  const [months, now] = await Promise.all([
    db.rows('SELECT * FROM v_payroll_monthly ORDER BY pay_month'),
    db.row(`SELECT TO_CHAR(SYSDATE, 'YYYY-MM') AS month FROM dual`),
  ]);
  const byMonth = new Map(months.map((r) => [m2(r.payMonth), r]));

  // from the first month that was ever paid (or five months back) until next month
  const [cy, cm] = now.month.split('-').map(Number);
  const first = months.length ? m2(months[0].payMonth) : null;
  let [y, mo] = first ? first.split('-').map(Number) : [cy, cm];
  const periods = [];
  const stop = cy * 12 + cm + 1;
  while (y * 12 + mo <= stop) {
    const key = `${y}-${String(mo).padStart(2, '0')}`;
    const row = byMonth.get(key);
    periods.push({
      month: key,
      status: row ? row.status : y * 12 + mo > cy * 12 + cm ? 'UPCOMING' : 'OPEN',
      empCount: row?.empCount ?? null,
      totalGross: row?.totalGross ?? null,
      totalNet: row?.totalNet ?? null,
    });
    mo += 1;
    if (mo > 12) { mo = 1; y += 1; }
  }
  return { current: now.month, periods };
}));

api.get('/payroll/:month', h(async (req) => {
  const m = monthOf(req.params.month);
  const { db } = req;
  const [summary, rows, info, unmarked] = await Promise.all([
    db.row(`SELECT * FROM v_payroll_monthly WHERE pay_month = ${M}`, { m }),
    db.rows(`SELECT * FROM v_salary_sheet WHERE pay_month = ${M} ORDER BY dept_name, full_name`, { m }),
    db.row(
      `SELECT pkg_attendance.working_days(${M}, LAST_DAY(${M})) AS working_days,
              TO_CHAR(LAST_DAY(${M}), 'YYYY-MM-DD') AS month_end,
              CASE WHEN ${M} > TRUNC(SYSDATE, 'MM') THEN 1 ELSE 0 END AS future,
              CASE WHEN ${M} = TRUNC(SYSDATE, 'MM') THEN 1 ELSE 0 END AS is_current,
              (SELECT COUNT(*) FROM employee WHERE status = 'ACTIVE' AND hire_date <= LAST_DAY(${M})) AS people,
              (SELECT COUNT(*) FROM employee WHERE hire_date BETWEEN ${M} AND LAST_DAY(${M})) AS new_hires,
              (SELECT COUNT(*) FROM leave_request
               WHERE status = 'PENDING' AND start_date <= LAST_DAY(${M}) AND end_date >= ${M}) AS pending_leave,
              (SELECT COUNT(*) FROM leave_request
               WHERE status = 'APPROVED' AND leave_type = 'UNPAID'
               AND start_date <= LAST_DAY(${M}) AND end_date >= ${M}) AS unpaid_leave,
              (SELECT COUNT(*) FROM attendance
               WHERE status = 'ABSENT' AND work_date BETWEEN ${M} AND LAST_DAY(${M})) AS absences,
              (SELECT COUNT(*) FROM allowance WHERE start_month = ${M} AND end_month = ${M}) AS one_off_allowances,
              (SELECT COUNT(*) FROM deduction WHERE end_month = ${M}) AS ending_deductions
       FROM dual`, { m }),
    // working days that are already over and have no attendance record
    db.row(
      `SELECT COUNT(*) AS days, COUNT(DISTINCT e.emp_id) AS people
       FROM employee e
       CROSS JOIN (SELECT ${M} + LEVEL - 1 AS d FROM dual
                   CONNECT BY LEVEL <= TO_NUMBER(TO_CHAR(LAST_DAY(${M}), 'DD'))) c
       WHERE e.status = 'ACTIVE' AND e.hire_date <= c.d AND c.d < TRUNC(SYSDATE)
       AND pkg_attendance.is_working_day(c.d) = 1
       AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.emp_id = e.emp_id AND a.work_date = c.d)`, { m }),
  ]);
  return { month: m, summary, rows, info, unmarked };
}));

api.post('/payroll/:month/run', h(async (req) => {
  const out = await req.db.call(`BEGIN pkg_payroll.run_payroll(${M}, :empCount, :totalNet); END;`,
    { m: monthOf(req.params.month) }, { empCount: 'number', totalNet: 'number' });
  return out;
}));

api.post('/payroll/:month/finalize', h(async (req) => {
  await req.db.call(`BEGIN pkg_payroll.finalize_payroll(${M}); END;`, { m: monthOf(req.params.month) });
  return { ok: true };
}));

api.post('/payroll/:month/reopen', h(async (req) => {
  await req.db.call(`BEGIN pkg_payroll.reopen_payroll(${M}); END;`, { m: monthOf(req.params.month) });
  return { ok: true };
}));

// ------------------------------------------------------------------ reports

api.get('/reports', h(async (req) => {
  if (!isManager(req)) fail(403, 'Reports are for managers and HR.');
  const { db } = req;
  const v = views(req);

  const [attendance, leaveByType, ranking, headcount, gender] = await Promise.all([
    db.rows(
      `SELECT TO_CHAR(work_date, 'YYYY-MM') AS month,
              COUNT(CASE WHEN status = 'PRESENT'  THEN 1 END) AS present,
              COUNT(CASE WHEN status = 'LATE'     THEN 1 END) AS late,
              COUNT(CASE WHEN status = 'HALF_DAY' THEN 1 END) AS half_day,
              COUNT(CASE WHEN status = 'ABSENT'   THEN 1 END) AS absent,
              COUNT(CASE WHEN status = 'LEAVE'    THEN 1 END) AS on_leave,
              ROUND(AVG(hours_worked), 2) AS avg_hours
       FROM ${v.attendance}
       WHERE work_date BETWEEN ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -5) AND TRUNC(SYSDATE)
       GROUP BY TO_CHAR(work_date, 'YYYY-MM') ORDER BY 1`),
    db.rows(
      `SELECT leave_type, SUM(days) AS days, COUNT(*) AS requests
       FROM ${v.leave}
       WHERE status = 'APPROVED' AND start_date >= ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -11)
       GROUP BY leave_type ORDER BY days DESC`),
    db.rows(
      `SELECT emp_id, full_name, gender, dept_name,
              COUNT(CASE WHEN status = 'LATE' THEN 1 END)   AS late,
              COUNT(CASE WHEN status = 'ABSENT' THEN 1 END) AS absent
       FROM ${v.attendance}
       WHERE work_date BETWEEN ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -2) AND TRUNC(SYSDATE)
       GROUP BY emp_id, full_name, gender, dept_name
       ORDER BY late + absent * 2 DESC, full_name FETCH FIRST 6 ROWS ONLY`),
    db.rows('SELECT dept_id, dept_name, headcount FROM v_dept_headcount ORDER BY headcount DESC, dept_name'),
    db.rows(`SELECT gender, COUNT(*) AS people FROM v_employee_directory WHERE status = 'ACTIVE' GROUP BY gender`),
  ]);

  const out = { attendance, leaveByType, ranking, headcount, gender, payroll: null, payrollByDept: null };
  if (isAdmin(req)) {
    [out.payroll, out.payrollByDept] = await Promise.all([
      db.rows('SELECT * FROM v_payroll_monthly ORDER BY pay_month'),
      db.rows(
        `SELECT dept_name, COUNT(*) AS people, SUM(gross_pay) AS gross, SUM(net_pay) AS net,
                ROUND(AVG(basic_salary)) AS avg_basic
         FROM v_salary_sheet
         WHERE pay_month = (SELECT MAX(pay_month) FROM payroll WHERE status = 'FINAL')
         GROUP BY dept_name ORDER BY net DESC`),
    ]);
  }
  return out;
}));

// ------------------------------------------------------------------ settings (HR)

api.get('/departments', h((req) => req.db.rows('SELECT * FROM v_dept_headcount ORDER BY dept_name')));

api.post('/departments', h(async (req) => {
  const b = req.body;
  if (!text(b.deptName)) fail(400, 'Please give the department a name.');
  await req.db.execute(
    `INSERT INTO department (dept_name, location, manager_id) VALUES (:deptName, NVL(:location, 'Kabul'), :managerId)`,
    { deptName: text(b.deptName), location: text(b.location), managerId: text(b.managerId) ? idOf(b.managerId) : null });
  return { ok: true };
}));

api.put('/departments/:id', h(async (req) => {
  const b = req.body;
  if (!text(b.deptName)) fail(400, 'Please give the department a name.');
  await req.db.execute(
    `UPDATE department SET dept_name = :deptName, location = NVL(:location, 'Kabul'), manager_id = :managerId
     WHERE dept_id = :id`,
    { id: idOf(req.params.id), deptName: text(b.deptName), location: text(b.location),
      managerId: text(b.managerId) ? idOf(b.managerId) : null });
  return { ok: true };
}));

api.delete('/departments/:id', h(async (req) => {
  await req.db.execute('DELETE FROM department WHERE dept_id = :id', { id: idOf(req.params.id) });
  return { ok: true };
}));

api.get('/positions', h((req) =>
  req.db.rows(
    `SELECT p.position_id, p.title, p.dept_id, d.dept_name, p.min_salary, p.max_salary,
            (SELECT COUNT(*) FROM employee e WHERE e.position_id = p.position_id AND e.status = 'ACTIVE') AS people
     FROM position p JOIN department d ON d.dept_id = p.dept_id
     ORDER BY d.dept_name, p.max_salary DESC`)));

function positionBinds(b) {
  if (!text(b.title)) fail(400, 'Please give the position a title.');
  if (!(Number(b.minSalary) > 0) || !(Number(b.maxSalary) >= Number(b.minSalary))) {
    fail(400, 'The salary range needs a minimum above zero and a maximum that is not lower.');
  }
  return { title: text(b.title), deptId: idOf(b.deptId, 'department'),
           minSalary: Number(b.minSalary), maxSalary: Number(b.maxSalary) };
}

api.post('/positions', h(async (req) => {
  await req.db.execute(
    'INSERT INTO position (title, dept_id, min_salary, max_salary) VALUES (:title, :deptId, :minSalary, :maxSalary)',
    positionBinds(req.body));
  return { ok: true };
}));

api.put('/positions/:id', h(async (req) => {
  await req.db.execute(
    `UPDATE position SET title = :title, dept_id = :deptId, min_salary = :minSalary, max_salary = :maxSalary
     WHERE position_id = :id`, { ...positionBinds(req.body), id: idOf(req.params.id) });
  return { ok: true };
}));

api.delete('/positions/:id', h(async (req) => {
  await req.db.execute('DELETE FROM position WHERE position_id = :id', { id: idOf(req.params.id) });
  return { ok: true };
}));

// Oracle logins
api.get('/access', h(async (req) => {
  const rows = await req.db.rows('SELECT * FROM v_logins ORDER BY full_name');
  return rows.map((r) => ({ ...r, accessLevel: r.accessLevel ? r.accessLevel.slice(1) : null }));
}));

api.post('/access/:empId/login', h(async (req) => {
  const out = await req.db.call('BEGIN pkg_access.create_login(:empId, :lvl, :password, :username); END;',
    { empId: idOf(req.params.empId), lvl: text(req.body.level), password: req.body.password ?? '' },
    { username: 'string' });
  return { username: out.username };
}));

api.post('/access/:empId/level', h(async (req) => {
  await req.db.call('BEGIN pkg_access.set_level(:empId, :lvl); END;',
    { empId: idOf(req.params.empId), lvl: text(req.body.level) });
  return { ok: true };
}));

api.post('/access/:empId/lock', h(async (req) => {
  await req.db.call('BEGIN pkg_access.set_locked(:empId, :locked); END;',
    { empId: idOf(req.params.empId), locked: req.body.locked ? 1 : 0 });
  return { ok: true };
}));

api.post('/access/:empId/password', h(async (req) => {
  await req.db.call('BEGIN pkg_access.reset_password(:empId, :password); END;',
    { empId: idOf(req.params.empId), password: req.body.password ?? '' });
  return { ok: true };
}));

// ------------------------------------------------------------------ the Oracle session itself

api.get('/session', h(async (req) => {
  const { db, user } = req;
  const [info, grants] = await Promise.all([
    db.row(
      `SELECT SYS_CONTEXT('USERENV', 'SESSION_USER')   AS login,
              SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') AS current_schema,
              SYS_CONTEXT('USERENV', 'CON_NAME')       AS container,
              SYS_CONTEXT('USERENV', 'SERVICE_NAME')   AS service,
              SYS_CONTEXT('USERENV', 'SERVER_HOST')    AS host,
              SYS_CONTEXT('USERENV', 'SID')            AS sid,
              (SELECT version_full FROM product_component_version WHERE ROWNUM = 1) AS version
       FROM dual`),
    db.rows(
      `SELECT table_name AS object_name,
              LISTAGG(DISTINCT privilege, ', ') WITHIN GROUP (ORDER BY privilege) AS privileges
       FROM role_tab_privs
       WHERE owner = 'HRPAY'
       GROUP BY table_name ORDER BY table_name`),
  ]);
  return { ...info, level: user.level, roles: user.roles, grants };
}));

const PROBES = [
  { label: 'Read the employee directory', note: 'V_EMPLOYEE_DIRECTORY has no salary column',
    sql: 'SELECT COUNT(*) FROM v_employee_directory' },
  { label: 'Read my own record, salary included', note: 'V_MY_PROFILE returns one row: me',
    sql: 'SELECT basic_salary FROM v_my_profile' },
  { label: 'Read the salary of every employee', note: 'the EMPLOYEE table itself',
    sql: 'SELECT basic_salary FROM employee FETCH FIRST 1 ROWS ONLY' },
  { label: 'Read the monthly salary sheet', note: 'V_SALARY_SHEET',
    sql: 'SELECT net_pay FROM v_salary_sheet FETCH FIRST 1 ROWS ONLY' },
  { label: 'Read the attendance of my team', note: 'V_TEAM_ATTENDANCE',
    sql: 'SELECT COUNT(*) FROM v_team_attendance' },
  { label: 'Read the attendance of the whole company', note: 'V_ATTENDANCE_ALL',
    sql: 'SELECT COUNT(*) FROM v_attendance_all' },
  { label: 'Run the payroll procedure', note: 'EXECUTE on PKG_PAYROLL',
    sql: 'BEGIN IF 1 = 0 THEN pkg_payroll.finalize_payroll(SYSDATE); END IF; END;' },
  { label: 'Change a net pay directly in the table', note: 'UPDATE on PAYROLL is granted to nobody',
    sql: 'UPDATE payroll SET net_pay = net_pay WHERE 1 = 0' },
];

// Asks Oracle the same eight questions for whoever is signed in.
api.post('/session/probe', h(async (req) => {
  const results = [];
  for (const probe of PROBES) {
    try {
      await req.db.execute(probe.sql, {}, { autoCommit: false });
      results.push({ ...probe, allowed: true, error: null });
    } catch (err) {
      const line = String(err.message).split('\n').find((l) => /^(ORA|PLS)-\d+/.test(l.trim())) ?? String(err.message);
      const pls = String(err.message).match(/PLS-\d+: [^\n]+/);
      results.push({ ...probe, allowed: false, error: (pls ? pls[0] : line).trim().replace(/\s+Help: .*$/, '') });
    }
  }
  return results;
}));
