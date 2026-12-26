PROMPT == Removing an earlier installation (if there is one) ==

-- Only the things this project created are removed:
--   * logins that carry the HR_APP_PROFILE profile
--   * the HRPAY schema, the three roles and the profile
DECLARE
  PROCEDURE run (p_sql VARCHAR2) IS
  BEGIN
    EXECUTE IMMEDIATE p_sql;
  EXCEPTION
    WHEN OTHERS THEN
      -- ORA-01918 user, ORA-01919 role, ORA-02380 profile "does not exist"
      IF SQLCODE NOT IN (-1918, -1919, -2380) THEN
        RAISE;
      END IF;
  END run;

  -- A login may still be connected (the web application keeps sessions open):
  -- lock it, end its sessions, then drop it as soon as Oracle lets go.
  PROCEDURE drop_login (p_username VARCHAR2) IS
    v_name VARCHAR2(140) := DBMS_ASSERT.ENQUOTE_NAME(p_username, FALSE);
  BEGIN
    run('ALTER USER ' || v_name || ' ACCOUNT LOCK');
    FOR attempt IN 1 .. 40 LOOP
      FOR s IN (SELECT sid, serial# FROM v$session WHERE username = p_username) LOOP
        BEGIN
          EXECUTE IMMEDIATE 'ALTER SYSTEM KILL SESSION ''' || s.sid || ',' || s.serial# || ''' IMMEDIATE';
        EXCEPTION
          WHEN OTHERS THEN NULL;
        END;
      END LOOP;
      BEGIN
        EXECUTE IMMEDIATE 'DROP USER ' || v_name || ' CASCADE';
        RETURN;
      EXCEPTION
        WHEN OTHERS THEN
          IF SQLCODE = -1918 THEN
            RETURN;                       -- already gone
          ELSIF SQLCODE <> -1940 THEN     -- anything but "still connected"
            RAISE;
          END IF;
      END;
      DBMS_SESSION.SLEEP(0.5);
    END LOOP;
    raise_application_error(-20900, 'The login ' || p_username || ' is still connected. Stop the web application and run the script again.');
  END drop_login;
BEGIN
  FOR u IN (SELECT username FROM dba_users WHERE profile = 'HR_APP_PROFILE') LOOP
    drop_login(u.username);
  END LOOP;

  run('DROP USER hrpay CASCADE');
  run('DROP ROLE hr_admin_role');
  run('DROP ROLE hr_manager_role');
  run('DROP ROLE hr_employee_role');
  run('DROP PROFILE hr_app_profile CASCADE');
END;
/
