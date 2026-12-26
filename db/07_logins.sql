PROMPT == 07  Oracle logins for the employees ==

-- Every employee gets a real Oracle account through PKG_ACCESS, with one of
-- the three roles. The user name is the first letter of the first name plus
-- the last name (Sara Ahmadi -> SAHMADI).
-- All demo accounts share the password defined in install.sql.
DECLARE
  v_username VARCHAR2(128);
  v_level    VARCHAR2(10);
BEGIN
  FOR e IN (SELECT emp_id, dept_id,
                   (SELECT COUNT(*) FROM hrpay.employee r WHERE r.manager_id = x.emp_id) AS reports
            FROM   hrpay.employee x
            ORDER  BY emp_id)
  LOOP
    v_level := CASE
                 WHEN e.dept_id = 20 THEN 'ADMIN'      -- the HR department
                 WHEN e.reports > 0  THEN 'MANAGER'    -- anybody with direct reports
                 ELSE 'EMPLOYEE'
               END;
    hrpay.pkg_access.create_login(e.emp_id, v_level, '&demo_password', v_username);
    DBMS_OUTPUT.PUT_LINE(RPAD(v_username, 14) || v_level);
  END LOOP;
END;
/
