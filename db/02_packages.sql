PROMPT == 02  PL/SQL packages ==

-- =====================================================================
--  PKG_SECURITY  -  who is the person behind the current Oracle session
-- =====================================================================
CREATE OR REPLACE PACKAGE pkg_security AUTHID DEFINER AS
  FUNCTION my_emp_id      RETURN NUMBER;                    -- NULL when the login is not an employee
  FUNCTION current_emp_id RETURN NUMBER;                    -- same, but raises ORA-20001
  FUNCTION is_hr          RETURN NUMBER;                    -- 1 / 0
  FUNCTION is_manager_of (p_emp_id IN NUMBER) RETURN NUMBER; -- 1 / 0
  PROCEDURE assert_hr;
END pkg_security;
/

CREATE OR REPLACE PACKAGE BODY pkg_security AS

  FUNCTION session_login RETURN VARCHAR2 IS
  BEGIN
    RETURN SYS_CONTEXT('USERENV', 'SESSION_USER');
  END session_login;

  FUNCTION my_emp_id RETURN NUMBER IS
    v_emp_id employee.emp_id%TYPE;
  BEGIN
    SELECT emp_id INTO v_emp_id
    FROM   employee
    WHERE  db_username = SYS_CONTEXT('USERENV', 'SESSION_USER');
    RETURN v_emp_id;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN RETURN NULL;
  END my_emp_id;

  FUNCTION current_emp_id RETURN NUMBER IS
    v_emp_id employee.emp_id%TYPE := my_emp_id;
  BEGIN
    IF v_emp_id IS NULL THEN
      raise_application_error(-20001, 'The login ' || session_login || ' is not linked to an employee.');
    END IF;
    RETURN v_emp_id;
  END current_emp_id;

  FUNCTION is_hr RETURN NUMBER IS
    v_login VARCHAR2(128) := session_login;
    v_count PLS_INTEGER;
  BEGIN
    IF v_login = 'SYS' THEN                -- the installer
      RETURN 1;
    END IF;
    SELECT COUNT(*) INTO v_count
    FROM   dba_role_privs
    WHERE  grantee = v_login AND granted_role = 'HR_ADMIN_ROLE';
    RETURN CASE WHEN v_count > 0 THEN 1 ELSE 0 END;
  END is_hr;

  FUNCTION is_manager_of (p_emp_id IN NUMBER) RETURN NUMBER IS
    v_count PLS_INTEGER;
  BEGIN
    SELECT COUNT(*) INTO v_count
    FROM   employee
    WHERE  emp_id = p_emp_id AND manager_id = my_emp_id;
    RETURN CASE WHEN v_count > 0 THEN 1 ELSE 0 END;
  END is_manager_of;

  PROCEDURE assert_hr IS
  BEGIN
    IF is_hr = 0 THEN
      raise_application_error(-20002, 'Only HR can do this.');
    END IF;
  END assert_hr;

END pkg_security;
/

-- =====================================================================
--  PKG_ATTENDANCE  -  clock in / clock out and HR corrections
-- =====================================================================
CREATE OR REPLACE PACKAGE pkg_attendance AUTHID DEFINER AS
  c_weekend_day   CONSTANT VARCHAR2(3) := 'FRI';   -- the weekly day off
  c_start_minutes CONSTANT PLS_INTEGER := 8 * 60;  -- the work day starts at 08:00
  c_grace_minutes CONSTANT PLS_INTEGER := 15;      -- later than 08:15 counts as LATE

  FUNCTION is_working_day (p_date IN DATE) RETURN NUMBER DETERMINISTIC;
  FUNCTION working_days   (p_from IN DATE, p_to IN DATE) RETURN NUMBER DETERMINISTIC;

  PROCEDURE check_in;      -- for the person who is logged in
  PROCEDURE check_out;

  -- HR only: set or correct one day of one employee. Times are 'HH24:MI'.
  PROCEDURE mark (p_emp_id    IN NUMBER,
                  p_work_date IN DATE,
                  p_status    IN VARCHAR2,
                  p_check_in  IN VARCHAR2 DEFAULT NULL,
                  p_check_out IN VARCHAR2 DEFAULT NULL,
                  p_note      IN VARCHAR2 DEFAULT NULL);
  PROCEDURE clear_mark (p_emp_id IN NUMBER, p_work_date IN DATE);
END pkg_attendance;
/

CREATE OR REPLACE PACKAGE BODY pkg_attendance AS

  FUNCTION is_working_day (p_date IN DATE) RETURN NUMBER DETERMINISTIC IS
  BEGIN
    RETURN CASE
             WHEN TO_CHAR(p_date, 'DY', 'NLS_DATE_LANGUAGE=ENGLISH') = c_weekend_day THEN 0
             ELSE 1
           END;
  END is_working_day;

  FUNCTION working_days (p_from IN DATE, p_to IN DATE) RETURN NUMBER DETERMINISTIC IS
    v_day   DATE := TRUNC(p_from);
    v_count PLS_INTEGER := 0;
  BEGIN
    WHILE v_day <= TRUNC(p_to) LOOP
      v_count := v_count + is_working_day(v_day);
      v_day   := v_day + 1;
    END LOOP;
    RETURN v_count;
  END working_days;

  PROCEDURE check_in IS
    v_emp_id employee.emp_id%TYPE := pkg_security.current_emp_id;
    v_now    DATE := SYSDATE;
    v_status attendance.status%TYPE;
  BEGIN
    v_status := CASE
                  WHEN v_now > TRUNC(v_now) + (c_start_minutes + c_grace_minutes) / 1440 THEN 'LATE'
                  ELSE 'PRESENT'
                END;
    INSERT INTO attendance (emp_id, work_date, check_in, status)
    VALUES (v_emp_id, TRUNC(v_now), v_now, v_status);
  EXCEPTION
    WHEN DUP_VAL_ON_INDEX THEN
      raise_application_error(-20101, 'There is already an attendance record for you today.');
  END check_in;

  PROCEDURE check_out IS
    v_emp_id employee.emp_id%TYPE := pkg_security.current_emp_id;
  BEGIN
    UPDATE attendance
    SET    check_out = SYSDATE
    WHERE  emp_id = v_emp_id
    AND    work_date = TRUNC(SYSDATE)
    AND    check_in IS NOT NULL
    AND    check_out IS NULL;

    IF SQL%ROWCOUNT = 0 THEN
      raise_application_error(-20102, 'Clock in first. If you already clocked out, today is closed.');
    END IF;
  END check_out;

  PROCEDURE mark (p_emp_id    IN NUMBER,
                  p_work_date IN DATE,
                  p_status    IN VARCHAR2,
                  p_check_in  IN VARCHAR2 DEFAULT NULL,
                  p_check_out IN VARCHAR2 DEFAULT NULL,
                  p_note      IN VARCHAR2 DEFAULT NULL) IS
    v_day DATE := TRUNC(p_work_date);
    v_in  DATE;
    v_out DATE;

    FUNCTION at_time (p_time IN VARCHAR2) RETURN DATE IS
    BEGIN
      IF p_time IS NULL THEN
        RETURN NULL;
      END IF;
      RETURN TO_DATE(TO_CHAR(v_day, 'YYYY-MM-DD') || ' ' || p_time, 'YYYY-MM-DD HH24:MI');
    EXCEPTION
      WHEN OTHERS THEN
        raise_application_error(-20104, 'Times must look like 08:05.');
    END at_time;
  BEGIN
    pkg_security.assert_hr;

    IF v_day > TRUNC(SYSDATE) THEN
      raise_application_error(-20103, 'Attendance cannot be marked for a future day.');
    END IF;

    IF p_status IN ('PRESENT', 'LATE', 'HALF_DAY') THEN
      v_in  := at_time(p_check_in);
      v_out := at_time(p_check_out);
    END IF;

    MERGE INTO attendance a
    USING (SELECT p_emp_id AS emp_id, v_day AS work_date FROM dual) s
    ON    (a.emp_id = s.emp_id AND a.work_date = s.work_date)
    WHEN MATCHED THEN
      UPDATE SET a.status = p_status, a.check_in = v_in, a.check_out = v_out, a.note = p_note
    WHEN NOT MATCHED THEN
      INSERT (emp_id, work_date, check_in, check_out, status, note)
      VALUES (p_emp_id, v_day, v_in, v_out, p_status, p_note);
  END mark;

  PROCEDURE clear_mark (p_emp_id IN NUMBER, p_work_date IN DATE) IS
  BEGIN
    pkg_security.assert_hr;
    DELETE FROM attendance WHERE emp_id = p_emp_id AND work_date = TRUNC(p_work_date);
  END clear_mark;

END pkg_attendance;
/

-- =====================================================================
--  PKG_LEAVE  -  requesting and approving leave
-- =====================================================================
CREATE OR REPLACE PACKAGE pkg_leave AUTHID DEFINER AS
  -- Days a person may take per calendar year. UNPAID has no limit (NULL).
  FUNCTION entitlement (p_leave_type IN VARCHAR2) RETURN NUMBER DETERMINISTIC;

  -- Days already taken (APPROVED) or still waiting (PENDING) in a year.
  FUNCTION days_committed (p_emp_id IN NUMBER, p_leave_type IN VARCHAR2, p_year IN NUMBER) RETURN NUMBER;

  PROCEDURE request_leave (p_leave_type IN  VARCHAR2,
                           p_start_date IN  DATE,
                           p_end_date   IN  DATE,
                           p_reason     IN  VARCHAR2,
                           p_leave_id   OUT NUMBER);

  PROCEDURE cancel_leave (p_leave_id IN NUMBER);

  -- The manager of the requester, or HR. p_decision is APPROVED or REJECTED.
  PROCEDURE decide_leave (p_leave_id IN NUMBER,
                          p_decision IN VARCHAR2,
                          p_note     IN VARCHAR2 DEFAULT NULL);

  -- Writes the approved days into ATTENDANCE as LEAVE.
  PROCEDURE apply_to_attendance (p_leave_id IN NUMBER);

  -- HR only: removes a request that was entered by mistake, with its LEAVE days.
  PROCEDURE delete_leave (p_leave_id IN NUMBER);
END pkg_leave;
/

CREATE OR REPLACE PACKAGE BODY pkg_leave AS

  FUNCTION entitlement (p_leave_type IN VARCHAR2) RETURN NUMBER DETERMINISTIC IS
  BEGIN
    RETURN CASE p_leave_type
             WHEN 'ANNUAL' THEN 20
             WHEN 'SICK'   THEN 20
             WHEN 'URGENT' THEN 10
             ELSE NULL
           END;
  END entitlement;

  FUNCTION days_committed (p_emp_id IN NUMBER, p_leave_type IN VARCHAR2, p_year IN NUMBER) RETURN NUMBER IS
    v_days NUMBER;
  BEGIN
    SELECT NVL(SUM(days), 0) INTO v_days
    FROM   leave_request
    WHERE  emp_id = p_emp_id
    AND    leave_type = p_leave_type
    AND    status IN ('APPROVED', 'PENDING')
    AND    EXTRACT(YEAR FROM start_date) = p_year;
    RETURN v_days;
  END days_committed;

  PROCEDURE request_leave (p_leave_type IN  VARCHAR2,
                           p_start_date IN  DATE,
                           p_end_date   IN  DATE,
                           p_reason     IN  VARCHAR2,
                           p_leave_id   OUT NUMBER) IS
    v_emp_id  employee.emp_id%TYPE := pkg_security.current_emp_id;
    v_start   DATE := TRUNC(p_start_date);
    v_end     DATE := TRUNC(p_end_date);
    v_days    NUMBER;
    v_limit   NUMBER;
    v_taken   NUMBER;
    v_overlap PLS_INTEGER;
  BEGIN
    IF p_leave_type IS NULL OR p_leave_type NOT IN ('ANNUAL', 'SICK', 'URGENT', 'UNPAID') THEN
      raise_application_error(-20201, 'Choose a leave type: annual, sick, urgent or unpaid.');
    END IF;
    IF v_start IS NULL OR v_end IS NULL OR v_end < v_start THEN
      raise_application_error(-20202, 'The last day cannot be before the first day.');
    END IF;

    v_days := pkg_attendance.working_days(v_start, v_end);
    IF v_days = 0 THEN
      raise_application_error(-20203, 'Those dates fall on the weekend, so no leave is needed.');
    END IF;

    SELECT COUNT(*) INTO v_overlap
    FROM   leave_request
    WHERE  emp_id = v_emp_id
    AND    status IN ('PENDING', 'APPROVED')
    AND    start_date <= v_end
    AND    end_date   >= v_start;
    IF v_overlap > 0 THEN
      raise_application_error(-20204, 'You already have a request that covers some of these days.');
    END IF;

    v_limit := entitlement(p_leave_type);
    IF v_limit IS NOT NULL THEN
      v_taken := days_committed(v_emp_id, p_leave_type, EXTRACT(YEAR FROM v_start));
      IF v_taken + v_days > v_limit THEN
        raise_application_error(-20205,
          'Not enough ' || LOWER(p_leave_type) || ' leave: you asked for ' || v_days ||
          ' day(s) and have ' || (v_limit - v_taken) || ' left.');
      END IF;
    END IF;

    INSERT INTO leave_request (emp_id, leave_type, start_date, end_date, days, reason)
    VALUES (v_emp_id, p_leave_type, v_start, v_end, v_days, p_reason)
    RETURNING leave_id INTO p_leave_id;
  END request_leave;

  PROCEDURE cancel_leave (p_leave_id IN NUMBER) IS
    v_emp_id employee.emp_id%TYPE := pkg_security.current_emp_id;
  BEGIN
    UPDATE leave_request
    SET    status = 'CANCELLED', decided_at = SYSDATE
    WHERE  leave_id = p_leave_id AND emp_id = v_emp_id AND status = 'PENDING';

    IF SQL%ROWCOUNT = 0 THEN
      raise_application_error(-20206, 'Only your own requests that are still waiting can be cancelled.');
    END IF;
  END cancel_leave;

  PROCEDURE apply_to_attendance (p_leave_id IN NUMBER) IS
    v_req leave_request%ROWTYPE;
    v_day DATE;
  BEGIN
    SELECT * INTO v_req FROM leave_request WHERE leave_id = p_leave_id;

    v_day := v_req.start_date;
    WHILE v_day <= v_req.end_date LOOP
      IF pkg_attendance.is_working_day(v_day) = 1 THEN
        MERGE INTO attendance a
        USING (SELECT v_req.emp_id AS emp_id, v_day AS work_date FROM dual) s
        ON    (a.emp_id = s.emp_id AND a.work_date = s.work_date)
        WHEN MATCHED THEN
          UPDATE SET a.status = 'LEAVE', a.check_in = NULL, a.check_out = NULL,
                     a.note = INITCAP(v_req.leave_type) || ' leave'
          WHERE  a.status = 'ABSENT'
        WHEN NOT MATCHED THEN
          INSERT (emp_id, work_date, status, note)
          VALUES (v_req.emp_id, v_day, 'LEAVE', INITCAP(v_req.leave_type) || ' leave');
      END IF;
      v_day := v_day + 1;
    END LOOP;
  END apply_to_attendance;

  PROCEDURE decide_leave (p_leave_id IN NUMBER,
                          p_decision IN VARCHAR2,
                          p_note     IN VARCHAR2 DEFAULT NULL) IS
    v_req   leave_request%ROWTYPE;
    v_me    employee.emp_id%TYPE := pkg_security.current_emp_id;
    v_limit NUMBER;
    v_taken NUMBER;
  BEGIN
    IF p_decision IS NULL OR p_decision NOT IN ('APPROVED', 'REJECTED') THEN
      raise_application_error(-20207, 'The decision must be APPROVED or REJECTED.');
    END IF;

    BEGIN
      SELECT * INTO v_req FROM leave_request WHERE leave_id = p_leave_id FOR UPDATE;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        raise_application_error(-20208, 'That leave request does not exist.');
    END;

    IF v_req.status <> 'PENDING' THEN
      raise_application_error(-20209, 'That request was already ' || LOWER(v_req.status) || '.');
    END IF;
    IF v_req.emp_id = v_me THEN
      raise_application_error(-20210, 'You cannot decide your own request.');
    END IF;
    IF pkg_security.is_hr = 0 AND pkg_security.is_manager_of(v_req.emp_id) = 0 THEN
      raise_application_error(-20211, 'Only the manager of this person, or HR, can decide this request.');
    END IF;

    IF p_decision = 'APPROVED' THEN
      v_limit := entitlement(v_req.leave_type);
      IF v_limit IS NOT NULL THEN
        -- the request itself is PENDING, so it is already inside days_committed
        v_taken := days_committed(v_req.emp_id, v_req.leave_type, EXTRACT(YEAR FROM v_req.start_date));
        IF v_taken > v_limit THEN
          raise_application_error(-20205, 'Approving this would go over the yearly ' ||
            LOWER(v_req.leave_type) || ' leave limit of ' || v_limit || ' days.');
        END IF;
      END IF;
    END IF;

    UPDATE leave_request
    SET    status = p_decision, decided_by = v_me, decided_at = SYSDATE, decision_note = p_note
    WHERE  leave_id = p_leave_id;

    IF p_decision = 'APPROVED' THEN
      apply_to_attendance(p_leave_id);
    END IF;
  END decide_leave;

  PROCEDURE delete_leave (p_leave_id IN NUMBER) IS
    v_req leave_request%ROWTYPE;
  BEGIN
    pkg_security.assert_hr;

    BEGIN
      SELECT * INTO v_req FROM leave_request WHERE leave_id = p_leave_id FOR UPDATE;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        raise_application_error(-20208, 'That leave request does not exist.');
    END;

    IF v_req.status = 'APPROVED' THEN
      DELETE FROM attendance
      WHERE  emp_id = v_req.emp_id
      AND    work_date BETWEEN v_req.start_date AND v_req.end_date
      AND    status = 'LEAVE';
    END IF;
    DELETE FROM leave_request WHERE leave_id = p_leave_id;
  END delete_leave;

END pkg_leave;
/

-- =====================================================================
--  PKG_PAYROLL  -  the monthly payroll run
-- =====================================================================
CREATE OR REPLACE PACKAGE pkg_payroll AUTHID DEFINER AS
  -- Monthly income tax on wages:
  --     0 -   5,000   nothing
  --   5,001 -  12,500   2 % of the part above 5,000
  --  12,501 - 100,000   150 + 3 % of the part above 12,500
  --  above    100,000   2,775 + 10 % of the part above 100,000
  FUNCTION income_tax (p_taxable IN NUMBER) RETURN NUMBER DETERMINISTIC;

  -- Builds the salary sheet of one month as DRAFT rows in PAYROLL.
  -- Running it again replaces the draft. A finalized month is refused.
  PROCEDURE run_payroll (p_month     IN  DATE,
                         p_emp_count OUT NUMBER,
                         p_total_net OUT NUMBER);

  PROCEDURE finalize_payroll (p_month IN DATE);   -- DRAFT -> FINAL, payslips become visible
  PROCEDURE reopen_payroll   (p_month IN DATE);   -- FINAL -> DRAFT, for a correction
END pkg_payroll;
/

CREATE OR REPLACE PACKAGE BODY pkg_payroll AS

  FUNCTION income_tax (p_taxable IN NUMBER) RETURN NUMBER DETERMINISTIC IS
    v_tax NUMBER;
  BEGIN
    v_tax := CASE
               WHEN p_taxable IS NULL OR p_taxable <= 5000 THEN 0
               WHEN p_taxable <= 12500  THEN (p_taxable - 5000) * 0.02
               WHEN p_taxable <= 100000 THEN 150 + (p_taxable - 12500) * 0.03
               ELSE 2775 + (p_taxable - 100000) * 0.10
             END;
    RETURN ROUND(v_tax, 2);
  END income_tax;

  PROCEDURE run_payroll (p_month     IN  DATE,
                         p_emp_count OUT NUMBER,
                         p_total_net OUT NUMBER) IS
    v_month        DATE := TRUNC(p_month, 'MM');
    v_month_end    DATE := LAST_DAY(TRUNC(p_month, 'MM'));
    v_working_days PLS_INTEGER;
    v_final_rows   PLS_INTEGER;

    v_present      NUMBER;
    v_absent       NUMBER;
    v_late         NUMBER;
    v_paid_leave   NUMBER;
    v_unpaid_leave NUMBER;
    v_not_employed NUMBER;
    v_days         NUMBER;
    v_allowances   NUMBER;
    v_other_ded    NUMBER;
    v_gross        NUMBER;
    v_absence_ded  NUMBER;
    v_taxable      NUMBER;
    v_tax          NUMBER;
    v_net          NUMBER;
  BEGIN
    pkg_security.assert_hr;

    IF p_month IS NULL THEN
      raise_application_error(-20301, 'Choose the month to pay.');
    END IF;
    IF v_month > TRUNC(SYSDATE, 'MM') THEN
      raise_application_error(-20302, 'Payroll cannot be run for a month that has not started.');
    END IF;

    SELECT COUNT(*) INTO v_final_rows FROM payroll WHERE pay_month = v_month AND status = 'FINAL';
    IF v_final_rows > 0 THEN
      raise_application_error(-20303,
        TO_CHAR(v_month, 'FMMonth YYYY') || ' is already finalized. Reopen it before running it again.');
    END IF;

    DELETE FROM payroll WHERE pay_month = v_month;          -- throw the old draft away

    v_working_days := pkg_attendance.working_days(v_month, v_month_end);
    p_emp_count := 0;
    p_total_net := 0;

    FOR emp IN (SELECT emp_id, basic_salary, hire_date
                FROM   employee
                WHERE  status = 'ACTIVE' AND hire_date <= v_month_end
                ORDER  BY emp_id)
    LOOP
      -- 1. what the attendance sheet says
      SELECT NVL(SUM(CASE WHEN status IN ('PRESENT', 'LATE') THEN 1 WHEN status = 'HALF_DAY' THEN 0.5 END), 0),
             NVL(SUM(CASE WHEN status = 'ABSENT' THEN 1 WHEN status = 'HALF_DAY' THEN 0.5 END), 0),
             NVL(SUM(CASE WHEN status = 'LATE' THEN 1 END), 0)
      INTO   v_present, v_absent, v_late
      FROM   attendance
      WHERE  emp_id = emp.emp_id AND work_date BETWEEN v_month AND v_month_end;

      -- 2. approved leave that falls inside the month: paid or unpaid
      v_paid_leave   := 0;
      v_unpaid_leave := 0;
      FOR lv IN (SELECT leave_type,
                        GREATEST(start_date, v_month)   AS from_day,
                        LEAST(end_date, v_month_end)    AS to_day
                 FROM   leave_request
                 WHERE  emp_id = emp.emp_id
                 AND    status = 'APPROVED'
                 AND    start_date <= v_month_end
                 AND    end_date   >= v_month)
      LOOP
        v_days := pkg_attendance.working_days(lv.from_day, lv.to_day);
        IF lv.leave_type = 'UNPAID' THEN
          v_unpaid_leave := v_unpaid_leave + v_days;
        ELSE
          v_paid_leave := v_paid_leave + v_days;
        END IF;
      END LOOP;

      -- 3. somebody hired in the middle of the month is not paid for the days before
      v_not_employed := CASE
                          WHEN emp.hire_date > v_month THEN pkg_attendance.working_days(v_month, emp.hire_date - 1)
                          ELSE 0
                        END;

      -- 4. allowances and deductions that are running in this month
      SELECT NVL(SUM(amount), 0) INTO v_allowances
      FROM   allowance
      WHERE  emp_id = emp.emp_id
      AND    start_month <= v_month
      AND    (end_month IS NULL OR end_month >= v_month);

      SELECT NVL(SUM(amount), 0) INTO v_other_ded
      FROM   deduction
      WHERE  emp_id = emp.emp_id
      AND    start_month <= v_month
      AND    (end_month IS NULL OR end_month >= v_month);

      -- 5. the sums
      v_gross       := emp.basic_salary + v_allowances;
      v_absence_ded := ROUND(emp.basic_salary / v_working_days
                             * (v_absent + v_unpaid_leave + v_not_employed), 2);
      v_absence_ded := LEAST(v_absence_ded, emp.basic_salary);
      v_taxable     := v_gross - v_absence_ded;
      v_tax         := income_tax(v_taxable);
      v_net         := GREATEST(v_taxable - v_tax - v_other_ded, 0);

      INSERT INTO payroll (emp_id, pay_month, working_days,
                           days_present, days_paid_leave, days_unpaid_leave, days_absent,
                           days_not_employed, late_count,
                           basic_salary, total_allowances, gross_pay,
                           absence_deduction, income_tax, other_deductions, net_pay, status)
      VALUES (emp.emp_id, v_month, v_working_days,
              v_present, v_paid_leave, v_unpaid_leave, v_absent,
              v_not_employed, v_late,
              emp.basic_salary, v_allowances, v_gross,
              v_absence_ded, v_tax, v_other_ded, v_net, 'DRAFT');

      p_emp_count := p_emp_count + 1;
      p_total_net := p_total_net + v_net;
    END LOOP;

    IF p_emp_count = 0 THEN
      raise_application_error(-20304, 'There was nobody to pay in ' || TO_CHAR(v_month, 'FMMonth YYYY') || '.');
    END IF;
  END run_payroll;

  PROCEDURE finalize_payroll (p_month IN DATE) IS
  BEGIN
    pkg_security.assert_hr;

    UPDATE payroll
    SET    status = 'FINAL', finalized_at = SYSDATE
    WHERE  pay_month = TRUNC(p_month, 'MM') AND status = 'DRAFT';

    IF SQL%ROWCOUNT = 0 THEN
      raise_application_error(-20305, 'Run the payroll for that month first.');
    END IF;
  END finalize_payroll;

  PROCEDURE reopen_payroll (p_month IN DATE) IS
  BEGIN
    pkg_security.assert_hr;

    UPDATE payroll
    SET    status = 'DRAFT', finalized_at = NULL
    WHERE  pay_month = TRUNC(p_month, 'MM') AND status = 'FINAL';

    IF SQL%ROWCOUNT = 0 THEN
      raise_application_error(-20306, 'That month is not finalized.');
    END IF;
  END reopen_payroll;

END pkg_payroll;
/

-- =====================================================================
--  PKG_ACCESS  -  HR hands out the Oracle logins
-- =====================================================================
CREATE OR REPLACE PACKAGE pkg_access AUTHID DEFINER AS
  -- p_level is EMPLOYEE, MANAGER or ADMIN.
  PROCEDURE create_login (p_emp_id   IN  NUMBER,
                          p_level    IN  VARCHAR2,
                          p_password IN  VARCHAR2,
                          p_username OUT VARCHAR2);
  PROCEDURE set_level      (p_emp_id IN NUMBER, p_level IN VARCHAR2);
  PROCEDURE set_locked     (p_emp_id IN NUMBER, p_locked IN NUMBER);
  PROCEDURE reset_password (p_emp_id IN NUMBER, p_password IN VARCHAR2);
END pkg_access;
/

CREATE OR REPLACE PACKAGE BODY pkg_access AS

  FUNCTION role_of (p_level IN VARCHAR2) RETURN VARCHAR2 IS
  BEGIN
    RETURN CASE UPPER(p_level)
             WHEN 'EMPLOYEE' THEN 'HR_EMPLOYEE_ROLE'
             WHEN 'MANAGER'  THEN 'HR_MANAGER_ROLE'
             WHEN 'ADMIN'    THEN 'HR_ADMIN_ROLE'
           END;
  END role_of;

  PROCEDURE check_password (p_password IN VARCHAR2) IS
  BEGIN
    IF p_password IS NULL OR LENGTH(p_password) < 8 OR INSTR(p_password, '"') > 0 THEN
      raise_application_error(-20401, 'The password needs at least 8 characters and no double quote.');
    END IF;
  END check_password;

  -- The login of an employee, but only when this application created it.
  FUNCTION app_login (p_emp_id IN NUMBER) RETURN VARCHAR2 IS
    v_username employee.db_username%TYPE;
    v_count    PLS_INTEGER;
  BEGIN
    SELECT db_username INTO v_username FROM employee WHERE emp_id = p_emp_id;
    IF v_username IS NULL THEN
      raise_application_error(-20402, 'This person has no login yet.');
    END IF;
    SELECT COUNT(*) INTO v_count FROM dba_users WHERE username = v_username AND profile = 'HR_APP_PROFILE';
    IF v_count = 0 THEN
      raise_application_error(-20403, 'The login ' || v_username || ' is not managed by this application.');
    END IF;
    RETURN DBMS_ASSERT.SIMPLE_SQL_NAME(v_username);
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      raise_application_error(-20404, 'That employee does not exist.');
  END app_login;

  PROCEDURE create_login (p_emp_id   IN  NUMBER,
                          p_level    IN  VARCHAR2,
                          p_password IN  VARCHAR2,
                          p_username OUT VARCHAR2) IS
    v_role     VARCHAR2(30) := role_of(p_level);
    v_first    employee.first_name%TYPE;
    v_last     employee.last_name%TYPE;
    v_existing employee.db_username%TYPE;
    v_base     VARCHAR2(30);
    v_username VARCHAR2(30);
    v_suffix   PLS_INTEGER := 1;
    v_count    PLS_INTEGER;
  BEGIN
    pkg_security.assert_hr;
    check_password(p_password);
    IF v_role IS NULL THEN
      raise_application_error(-20405, 'The access level must be EMPLOYEE, MANAGER or ADMIN.');
    END IF;

    BEGIN
      SELECT first_name, last_name, db_username INTO v_first, v_last, v_existing
      FROM   employee WHERE emp_id = p_emp_id;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        raise_application_error(-20404, 'That employee does not exist.');
    END;
    IF v_existing IS NOT NULL THEN
      raise_application_error(-20406, 'This person already signs in as ' || v_existing || '.');
    END IF;

    -- first letter of the first name + last name, for example SAHMADI
    v_base := UPPER(SUBSTR(REGEXP_REPLACE(v_first, '[^A-Za-z]', ''), 1, 1) ||
                    SUBSTR(REGEXP_REPLACE(v_last,  '[^A-Za-z]', ''), 1, 24));
    IF v_base IS NULL THEN
      v_base := 'EMP' || p_emp_id;
    END IF;
    v_username := v_base;
    LOOP
      SELECT COUNT(*) INTO v_count FROM dba_users WHERE username = v_username;
      EXIT WHEN v_count = 0;
      v_suffix   := v_suffix + 1;
      v_username := v_base || v_suffix;
    END LOOP;

    EXECUTE IMMEDIATE 'CREATE USER ' || DBMS_ASSERT.SIMPLE_SQL_NAME(v_username) ||
                      ' IDENTIFIED BY "' || p_password || '" PROFILE hr_app_profile';
    EXECUTE IMMEDIATE 'GRANT ' || v_role || ' TO ' || v_username;

    UPDATE employee SET db_username = v_username WHERE emp_id = p_emp_id;
    COMMIT;
    p_username := v_username;
  END create_login;

  PROCEDURE set_level (p_emp_id IN NUMBER, p_level IN VARCHAR2) IS
    v_role     VARCHAR2(30) := role_of(p_level);
    v_username VARCHAR2(130);
  BEGIN
    pkg_security.assert_hr;
    IF v_role IS NULL THEN
      raise_application_error(-20405, 'The access level must be EMPLOYEE, MANAGER or ADMIN.');
    END IF;
    v_username := app_login(p_emp_id);
    IF v_username = SYS_CONTEXT('USERENV', 'SESSION_USER') THEN
      raise_application_error(-20407, 'You cannot change your own access level.');
    END IF;

    FOR r IN (SELECT granted_role FROM dba_role_privs
              WHERE  grantee = v_username
              AND    granted_role IN ('HR_EMPLOYEE_ROLE', 'HR_MANAGER_ROLE', 'HR_ADMIN_ROLE'))
    LOOP
      EXECUTE IMMEDIATE 'REVOKE ' || r.granted_role || ' FROM ' || v_username;
    END LOOP;
    EXECUTE IMMEDIATE 'GRANT ' || v_role || ' TO ' || v_username;
  END set_level;

  PROCEDURE set_locked (p_emp_id IN NUMBER, p_locked IN NUMBER) IS
    v_username VARCHAR2(130);
  BEGIN
    pkg_security.assert_hr;
    v_username := app_login(p_emp_id);
    IF v_username = SYS_CONTEXT('USERENV', 'SESSION_USER') THEN
      raise_application_error(-20408, 'You cannot lock your own login.');
    END IF;
    EXECUTE IMMEDIATE 'ALTER USER ' || v_username || ' ACCOUNT ' ||
                      CASE WHEN p_locked = 1 THEN 'LOCK' ELSE 'UNLOCK' END;
  END set_locked;

  PROCEDURE reset_password (p_emp_id IN NUMBER, p_password IN VARCHAR2) IS
    v_username VARCHAR2(130);
  BEGIN
    pkg_security.assert_hr;
    check_password(p_password);
    v_username := app_login(p_emp_id);
    EXECUTE IMMEDIATE 'ALTER USER ' || v_username || ' IDENTIFIED BY "' || p_password || '" ACCOUNT UNLOCK';
  END reset_password;

END pkg_access;
/
