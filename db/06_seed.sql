PROMPT == 06  Sample data ==
SET DEFINE OFF

-- ---------------------------------------------------------------------
--  Departments and positions
-- ---------------------------------------------------------------------
INSERT INTO department (dept_id, dept_name, location) VALUES (10, 'Executive Office',       'Kabul');
INSERT INTO department (dept_id, dept_name, location) VALUES (20, 'Human Resources',        'Kabul');
INSERT INTO department (dept_id, dept_name, location) VALUES (30, 'Finance',                'Kabul');
INSERT INTO department (dept_id, dept_name, location) VALUES (40, 'Information Technology', 'Kabul');
INSERT INTO department (dept_id, dept_name, location) VALUES (50, 'Operations',             'Herat');
INSERT INTO department (dept_id, dept_name, location) VALUES (60, 'Sales & Marketing',      'Mazar-i-Sharif');

INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 1, 'Chief Executive Officer', 10, 180000, 300000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 2, 'Executive Assistant',     10,  25000,  45000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 3, 'HR Manager',              20,  80000, 140000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 4, 'HR Officer',              20,  35000,  65000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 5, 'Payroll Specialist',      20,  35000,  70000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 6, 'Finance Manager',         30,  90000, 150000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 7, 'Senior Accountant',       30,  50000,  90000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 8, 'Accountant',              30,  30000,  60000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES ( 9, 'Cashier',                 30,  18000,  35000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (10, 'IT Manager',              40,  90000, 160000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (11, 'Software Engineer',       40,  50000, 110000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (12, 'Database Administrator',  40,  55000, 115000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (13, 'UI/UX Designer',          40,  40000,  85000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (14, 'IT Support Technician',   40,  20000,  45000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (15, 'Operations Manager',      50,  85000, 140000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (16, 'Logistics Coordinator',   50,  30000,  60000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (17, 'Warehouse Supervisor',    50,  28000,  55000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (18, 'Procurement Officer',     50,  30000,  60000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (19, 'Driver',                  50,  12000,  25000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (20, 'Warehouse Assistant',     50,  10000,  20000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (21, 'Security Guard',          50,  10000,  20000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (22, 'Sales Manager',           60,  85000, 140000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (23, 'Sales Executive',         60,  28000,  65000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (24, 'Marketing Specialist',    60,  35000,  75000);
INSERT INTO position (position_id, title, dept_id, min_salary, max_salary) VALUES (25, 'Customer Support Agent',  60,  18000,  40000);

-- ---------------------------------------------------------------------
--  Employees
-- ---------------------------------------------------------------------
DECLARE
  PROCEDURE emp (p_id NUMBER, p_first VARCHAR2, p_last VARCHAR2, p_gender CHAR, p_birth VARCHAR2,
                 p_hire DATE, p_dept NUMBER, p_pos NUMBER, p_mgr NUMBER, p_salary NUMBER, p_city VARCHAR2) IS
  BEGIN
    INSERT INTO employee (emp_id, first_name, last_name, email, phone, gender, birth_date, address,
                          hire_date, dept_id, position_id, manager_id, basic_salary, bank_account)
    VALUES (p_id, p_first, p_last,
            LOWER(REPLACE(p_first, ' ', '') || '.' || p_last) || '@greenline.af',
            '+93 7' || TO_CHAR(MOD(p_id * 7919, 10)) || ' ' ||
              TO_CHAR(100 + MOD(p_id * 37, 900), 'FM000') || ' ' || TO_CHAR(1000 + MOD(p_id * 613, 9000), 'FM0000'),
            p_gender, TO_DATE(p_birth, 'YYYY-MM-DD'), p_city,
            p_hire, p_dept, p_pos, p_mgr, p_salary,
            'AF' || TO_CHAR(4200000000 + p_id * 73331, 'FM0000000000') || TO_CHAR(p_id, 'FM0000'));
  END emp;
  FUNCTION d (p_date VARCHAR2) RETURN DATE IS
  BEGIN
    RETURN TO_DATE(p_date, 'YYYY-MM-DD');
  END d;
BEGIN
  emp(1001, 'Ahmad Zia', 'Karimi',    'M', '1975-04-12', d('2019-03-01'), 10,  1, NULL, 240000, 'Wazir Akbar Khan, Kabul');
  emp(1002, 'Mariam',    'Noori',     'F', '1986-09-03', d('2020-01-15'), 20,  3, 1001, 118000, 'Karte Char, Kabul');
  emp(1003, 'Farid',     'Rahimi',    'M', '1993-01-22', d('2022-06-01'), 20,  4, 1002,  48000, 'Khair Khana, Kabul');
  emp(1004, 'Zahra',     'Hashimi',   'F', '1991-11-08', d('2021-09-12'), 20,  5, 1002,  56000, 'Karte Seh, Kabul');
  emp(1005, 'Hamid',     'Sultani',   'M', '1981-06-30', d('2019-08-01'), 30,  6, 1001, 125000, 'Shahr-e-Naw, Kabul');
  emp(1006, 'Nilofar',   'Azizi',     'F', '1988-02-17', d('2020-11-03'), 30,  7, 1005,  72000, 'Taimani, Kabul');
  emp(1007, 'Jawad',     'Popal',     'M', '1995-07-25', d('2023-02-20'), 30,  8, 1005,  42000, 'Karte Naw, Kabul');
  emp(1008, 'Shabnam',   'Qaderi',    'F', '1998-12-05', d('2024-04-07'), 30,  9, 1005,  24000, 'Dasht-e-Barchi, Kabul');
  emp(1009, 'Omar',      'Faizi',     'M', '1983-03-19', d('2019-05-20'), 40, 10, 1001, 135000, 'Qala-e-Fathullah, Kabul');
  emp(1010, 'Sara',      'Ahmadi',    'F', '1994-08-14', d('2021-03-14'), 40, 11, 1009,  86000, 'Karte Parwan, Kabul');
  emp(1011, 'Bilal',     'Stanikzai', 'M', '1992-05-02', d('2022-10-01'), 40, 11, 1009,  78000, 'Macroyan, Kabul');
  emp(1012, 'Mustafa',   'Amiri',     'M', '1989-10-27', d('2020-07-19'), 40, 12, 1009,  92000, 'Kolola Pushta, Kabul');
  emp(1013, 'Hosna',     'Rasuli',    'F', '1997-04-09', d('2023-08-06'), 40, 13, 1009,  58000, 'Karte Seh, Kabul');
  emp(1014, 'Naweed',    'Safi',      'M', '1999-01-16', d('2024-01-10'), 40, 14, 1009,  30000, 'Khair Khana, Kabul');
  emp(1015, 'Khalid',    'Wardak',    'M', '1980-12-11', d('2019-10-05'), 50, 15, 1001, 110000, 'Jada-e-Mahbas, Herat');
  emp(1016, 'Yasmin',    'Sharifi',   'F', '1993-06-21', d('2022-03-27'), 50, 16, 1015,  44000, 'Bagh-e-Azadi, Herat');
  emp(1017, 'Rahim',     'Noorzai',   'M', '1985-09-15', d('2021-05-09'), 50, 17, 1015,  39000, 'Darb-e-Khosh, Herat');
  emp(1018, 'Idris',     'Mohammadi', 'M', '1990-02-28', d('2023-11-15'), 50, 19, 1017,  17500, 'Shahr-e-Naw, Herat');
  emp(1019, 'Latifa',    'Haidari',   'F', '1992-07-07', d('2022-12-04'), 50, 18, 1015,  46000, 'Jada-e-Welayat, Herat');
  emp(1020, 'Sami',      'Barakzai',  'M', '2001-03-03', d('2025-02-02'), 50, 20, 1017,  12000, 'Injil, Herat');
  emp(1021, 'Laila',     'Samadi',    'F', '1984-05-18', d('2020-02-23'), 60, 22, 1001, 115000, 'Karte Sulh, Mazar-i-Sharif');
  emp(1022, 'Tariq',     'Jalali',    'M', '1994-11-29', d('2022-08-14'), 60, 23, 1021,  47000, 'Karte Bokhdi, Mazar-i-Sharif');
  emp(1023, 'Roya',      'Mansoori',  'F', '1996-01-31', d('2023-05-28'), 60, 24, 1021,  55000, 'Karte Ariana, Mazar-i-Sharif');
  emp(1024, 'Fahim',     'Durrani',   'M', '1997-08-23', d('2024-06-30'), 60, 23, 1021,  41000, 'Guzar-e-Marmul, Mazar-i-Sharif');
  emp(1025, 'Mina',      'Yousufi',   'F', '2000-10-10', d('2025-01-12'), 60, 25, 1021,  27000, 'Karte Zeraat, Mazar-i-Sharif');
  -- hired on the 10th two months ago: the first payslip is pro-rated
  emp(1026, 'Elyas',     'Habibi',    'M', '1998-06-06', ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -2) + 9,
                                                                          60, 23, 1021,  36000, 'Dasht-e-Shor, Mazar-i-Sharif');
  emp(1027, 'Parwin',    'Sediqi',    'F', '1990-03-26', d('2021-12-01'), 10,  2, 1001,  38000, 'Shahr-e-Naw, Kabul');
  emp(1028, 'Nasir',     'Ghafoori',  'M', '1987-12-19', d('2024-09-08'), 50, 21, 1017,  11000, 'Guzara, Herat');
END;
/

UPDATE department SET manager_id = 1001 WHERE dept_id = 10;
UPDATE department SET manager_id = 1002 WHERE dept_id = 20;
UPDATE department SET manager_id = 1005 WHERE dept_id = 30;
UPDATE department SET manager_id = 1009 WHERE dept_id = 40;
UPDATE department SET manager_id = 1015 WHERE dept_id = 50;
UPDATE department SET manager_id = 1021 WHERE dept_id = 60;

-- make the identity columns continue after the hand-picked numbers
ALTER TABLE department MODIFY dept_id     GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE);
ALTER TABLE position   MODIFY position_id GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE);
ALTER TABLE employee   MODIFY emp_id      GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE);

-- ---------------------------------------------------------------------
--  Allowances and deductions
-- ---------------------------------------------------------------------
DECLARE
  v_first DATE := ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -12);   -- running for a year already
  v_this  DATE := TRUNC(SYSDATE, 'MM');
BEGIN
  FOR e IN (SELECT emp_id, basic_salary, dept_id, position_id,
                   GREATEST(TRUNC(hire_date, 'MM'), ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -12)) AS since
            FROM   employee)
  LOOP
    INSERT INTO allowance (emp_id, allowance_type, amount, start_month, note)
    VALUES (e.emp_id, 'TRANSPORT', 3000, e.since, 'Monthly transport');
    INSERT INTO allowance (emp_id, allowance_type, amount, start_month, note)
    VALUES (e.emp_id, 'FOOD', 2500, e.since, 'Lunch allowance');

    IF e.position_id IN (1, 3, 6, 10, 15, 22) THEN          -- the managers
      INSERT INTO allowance (emp_id, allowance_type, amount, start_month, note)
      VALUES (e.emp_id, 'HOUSING', ROUND(e.basic_salary * 0.10, -2), e.since, '10% of basic salary');
    END IF;
    IF e.dept_id = 60 OR e.position_id IN (1, 3, 6, 10, 15) THEN
      INSERT INTO allowance (emp_id, allowance_type, amount, start_month, note)
      VALUES (e.emp_id, 'COMMUNICATION', 1500, e.since, 'Phone and internet');
    END IF;

    INSERT INTO deduction (emp_id, deduction_type, amount, start_month, note)
    VALUES (e.emp_id, 'PENSION', ROUND(e.basic_salary * 0.05), e.since, '5% pension contribution');
  END LOOP;

  -- one-off bonuses
  INSERT INTO allowance (emp_id, allowance_type, amount, start_month, end_month, note)
  VALUES (1010, 'BONUS', 15000, ADD_MONTHS(v_this, -1), ADD_MONTHS(v_this, -1), 'Project delivery bonus');
  INSERT INTO allowance (emp_id, allowance_type, amount, start_month, end_month, note)
  VALUES (1022, 'BONUS', 8000, ADD_MONTHS(v_this, -2), ADD_MONTHS(v_this, -2), 'Top seller of the month');
  INSERT INTO allowance (emp_id, allowance_type, amount, start_month, end_month, note)
  VALUES (1012, 'OVERTIME', 6500, ADD_MONTHS(v_this, -1), ADD_MONTHS(v_this, -1), 'Weekend database migration');
  INSERT INTO allowance (emp_id, allowance_type, amount, start_month, end_month, note)
  VALUES (1017, 'OVERTIME', 4200, v_this, v_this, 'Year-end stock count');

  -- loans, an advance, insurance
  INSERT INTO deduction (emp_id, deduction_type, amount, start_month, end_month, note)
  VALUES (1011, 'LOAN', 5000, ADD_MONTHS(v_this, -3), ADD_MONTHS(v_this, 5), 'Staff loan, 9 instalments');
  INSERT INTO deduction (emp_id, deduction_type, amount, start_month, end_month, note)
  VALUES (1022, 'LOAN', 3000, ADD_MONTHS(v_this, -4), ADD_MONTHS(v_this, 1), 'Staff loan, 6 instalments');
  INSERT INTO deduction (emp_id, deduction_type, amount, start_month, end_month, note)
  VALUES (1018, 'ADVANCE', 4000, ADD_MONTHS(v_this, -1), ADD_MONTHS(v_this, -1), 'Salary advance');
  INSERT INTO deduction (emp_id, deduction_type, amount, start_month, note)
  SELECT emp_id, 'INSURANCE', 800, v_first, 'Family health insurance'
  FROM   employee WHERE emp_id IN (1002, 1005, 1006, 1009, 1012, 1015, 1021);
END;
/

-- ---------------------------------------------------------------------
--  Attendance: five full months back until yesterday, then today
-- ---------------------------------------------------------------------
DECLARE
  v_from  DATE := ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -5);
  v_today DATE := TRUNC(SYSDATE);
  v_day   DATE;
  v_roll  NUMBER;
  v_in    DATE;
  v_out   DATE;
BEGIN
  DBMS_RANDOM.SEED(20261225);

  FOR e IN (SELECT emp_id, hire_date FROM employee ORDER BY emp_id) LOOP
    v_day := GREATEST(v_from, e.hire_date);
    WHILE v_day < v_today LOOP
      IF pkg_attendance.is_working_day(v_day) = 1 THEN
        v_roll := DBMS_RANDOM.VALUE(0, 100);
        IF v_roll < 2.2 THEN
          INSERT INTO attendance (emp_id, work_date, status, note)
          VALUES (e.emp_id, v_day, 'ABSENT', 'No show');
        ELSIF v_roll < 3.4 THEN
          v_in := v_day + (7 * 60 + 50 + DBMS_RANDOM.VALUE(0, 20)) / 1440;
          INSERT INTO attendance (emp_id, work_date, check_in, check_out, status, note)
          VALUES (e.emp_id, v_day, v_in, v_in + (3.5 + DBMS_RANDOM.VALUE(0, 1)) / 24, 'HALF_DAY', 'Left at noon');
        ELSIF v_roll < 10.5 THEN
          v_in  := v_day + (8 * 60 + 16 + DBMS_RANDOM.VALUE(0, 70)) / 1440;
          v_out := v_day + (16 * 60 + DBMS_RANDOM.VALUE(10, 95)) / 1440;
          INSERT INTO attendance (emp_id, work_date, check_in, check_out, status)
          VALUES (e.emp_id, v_day, v_in, v_out, 'LATE');
        ELSE
          v_in  := v_day + (7 * 60 + 35 + DBMS_RANDOM.VALUE(0, 39)) / 1440;
          v_out := v_day + (16 * 60 + DBMS_RANDOM.VALUE(0, 85)) / 1440;
          INSERT INTO attendance (emp_id, work_date, check_in, check_out, status)
          VALUES (e.emp_id, v_day, v_in, v_out, 'PRESENT');
        END IF;
      END IF;
      v_day := v_day + 1;
    END LOOP;
  END LOOP;

  -- Today: most colleagues are already in. The three demo people are left
  -- out on purpose so that "Clock In" can be shown live.
  IF pkg_attendance.is_working_day(v_today) = 1 THEN
    FOR e IN (SELECT emp_id FROM employee
              WHERE  emp_id NOT IN (1002, 1009, 1010, 1020, 1024) AND hire_date <= v_today)
    LOOP
      v_in := v_today + (7 * 60 + 40 + DBMS_RANDOM.VALUE(0, 55)) / 1440;
      IF v_in <= SYSDATE THEN
        v_out := v_today + (16 * 60 + DBMS_RANDOM.VALUE(0, 60)) / 1440;
        INSERT INTO attendance (emp_id, work_date, check_in, check_out, status)
        VALUES (e.emp_id, v_today, v_in,
                CASE WHEN v_out <= SYSDATE THEN v_out END,
                CASE WHEN v_in > v_today + (8 * 60 + 15) / 1440 THEN 'LATE' ELSE 'PRESENT' END);
      END IF;
    END LOOP;
  END IF;
END;
/

-- ---------------------------------------------------------------------
--  Leave requests (dates move with the day the script is run)
-- ---------------------------------------------------------------------
DECLARE
  t DATE := TRUNC(SYSDATE);

  -- next working day on or after p_day
  FUNCTION wd (p_day DATE) RETURN DATE IS
    v_day DATE := p_day;
  BEGIN
    WHILE pkg_attendance.is_working_day(v_day) = 0 LOOP
      v_day := v_day + 1;
    END LOOP;
    RETURN v_day;
  END wd;

  PROCEDURE leave (p_emp NUMBER, p_type VARCHAR2, p_from DATE, p_to DATE, p_reason VARCHAR2,
                   p_status VARCHAR2, p_decider NUMBER DEFAULT NULL, p_note VARCHAR2 DEFAULT NULL) IS
    v_from DATE := wd(p_from);
    v_to   DATE := GREATEST(wd(p_to), wd(p_from));
    v_id   leave_request.leave_id%TYPE;
  BEGIN
    INSERT INTO leave_request (emp_id, leave_type, start_date, end_date, days, reason, status,
                               requested_at, decided_by, decided_at, decision_note)
    VALUES (p_emp, p_type, v_from, v_to, pkg_attendance.working_days(v_from, v_to), p_reason, p_status,
            LEAST(v_from - 6 + 10/24, SYSDATE - (2 + MOD(p_emp, 9)) * 5/24),
            p_decider,
            CASE WHEN p_decider IS NOT NULL THEN LEAST(v_from - 4 + 14/24, SYSDATE - (1 + MOD(p_emp, 5)) * 3/24) END,
            p_note)
    RETURNING leave_id INTO v_id;

    IF p_status = 'APPROVED' THEN
      DELETE FROM attendance WHERE emp_id = p_emp AND work_date BETWEEN v_from AND v_to;
      pkg_leave.apply_to_attendance(v_id);
    END IF;
  END leave;
BEGIN
  -- taken earlier in the year
  leave(1005, 'ANNUAL', t - 212, t - 206, 'Summer holiday with the family',   'APPROVED', 1001);
  leave(1021, 'ANNUAL', t - 198, t - 194, 'Trip to Band-e-Amir',              'APPROVED', 1001);
  leave(1006, 'SICK',   t - 187, t - 186, 'Food poisoning',                   'APPROVED', 1005);
  leave(1015, 'ANNUAL', t - 176, t - 170, 'Visiting relatives in Kandahar',   'APPROVED', 1001);
  leave(1012, 'ANNUAL', t - 163, t - 159, 'Summer break',                     'APPROVED', 1009);
  leave(1024, 'URGENT', t - 151, t - 150, 'Moving to a new house',            'APPROVED', 1021);
  leave(1002, 'ANNUAL', t - 141, t - 137, 'Family holiday',                   'APPROVED', 1001);
  leave(1016, 'ANNUAL', t - 128, t - 125, 'Sister''s wedding',                'APPROVED', 1015);
  leave(1009, 'SICK',   t - 117, t - 116, 'Back pain',                        'APPROVED', 1001);
  leave(1019, 'ANNUAL', t - 104, t - 100, 'Autumn trip to Bamyan',            'APPROVED', 1015);
  leave(1013, 'SICK',   t - 93,  t - 93,  'Fever',                            'APPROVED', 1009);

  -- taken in the last weeks
  leave(1022, 'ANNUAL', t - 82, t - 77, 'Family visit to Kandahar',        'APPROVED', 1021, 'Enjoy the trip.');
  leave(1011, 'ANNUAL', t - 66, t - 62, 'Brother''s wedding',              'APPROVED', 1009);
  leave(1025, 'ANNUAL', t - 54, t - 52, 'Personal travel',                 'APPROVED', 1021);
  leave(1010, 'ANNUAL', t - 47, t - 45, 'Short holiday',                   'APPROVED', 1009, 'Approved. Hand over the release notes first.');
  leave(1007, 'UNPAID', t - 38, t - 37, 'Extra days after the annual leave was used up', 'APPROVED', 1005);
  leave(1003, 'URGENT', t - 31, t - 31, 'Urgent family matter',            'APPROVED', 1002);
  leave(1010, 'SICK',   t - 21, t - 20, 'Flu',                             'APPROVED', 1009, 'Get well soon.');
  leave(1016, 'SICK',   t - 13, t - 12, 'Dental surgery',                  'APPROVED', 1015);
  leave(1027, 'ANNUAL', t - 26, t - 23, 'Trip to Bamyan',                  'APPROVED', 1001);
  leave(1018, 'UNPAID', t - 58, t - 58, 'Private errand',                  'APPROVED', 1017);
  leave(1004, 'SICK',   t - 9,  t - 9,  'Migraine',                        'APPROVED', 1002);
  leave(1012, 'ANNUAL', t - 16, t - 11, 'Holiday',                         'REJECTED', 1009, 'Release week: please pick another date.');
  leave(1023, 'ANNUAL', t - 8,  t - 6,  'Changed my plans',                'CANCELLED');

  -- away right now
  leave(1013, 'ANNUAL', t - 1,  t + 2,  'Family gathering',                'APPROVED', 1009);
  leave(1019, 'SICK',   t,      t + 1,  'Doctor ordered rest',             'APPROVED', 1015);

  -- coming up
  leave(1023, 'URGENT', t + 3,  t + 3,  'Passport appointment',            'APPROVED', 1021);
  leave(1006, 'ANNUAL', t + 5,  t + 9,  'Winter break with the children',  'APPROVED', 1005, 'Have a good rest.');
  leave(1014, 'ANNUAL', t + 12, t + 14, 'Visiting parents in Jalalabad',   'APPROVED', 1009);

  -- waiting for a decision
  leave(1011, 'SICK',   t + 2,  t + 3,  'Scheduled minor surgery',         'PENDING');
  leave(1010, 'ANNUAL', t + 10, t + 13, 'Winter holiday',                  'PENDING');
  leave(1024, 'ANNUAL', t + 7,  t + 8,  'Cousin''s engagement party',      'PENDING');
  leave(1008, 'ANNUAL', t + 15, t + 19, 'Travelling to Herat',             'PENDING');
  leave(1028, 'URGENT', t + 1,  t + 1,  'House repairs after the storm',   'PENDING');
  leave(1009, 'ANNUAL', t + 20, t + 22, 'Short family trip',               'PENDING');
  leave(1017, 'ANNUAL', t + 9,  t + 11, 'Rest after the stock count',      'PENDING');
END;
/

-- ---------------------------------------------------------------------
--  Payroll: every complete month is run and finalized by the procedure.
--  The current month is left for the live demo.
-- ---------------------------------------------------------------------
DECLARE
  v_month DATE := ADD_MONTHS(TRUNC(SYSDATE, 'MM'), -5);
  v_count NUMBER;
  v_net   NUMBER;
BEGIN
  WHILE v_month < TRUNC(SYSDATE, 'MM') LOOP
    pkg_payroll.run_payroll(v_month, v_count, v_net);
    pkg_payroll.finalize_payroll(v_month);
    DBMS_OUTPUT.PUT_LINE(TO_CHAR(v_month, 'Mon YYYY') || ': ' || v_count || ' people, net ' ||
                         TO_CHAR(v_net, 'FM999,999,990.00'));
    v_month := ADD_MONTHS(v_month, 1);
  END LOOP;
END;
/

COMMIT;
SET DEFINE ON
