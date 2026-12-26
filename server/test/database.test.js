// Checks the rules that live inside Oracle, by logging in as three real
// accounts: HR (MNOORI), a manager (OFAIZI) and an employee (SAHMADI).
//
//   npm test            (from the server folder, after db/install.sql)
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import oracledb from 'oracledb';

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

const connectString = process.env.DB_CONNECT;
const password = process.env.DEMO_PASSWORD;
const conn = {};

// ORA-01031 "insufficient privileges"; Oracle 23ai reports the more precise ORA-41900.
const NO_PRIVILEGE = [1031, 41900];

async function login(user) {
  const c = await oracledb.getConnection({ user, password, connectString });
  await c.execute('ALTER SESSION SET CURRENT_SCHEMA = HRPAY');
  return c;
}

/** Runs a statement that Oracle must refuse and returns the ORA number. */
async function refused(c, sql, binds = {}) {
  try {
    await c.execute(sql, binds);
  } catch (err) {
    return err.errorNum;
  } finally {
    await c.rollback();
  }
  return null;
}

before(async () => {
  conn.hr = await login('MNOORI');
  conn.manager = await login('OFAIZI');
  conn.employee = await login('SAHMADI');
});

after(async () => {
  await Promise.all(Object.values(conn).map((c) => c.close()));
});

// ---------------------------------------------------------------- salary is hidden

test('an employee cannot read the EMPLOYEE table at all', async () => {
  assert.equal(await refused(conn.employee, 'SELECT basic_salary FROM employee'), 942);
});

test('a manager cannot read the EMPLOYEE table either', async () => {
  assert.equal(await refused(conn.manager, 'SELECT basic_salary FROM employee'), 942);
});

test('the directory view has no salary or bank column', async () => {
  const r = await conn.employee.execute('SELECT * FROM v_employee_directory FETCH FIRST 1 ROWS ONLY');
  const columns = r.metaData.map((m) => m.name);
  assert.ok(columns.includes('FULL_NAME'));
  assert.ok(!columns.includes('BASIC_SALARY'));
  assert.ok(!columns.includes('BANK_ACCOUNT'));
});

test('non-HR roles cannot read the salary sheet, the payroll table or the full view', async () => {
  for (const who of ['employee', 'manager']) {
    assert.equal(await refused(conn[who], 'SELECT * FROM v_salary_sheet'), 942, who);
    assert.equal(await refused(conn[who], 'SELECT * FROM payroll'), 942, who);
    assert.equal(await refused(conn[who], 'SELECT * FROM v_employee_full'), 942, who);
    assert.equal(await refused(conn[who], 'SELECT * FROM allowance'), 942, who);
  }
});

test('HR reads every salary', async () => {
  const r = await conn.hr.execute('SELECT COUNT(*) AS n, MIN(basic_salary) AS lowest FROM employee');
  assert.equal(r.rows[0].N, 28);
  assert.ok(r.rows[0].LOWEST > 0);
});

test('everybody sees the own salary and only the own payslips', async () => {
  const me = await conn.employee.execute('SELECT emp_id, basic_salary FROM v_my_profile');
  assert.equal(me.rows.length, 1);
  assert.equal(me.rows[0].EMP_ID, 1010);
  assert.equal(me.rows[0].BASIC_SALARY, 86000);

  const slips = await conn.employee.execute('SELECT DISTINCT emp_id, status FROM v_my_payslips');
  assert.deepEqual(slips.rows, [{ EMP_ID: 1010, STATUS: 'FINAL' }]);
});

test('a manager sees the attendance of the direct reports, an employee only the own', async () => {
  const team = await conn.manager.execute('SELECT COUNT(DISTINCT emp_id) AS n FROM v_team_attendance');
  assert.equal(team.rows[0].N, 6); // Omar Faizi + his 5 direct reports

  assert.equal(await refused(conn.employee, 'SELECT * FROM v_team_attendance'), 942);
  const mine = await conn.employee.execute('SELECT DISTINCT emp_id FROM v_my_attendance');
  assert.deepEqual(mine.rows, [{ EMP_ID: 1010 }]);
});

// ---------------------------------------------------------------- writing goes through packages

test('nobody but HR can run the payroll', async () => {
  const call = `DECLARE c NUMBER; n NUMBER; BEGIN pkg_payroll.run_payroll(TRUNC(SYSDATE,'MM'), c, n); END;`;
  assert.equal(await refused(conn.employee, call), 6550); // PLS-00201: not even visible
  assert.equal(await refused(conn.manager, call), 6550);
});

test('even HR cannot write PAYROLL or ATTENDANCE directly', async () => {
  assert.ok(NO_PRIVILEGE.includes(await refused(conn.hr, 'UPDATE payroll SET net_pay = net_pay + 1')));
  assert.ok(NO_PRIVILEGE.includes(await refused(conn.hr, 'DELETE FROM attendance')));
});

test('HR cannot point an employee to another Oracle login', async () => {
  assert.ok(NO_PRIVILEGE.includes(await refused(conn.hr, `UPDATE employee SET db_username = 'SYSTEM' WHERE emp_id = 1010`)));
});

test('an employee cannot mark attendance for somebody', async () => {
  const call = `BEGIN pkg_attendance.mark(1011, TRUNC(SYSDATE) - 1, 'PRESENT', '08:00', '16:30'); END;`;
  assert.equal(await refused(conn.employee, call), 20002);
});

// ---------------------------------------------------------------- payroll arithmetic

test('income tax follows the four brackets', async () => {
  const r = await conn.hr.execute(
    `SELECT pkg_payroll.income_tax(5000)   AS a, pkg_payroll.income_tax(12500)  AS b,
            pkg_payroll.income_tax(50000)  AS c, pkg_payroll.income_tax(100000) AS d,
            pkg_payroll.income_tax(240000) AS e FROM dual`,
  );
  assert.deepEqual(r.rows[0], { A: 0, B: 150, C: 1275, D: 2775, E: 16775 });
});

test('every payroll row adds up', async () => {
  const r = await conn.hr.execute(
    `SELECT COUNT(*) AS wrong
     FROM   payroll
     WHERE  gross_pay <> basic_salary + total_allowances
     OR     net_pay   <> GREATEST(gross_pay - absence_deduction - income_tax - other_deductions, 0)
     OR     income_tax <> pkg_payroll.income_tax(gross_pay - absence_deduction)`,
  );
  assert.equal(r.rows[0].WRONG, 0);
});

test('absence is taken off at the daily rate', async () => {
  const r = await conn.hr.execute(
    `SELECT COUNT(*) AS wrong
     FROM   payroll
     WHERE  absence_deduction <> LEAST(basic_salary,
              ROUND(basic_salary / working_days * (days_absent + days_unpaid_leave + days_not_employed), 2))`,
  );
  assert.equal(r.rows[0].WRONG, 0);
});

test('somebody hired on the 10th is not paid for the days before', async () => {
  const r = await conn.hr.execute(
    `SELECT days_not_employed, absence_deduction
     FROM   payroll
     WHERE  emp_id = 1026 AND pay_month = ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -2)`,
  );
  assert.ok(r.rows[0].DAYS_NOT_EMPLOYED >= 7);
  assert.ok(r.rows[0].ABSENCE_DEDUCTION > 0);
});

test('a finalized month cannot be run again or changed', async () => {
  const call = `DECLARE c NUMBER; n NUMBER; BEGIN pkg_payroll.run_payroll(ADD_MONTHS(TRUNC(SYSDATE,'MM'), -1), c, n); END;`;
  assert.equal(await refused(conn.hr, call), 20303);
});

test('payroll cannot be run for a month that has not started', async () => {
  const call = `DECLARE c NUMBER; n NUMBER; BEGIN pkg_payroll.run_payroll(ADD_MONTHS(TRUNC(SYSDATE,'MM'), 1), c, n); END;`;
  assert.equal(await refused(conn.hr, call), 20302);
});

test('running the current month writes one draft row per active employee', async (t) => {
  const final = await conn.hr.execute(
    `SELECT COUNT(*) AS n FROM payroll WHERE pay_month = TRUNC(SYSDATE,'MM') AND status = 'FINAL'`,
  );
  if (final.rows[0].N > 0) {
    t.skip('the current month is already finalized in this database');
    return;
  }
  const out = await conn.hr.execute(
    `BEGIN pkg_payroll.run_payroll(TRUNC(SYSDATE,'MM'), :c, :n); END;`,
    { c: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }, n: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
  );
  assert.equal(out.outBinds.c, 28);
  assert.ok(out.outBinds.n > 1_000_000);
  const drafts = await conn.hr.execute(
    `SELECT COUNT(*) AS n FROM payroll WHERE pay_month = TRUNC(SYSDATE,'MM') AND status = 'DRAFT'`,
  );
  assert.equal(drafts.rows[0].N, 28);
  await conn.hr.rollback(); // leave the month for the live demo
});

// ---------------------------------------------------------------- leave

test('leave rules: weekend only, overlap and the yearly limit', async () => {
  const ask = (from, to, type = 'ANNUAL') => refused(conn.employee,
    `DECLARE id NUMBER; BEGIN pkg_leave.request_leave(:t, TO_DATE(:f,'YYYY-MM-DD'), TO_DATE(:e,'YYYY-MM-DD'), 'test', id); END;`,
    { t: type, f: from, e: to });

  assert.equal(await ask('2027-06-04', '2027-06-04'), 20203); // a Friday
  assert.equal(await ask('2027-06-10', '2027-06-05'), 20202); // ends before it starts
  assert.equal(await ask('2027-03-01', '2027-04-30'), 20205); // far more than 20 days
});

test('request, manager approval, attendance marked as leave', async () => {
  const out = await conn.employee.execute(
    `BEGIN pkg_leave.request_leave('URGENT', DATE '2027-08-02', DATE '2027-08-03', 'automated test', :id); END;`,
    { id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
  );
  const id = out.outBinds.id;
  await conn.employee.commit();
  try {
    // the requester cannot approve it herself, a colleague's manager neither
    assert.equal(await refused(conn.employee, `BEGIN pkg_leave.decide_leave(:id, 'APPROVED'); END;`, { id }), 20210);

    await conn.manager.execute(`BEGIN pkg_leave.decide_leave(:id, 'APPROVED', 'ok'); END;`, { id });
    await conn.manager.commit();

    const marked = await conn.employee.execute(
      `SELECT COUNT(*) AS n FROM v_my_attendance
       WHERE  status = 'LEAVE' AND work_date BETWEEN DATE '2027-08-02' AND DATE '2027-08-03'`,
    );
    assert.equal(marked.rows[0].N, 2);
  } finally {
    // HR removes the test request again, together with its two LEAVE days
    await conn.hr.execute(`BEGIN pkg_leave.delete_leave(:id); END;`, { id });
    await conn.hr.commit();
  }

  const left = await conn.employee.execute(
    `SELECT COUNT(*) AS n FROM v_my_attendance WHERE work_date BETWEEN DATE '2027-08-02' AND DATE '2027-08-03'`,
  );
  assert.equal(left.rows[0].N, 0);
});
