-- =====================================================================
--  Greenline HR  -  HR & Payroll on Oracle
--  Installs everything into the pluggable database FREEPDB1.
--
--  Run it as a DBA from this folder:
--      sqlplus / as sysdba @install.sql
--  It can be run again at any time: it removes the earlier installation
--  first, and all sample dates are rebuilt around today's date.
-- =====================================================================
SET DEFINE ON VERIFY OFF FEEDBACK OFF SERVEROUTPUT ON SQLBLANKLINES ON LINESIZE 160 TIMING OFF

-- The password of every demo login. server/.env must carry the same value.
DEFINE demo_password = "Greenline#2026"

WHENEVER SQLERROR EXIT FAILURE ROLLBACK
ALTER SESSION SET CONTAINER = FREEPDB1;

@@99_drop.sql
@@00_schema.sql

ALTER SESSION SET CURRENT_SCHEMA = HRPAY;
@@01_tables.sql
@@02_packages.sql
@@03_views.sql
@@04_triggers.sql
ALTER SESSION SET CURRENT_SCHEMA = SYS;

@@05_grants.sql

ALTER SESSION SET CURRENT_SCHEMA = HRPAY;
@@06_seed.sql
ALTER SESSION SET CURRENT_SCHEMA = SYS;

@@07_logins.sql

PROMPT == Checking that everything compiled ==
EXEC DBMS_UTILITY.COMPILE_SCHEMA('HRPAY', FALSE)
SET FEEDBACK ON
SELECT object_type, object_name, status
FROM   dba_objects
WHERE  owner = 'HRPAY' AND status <> 'VALID';

SELECT name, type, line, text
FROM   dba_errors
WHERE  owner = 'HRPAY'
ORDER  BY name, type, sequence;

SET FEEDBACK OFF
COLUMN what   FORMAT A16
COLUMN how_many FORMAT 999,999
SELECT 'Employees'      AS what, COUNT(*) AS how_many FROM hrpay.employee      UNION ALL
SELECT 'Departments',            COUNT(*)             FROM hrpay.department    UNION ALL
SELECT 'Positions',              COUNT(*)             FROM hrpay.position      UNION ALL
SELECT 'Attendance days',        COUNT(*)             FROM hrpay.attendance    UNION ALL
SELECT 'Leave requests',         COUNT(*)             FROM hrpay.leave_request UNION ALL
SELECT 'Allowances',             COUNT(*)             FROM hrpay.allowance     UNION ALL
SELECT 'Deductions',             COUNT(*)             FROM hrpay.deduction     UNION ALL
SELECT 'Payroll rows',           COUNT(*)             FROM hrpay.payroll       UNION ALL
SELECT 'Logins',                 COUNT(*)             FROM dba_users WHERE profile = 'HR_APP_PROFILE';

PROMPT
PROMPT Greenline HR is installed.
EXIT
