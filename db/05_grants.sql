PROMPT == 05  Privileges of the three roles ==

-- ---------------------------------------------------------------------
--  HR_EMPLOYEE_ROLE   self service
--  No table of HRPAY is granted here: an employee reads through views
--  that carry no salary column, and writes through packages.
-- ---------------------------------------------------------------------
GRANT SELECT ON hrpay.v_employee_directory TO hr_employee_role;
GRANT SELECT ON hrpay.v_dept_headcount     TO hr_employee_role;
GRANT SELECT ON hrpay.v_who_is_out         TO hr_employee_role;
GRANT SELECT ON hrpay.v_my_profile         TO hr_employee_role;
GRANT SELECT ON hrpay.v_my_team            TO hr_employee_role;
GRANT SELECT ON hrpay.v_my_attendance      TO hr_employee_role;
GRANT SELECT ON hrpay.v_my_leave           TO hr_employee_role;
GRANT SELECT ON hrpay.v_my_leave_balance   TO hr_employee_role;
GRANT SELECT ON hrpay.v_my_payslips        TO hr_employee_role;
GRANT SELECT ON hrpay.v_my_allowances      TO hr_employee_role;
GRANT SELECT ON hrpay.v_my_deductions      TO hr_employee_role;

-- PKG_ATTENDANCE: clock in / out (MARK checks for HR inside the package).
-- PKG_LEAVE: request / cancel (DECIDE_LEAVE checks for the manager or HR inside).
GRANT EXECUTE ON hrpay.pkg_security   TO hr_employee_role;
GRANT EXECUTE ON hrpay.pkg_attendance TO hr_employee_role;
GRANT EXECUTE ON hrpay.pkg_leave      TO hr_employee_role;

-- ---------------------------------------------------------------------
--  HR_MANAGER_ROLE   + the direct reports (still no salary anywhere)
-- ---------------------------------------------------------------------
GRANT SELECT ON hrpay.v_team_attendance    TO hr_manager_role;
GRANT SELECT ON hrpay.v_team_leave         TO hr_manager_role;
GRANT SELECT ON hrpay.v_team_leave_balance TO hr_manager_role;

-- ---------------------------------------------------------------------
--  HR_ADMIN_ROLE   + salaries, payroll and set-up
-- ---------------------------------------------------------------------
GRANT SELECT ON hrpay.employee      TO hr_admin_role;
GRANT SELECT ON hrpay.department    TO hr_admin_role;
GRANT SELECT ON hrpay.position      TO hr_admin_role;
GRANT SELECT ON hrpay.attendance    TO hr_admin_role;
GRANT SELECT ON hrpay.leave_request TO hr_admin_role;
GRANT SELECT ON hrpay.allowance     TO hr_admin_role;
GRANT SELECT ON hrpay.deduction     TO hr_admin_role;
GRANT SELECT ON hrpay.payroll       TO hr_admin_role;

GRANT SELECT ON hrpay.v_employee_full   TO hr_admin_role;
GRANT SELECT ON hrpay.v_attendance_all  TO hr_admin_role;
GRANT SELECT ON hrpay.v_leave_all       TO hr_admin_role;
GRANT SELECT ON hrpay.v_leave_balance   TO hr_admin_role;
GRANT SELECT ON hrpay.v_salary_sheet    TO hr_admin_role;
GRANT SELECT ON hrpay.v_payroll_monthly TO hr_admin_role;
GRANT SELECT ON hrpay.v_logins          TO hr_admin_role;

GRANT INSERT, UPDATE, DELETE ON hrpay.department TO hr_admin_role;
GRANT INSERT, UPDATE, DELETE ON hrpay.position   TO hr_admin_role;
GRANT INSERT, UPDATE, DELETE ON hrpay.allowance  TO hr_admin_role;
GRANT INSERT, UPDATE, DELETE ON hrpay.deduction  TO hr_admin_role;

-- Column privileges: HR maintains people, but DB_USERNAME (the link to an
-- Oracle login) can only be written by PKG_ACCESS.
GRANT INSERT (first_name, last_name, email, phone, gender, birth_date, address, hire_date,
              dept_id, position_id, manager_id, basic_salary, bank_account, status)
      ON hrpay.employee TO hr_admin_role;
GRANT UPDATE (first_name, last_name, email, phone, gender, birth_date, address, hire_date,
              dept_id, position_id, manager_id, basic_salary, bank_account, status)
      ON hrpay.employee TO hr_admin_role;

-- ATTENDANCE, LEAVE_REQUEST and PAYROLL get no INSERT / UPDATE / DELETE at all:
-- they change only through the packages.
GRANT EXECUTE ON hrpay.pkg_payroll TO hr_admin_role;
GRANT EXECUTE ON hrpay.pkg_access  TO hr_admin_role;
