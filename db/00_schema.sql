PROMPT == 00  Schema owner, password profile and roles ==

-- HRPAY owns every table, view and package.
-- It is a schema-only account: nobody can log in as the owner,
-- so the only way into the data is through a role.
CREATE USER hrpay NO AUTHENTICATION
  DEFAULT TABLESPACE users
  TEMPORARY TABLESPACE temp
  QUOTA UNLIMITED ON users;

-- Needed by HRPAY.PKG_ACCESS, which creates and locks the application logins.
GRANT CREATE USER, ALTER USER TO hrpay;
GRANT SELECT ON sys.dba_role_privs TO hrpay WITH GRANT OPTION;
GRANT SELECT ON sys.dba_users      TO hrpay WITH GRANT OPTION;

-- Every application login gets this profile.
CREATE PROFILE hr_app_profile LIMIT
  FAILED_LOGIN_ATTEMPTS 10
  PASSWORD_LOCK_TIME    1/1440
  PASSWORD_LIFE_TIME    UNLIMITED;

-- Three roles, each one inheriting the one below it:
--   HR_EMPLOYEE_ROLE  self service only, never sees a salary column of anyone else
--   HR_MANAGER_ROLE   + the attendance and leave of the direct reports
--   HR_ADMIN_ROLE     + salaries, payroll, allowances, deductions, set-up
CREATE ROLE hr_employee_role;
CREATE ROLE hr_manager_role;
CREATE ROLE hr_admin_role;

GRANT CREATE SESSION   TO hr_employee_role;
GRANT hr_employee_role TO hr_manager_role;
GRANT hr_manager_role  TO hr_admin_role;

-- HRPAY hands the roles out from PKG_ACCESS.
GRANT hr_employee_role, hr_manager_role, hr_admin_role TO hrpay WITH ADMIN OPTION;
