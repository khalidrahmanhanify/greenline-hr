PROMPT == 03  Views ==

-- ---------------------------------------------------------------------
--  EMPLOYEES
-- ---------------------------------------------------------------------

-- The directory everybody may read: no salary, no bank account, no private data.
CREATE OR REPLACE VIEW v_employee_directory AS
SELECT e.emp_id,
       e.first_name,
       e.last_name,
       e.first_name || ' ' || e.last_name AS full_name,
       e.email,
       e.phone,
       e.gender,
       e.hire_date,
       e.status,
       e.dept_id,
       d.dept_name,
       d.location,
       e.position_id,
       p.title                            AS position_title,
       e.manager_id,
       TRIM(m.first_name || ' ' || m.last_name) AS manager_name   -- TRIM gives NULL when there is no manager
FROM   employee   e
JOIN   department d ON d.dept_id = e.dept_id
JOIN   position   p ON p.position_id = e.position_id
LEFT   JOIN employee m ON m.emp_id = e.manager_id;

-- The complete record, salary included. Granted to HR only.
CREATE OR REPLACE VIEW v_employee_full AS
SELECT v.emp_id, v.first_name, v.last_name, v.full_name, v.email, v.phone, v.gender,
       v.hire_date, v.status, v.dept_id, v.dept_name, v.location,
       v.position_id, v.position_title, v.manager_id, v.manager_name,
       e.birth_date,
       e.address,
       e.basic_salary,
       e.bank_account,
       e.db_username
FROM   v_employee_directory v
JOIN   employee e ON e.emp_id = v.emp_id;

-- The complete record of the person who is logged in, and nobody else.
CREATE OR REPLACE VIEW v_my_profile AS
SELECT *
FROM   v_employee_full
WHERE  db_username = SYS_CONTEXT('USERENV', 'SESSION_USER');

-- The people who report to the person who is logged in.
CREATE OR REPLACE VIEW v_my_team AS
SELECT *
FROM   v_employee_directory
WHERE  manager_id = (SELECT pkg_security.my_emp_id FROM dual)
AND    status = 'ACTIVE';

CREATE OR REPLACE VIEW v_dept_headcount AS
SELECT d.dept_id,
       d.dept_name,
       d.location,
       d.manager_id,
       TRIM(m.first_name || ' ' || m.last_name) AS manager_name,
       (SELECT COUNT(*) FROM employee e WHERE e.dept_id = d.dept_id AND e.status = 'ACTIVE') AS headcount
FROM   department d
LEFT   JOIN employee m ON m.emp_id = d.manager_id;

-- ---------------------------------------------------------------------
--  ATTENDANCE   all (HR)  ->  team (manager)  ->  my (everybody)
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_attendance_all AS
SELECT a.att_id, a.emp_id, e.first_name || ' ' || e.last_name AS full_name,
       e.gender, e.dept_id, d.dept_name, e.manager_id,
       a.work_date, a.check_in, a.check_out, a.status, a.hours_worked, a.note
FROM   attendance a
JOIN   employee   e ON e.emp_id = a.emp_id
JOIN   department d ON d.dept_id = e.dept_id;

CREATE OR REPLACE VIEW v_team_attendance AS
SELECT *
FROM   v_attendance_all
WHERE  manager_id = (SELECT pkg_security.my_emp_id FROM dual)
OR     emp_id     = (SELECT pkg_security.my_emp_id FROM dual);

CREATE OR REPLACE VIEW v_my_attendance AS
SELECT *
FROM   v_attendance_all
WHERE  emp_id = (SELECT pkg_security.my_emp_id FROM dual);

-- ---------------------------------------------------------------------
--  LEAVE   all (HR)  ->  team (manager)  ->  my (everybody)
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_leave_all AS
SELECT l.leave_id, l.emp_id, e.first_name || ' ' || e.last_name AS full_name,
       e.gender, e.dept_id, d.dept_name, p.title AS position_title, e.manager_id,
       l.leave_type, l.start_date, l.end_date, l.days, l.reason, l.status,
       l.requested_at, l.decided_by,
       TRIM(b.first_name || ' ' || b.last_name) AS decided_by_name,
       l.decided_at, l.decision_note
FROM   leave_request l
JOIN   employee   e ON e.emp_id = l.emp_id
JOIN   department d ON d.dept_id = e.dept_id
JOIN   position   p ON p.position_id = e.position_id
LEFT   JOIN employee b ON b.emp_id = l.decided_by;

CREATE OR REPLACE VIEW v_team_leave AS
SELECT *
FROM   v_leave_all
WHERE  manager_id = (SELECT pkg_security.my_emp_id FROM dual)
OR     emp_id     = (SELECT pkg_security.my_emp_id FROM dual);

CREATE OR REPLACE VIEW v_my_leave AS
SELECT *
FROM   v_leave_all
WHERE  emp_id = (SELECT pkg_security.my_emp_id FROM dual);

-- What is left of each kind of leave in the current calendar year.
CREATE OR REPLACE VIEW v_leave_balance AS
SELECT e.emp_id,
       e.manager_id,
       t.leave_type,
       t.sort_order,
       t.entitlement,
       NVL(u.used_days, 0)    AS used_days,
       NVL(u.pending_days, 0) AS pending_days,
       CASE WHEN t.entitlement IS NOT NULL
            THEN t.entitlement - NVL(u.used_days, 0)
       END                    AS remaining_days
FROM   employee e
CROSS  JOIN (SELECT 'ANNUAL' AS leave_type, 1 AS sort_order, pkg_leave.entitlement('ANNUAL') AS entitlement FROM dual UNION ALL
             SELECT 'SICK',   2, pkg_leave.entitlement('SICK')   FROM dual UNION ALL
             SELECT 'URGENT', 3, pkg_leave.entitlement('URGENT') FROM dual UNION ALL
             SELECT 'UNPAID', 4, pkg_leave.entitlement('UNPAID') FROM dual) t
LEFT   JOIN (SELECT emp_id, leave_type,
                    SUM(CASE WHEN status = 'APPROVED' THEN days END) AS used_days,
                    SUM(CASE WHEN status = 'PENDING'  THEN days END) AS pending_days
             FROM   leave_request
             WHERE  start_date >= TRUNC(SYSDATE, 'YYYY')
             AND    start_date <  ADD_MONTHS(TRUNC(SYSDATE, 'YYYY'), 12)
             GROUP  BY emp_id, leave_type) u
       ON u.emp_id = e.emp_id AND u.leave_type = t.leave_type;

CREATE OR REPLACE VIEW v_team_leave_balance AS
SELECT *
FROM   v_leave_balance
WHERE  manager_id = (SELECT pkg_security.my_emp_id FROM dual)
OR     emp_id     = (SELECT pkg_security.my_emp_id FROM dual);

CREATE OR REPLACE VIEW v_my_leave_balance AS
SELECT *
FROM   v_leave_balance
WHERE  emp_id = (SELECT pkg_security.my_emp_id FROM dual);

-- Who is away: names and dates only, not the kind of leave or the reason.
CREATE OR REPLACE VIEW v_who_is_out AS
SELECT l.leave_id, l.emp_id, e.first_name || ' ' || e.last_name AS full_name,
       e.gender, d.dept_name, p.title AS position_title,
       l.start_date, l.end_date, l.days
FROM   leave_request l
JOIN   employee   e ON e.emp_id = l.emp_id
JOIN   department d ON d.dept_id = e.dept_id
JOIN   position   p ON p.position_id = e.position_id
WHERE  l.status = 'APPROVED'
AND    l.end_date >= TRUNC(SYSDATE) - 31;

-- ---------------------------------------------------------------------
--  PAY   all (HR)  ->  my (everybody, finalized months only)
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_salary_sheet AS
SELECT p.payroll_id, p.emp_id, e.first_name || ' ' || e.last_name AS full_name,
       e.gender, e.dept_id, d.dept_name, s.title AS position_title, e.bank_account,
       p.pay_month, p.working_days, p.days_present, p.days_paid_leave, p.days_unpaid_leave,
       p.days_absent, p.days_not_employed, p.late_count,
       p.basic_salary, p.total_allowances, p.gross_pay,
       p.absence_deduction, p.income_tax, p.other_deductions, p.total_deductions, p.net_pay,
       p.status, p.generated_at, p.generated_by, p.finalized_at
FROM   payroll    p
JOIN   employee   e ON e.emp_id = p.emp_id
JOIN   department d ON d.dept_id = e.dept_id
JOIN   position   s ON s.position_id = e.position_id;

CREATE OR REPLACE VIEW v_my_payslips AS
SELECT *
FROM   v_salary_sheet
WHERE  emp_id = (SELECT pkg_security.my_emp_id FROM dual)
AND    status = 'FINAL';

CREATE OR REPLACE VIEW v_my_allowances AS
SELECT *
FROM   allowance
WHERE  emp_id = (SELECT pkg_security.my_emp_id FROM dual);

CREATE OR REPLACE VIEW v_my_deductions AS
SELECT *
FROM   deduction
WHERE  emp_id = (SELECT pkg_security.my_emp_id FROM dual);

-- One line per month for the payroll overview and the reports.
CREATE OR REPLACE VIEW v_payroll_monthly AS
SELECT pay_month,
       MIN(status)            AS status,          -- DRAFT sorts before FINAL
       COUNT(*)               AS emp_count,
       SUM(basic_salary)      AS total_basic,
       SUM(total_allowances)  AS total_allowances,
       SUM(gross_pay)         AS total_gross,
       SUM(absence_deduction) AS total_absence,
       SUM(income_tax)        AS total_tax,
       SUM(other_deductions)  AS total_other,
       SUM(net_pay)           AS total_net,
       MAX(generated_at)      AS generated_at,
       MAX(finalized_at)      AS finalized_at
FROM   payroll
GROUP  BY pay_month;

-- ---------------------------------------------------------------------
--  LOGINS   HR sees which Oracle account belongs to whom
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_logins AS
SELECT e.emp_id,
       e.first_name || ' ' || e.last_name AS full_name,
       e.gender,
       d.dept_name,
       p.title AS position_title,
       e.status AS emp_status,
       e.db_username,
       u.account_status,
       u.created,
       u.last_login,
       (SELECT MAX(CASE r.granted_role
                     WHEN 'HR_ADMIN_ROLE'    THEN '3ADMIN'
                     WHEN 'HR_MANAGER_ROLE'  THEN '2MANAGER'
                     WHEN 'HR_EMPLOYEE_ROLE' THEN '1EMPLOYEE'
                   END)
        FROM   dba_role_privs r
        WHERE  r.grantee = e.db_username) AS access_level
FROM   employee   e
JOIN   department d ON d.dept_id = e.dept_id
JOIN   position   p ON p.position_id = e.position_id
LEFT   JOIN dba_users u ON u.username = e.db_username;
