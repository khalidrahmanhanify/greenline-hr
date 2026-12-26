PROMPT == 04  Triggers ==

-- Keeps an employee tidy and inside the salary range of the position.
CREATE OR REPLACE TRIGGER trg_employee_biu
BEFORE INSERT OR UPDATE ON employee
FOR EACH ROW
DECLARE
  v_min   position.min_salary%TYPE;
  v_max   position.max_salary%TYPE;
  v_title position.title%TYPE;
BEGIN
  :NEW.email       := LOWER(TRIM(:NEW.email));
  :NEW.first_name  := TRIM(:NEW.first_name);
  :NEW.last_name   := TRIM(:NEW.last_name);
  :NEW.db_username := UPPER(:NEW.db_username);
  :NEW.hire_date   := TRUNC(:NEW.hire_date);

  SELECT min_salary, max_salary, title INTO v_min, v_max, v_title
  FROM   position
  WHERE  position_id = :NEW.position_id;

  IF :NEW.basic_salary NOT BETWEEN v_min AND v_max THEN
    raise_application_error(-20501,
      'The salary of a ' || v_title || ' must be between ' ||
      TO_CHAR(v_min, 'FM999,999,990') || ' and ' || TO_CHAR(v_max, 'FM999,999,990') || '.');
  END IF;
END trg_employee_biu;
/

-- A finalized salary sheet is read-only. Only PKG_PAYROLL.REOPEN_PAYROLL
-- can turn it back into a draft.
CREATE OR REPLACE TRIGGER trg_payroll_protect
BEFORE UPDATE OR DELETE ON payroll
FOR EACH ROW
BEGIN
  IF :OLD.status = 'FINAL' AND (DELETING OR :NEW.status = 'FINAL') THEN
    raise_application_error(-20502,
      'The payroll of ' || TO_CHAR(:OLD.pay_month, 'FMMonth YYYY') || ' is finalized and cannot be changed.');
  END IF;
END trg_payroll_protect;
/

-- An allowance that was already paid out in a finalized month keeps its amount.
-- It can still be ended (END_MONTH), as long as the paid months stay covered.
CREATE OR REPLACE TRIGGER trg_allowance_protect
BEFORE UPDATE OR DELETE ON allowance
FOR EACH ROW
DECLARE
  v_last_paid DATE;
BEGIN
  SELECT MAX(pay_month) INTO v_last_paid
  FROM   payroll
  WHERE  emp_id = :OLD.emp_id
  AND    status = 'FINAL'
  AND    pay_month >= :OLD.start_month
  AND    (:OLD.end_month IS NULL OR pay_month <= :OLD.end_month);

  IF v_last_paid IS NOT NULL THEN
    IF DELETING
       OR :NEW.amount <> :OLD.amount
       OR :NEW.emp_id <> :OLD.emp_id
       OR :NEW.start_month <> :OLD.start_month
       OR :NEW.end_month < v_last_paid THEN
      raise_application_error(-20503,
        'This allowance was already paid in ' || TO_CHAR(v_last_paid, 'FMMonth YYYY') ||
        '. End it instead of changing it.');
    END IF;
  END IF;
END trg_allowance_protect;
/

CREATE OR REPLACE TRIGGER trg_deduction_protect
BEFORE UPDATE OR DELETE ON deduction
FOR EACH ROW
DECLARE
  v_last_paid DATE;
BEGIN
  SELECT MAX(pay_month) INTO v_last_paid
  FROM   payroll
  WHERE  emp_id = :OLD.emp_id
  AND    status = 'FINAL'
  AND    pay_month >= :OLD.start_month
  AND    (:OLD.end_month IS NULL OR pay_month <= :OLD.end_month);

  IF v_last_paid IS NOT NULL THEN
    IF DELETING
       OR :NEW.amount <> :OLD.amount
       OR :NEW.emp_id <> :OLD.emp_id
       OR :NEW.start_month <> :OLD.start_month
       OR :NEW.end_month < v_last_paid THEN
      raise_application_error(-20504,
        'This deduction was already taken in ' || TO_CHAR(v_last_paid, 'FMMonth YYYY') ||
        '. End it instead of changing it.');
    END IF;
  END IF;
END trg_deduction_protect;
/
