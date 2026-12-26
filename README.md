# Greenline HR

HR & Payroll on Oracle Database: employees, departments, positions, attendance,
leave requests, allowances, deductions and a monthly payroll procedure.

Salaries are hidden from everybody who is not HR **by the database itself**,
through views and roles. The screens never decide who may see a salary: every
request reaches Oracle as the person who is signed in, and Oracle answers or
refuses.

![The People page signed in as an employee, without salaries, then signed in as HR, with a salary column](docs/media/same-page-two-logins.gif)

*The same page for two logins. Sara, an employee, gets the list without salaries.
Mariam, from HR, opens the same page and the salary column is there.*

## Contents

- [See it work](#see-it-work)
- [What it does](#what-it-does)
- [How it works](#how-it-works)
- [What you need](#what-you-need)
- [Set it up](#set-it-up)
- [Sign in](#sign-in)
- [Using the app](#using-the-app)
- [What lives in the database](#what-lives-in-the-database)
- [Tests](#tests)
- [A five-minute demo](#a-five-minute-demo)
- [Commands](#commands)
- [When something goes wrong](#when-something-goes-wrong)
- [Remove it](#remove-it)
- [Project layout](#project-layout)

## See it work

The whole tour as one video (1 min 19 s): first as an employee, then as HR.

https://github.com/user-attachments/assets/0c9065c4-0adf-4b6d-be97-38467258e4e6

The same tour in three short parts. These play by themselves and repeat.

### 1. An employee: no salaries anywhere

Sara signs in and opens a colleague: the compensation is locked. Then she asks
Oracle itself what her login may do, and six of the eight statements are refused.

![Signed in as an employee: a colleague's compensation is locked, and Oracle refuses six of eight statements](docs/media/tour-1-as-an-employee.gif)

### 2. HR: the same pages, now with pay

Mariam signs in on the same profile and the salary is there. The People list has
a salary column, and Pay Info shows the payslips.

![Signed in as HR: the same profile shows the salary, People has a salary column, Pay Info shows the payslips](docs/media/tour-2-as-hr-people-and-pay.gif)

### 3. Attendance, time off, payroll and reports

Attendance by day and by month, leave balances, the salary sheet of a finalized
month, and the reports.

![Attendance by day and by month, Time Off, the Payroll salary sheet and Reports](docs/media/tour-3-attendance-leave-payroll-reports.gif)

The video file is also kept in the repository, to download:
[app-tour.mp4](docs/media/app-tour.mp4?raw=true) (3 MB).

## What it does

| Area | What you can do |
|------|-----------------|
| People | Directory of 28 employees in 6 departments. HR adds and edits people; a trigger keeps every salary inside the range of the position. |
| Attendance | Clock in and out. Later than 08:15 counts as late. HR sees the whole company by day or by month and can correct a day; a manager sees only the own team. |
| Time off | Ask for annual, sick, urgent or unpaid leave. The manager (or HR) approves or declines. Approved days are written into the attendance sheet. |
| Payroll | One salary sheet per month, calculated by a PL/SQL procedure from attendance, leave, allowances and deductions. Draft, recalculate, finalize, payslips. |
| Reports | Payroll cost by month, attendance rate, leave taken, headcount by department. |
| Security | Three Oracle roles. Salary and bank columns are reachable for HR only; everybody sees the own salary and nobody else's. |

## How it works

```mermaid
flowchart LR
  B["Browser<br/>React screens"] -->|"request"| N["Node server<br/>one connection pool<br/>per signed-in person"]
  N -->|"connects as that person,<br/>for example SAHMADI"| O[("Oracle FREEPDB1<br/>schema HRPAY")]
  O -->|"rows, or ORA-00942"| N --> B
```

There is **no shared application account**. When Sara signs in, the server
opens its Oracle connections as `SAHMADI`. A screen that asks for more than her
role allows gets an Oracle error, not data.

The three roles sit inside each other:

```mermaid
flowchart LR
  E["HR_EMPLOYEE_ROLE<br/>directory without salaries,<br/>own attendance, leave, payslips"] --> M["HR_MANAGER_ROLE<br/>+ attendance and leave<br/>of direct reports"] --> A["HR_ADMIN_ROLE<br/>+ every salary, payroll,<br/>logins, set-up"]
```

## What you need

| You need | Details |
|----------|---------|
| **Oracle Database 23ai Free** | Running on the same computer, with the pluggable database `FREEPDB1` on port 1521 (the defaults of the installer). `sqlplus` must work in a terminal. |
| **Node.js 20.6 or newer** | Built and tested with Node 24. |
| **Git** | To get the code. |
| **Windows** | The commands below are for PowerShell, and `npm run db` uses Windows authentication (`/ as sysdba`). On another system, or without that right, use the SYS password as shown in step 3. |

Everything else (Express, node-oracledb, React, Tailwind and the other
packages) is installed by `npm run setup`. node-oracledb runs in thin mode, so
no Oracle client has to be installed for the app.

## Set it up

### 1. Get the code

```powershell
git clone https://github.com/khalidrahmanhanify/greenline-hr.git
```

```powershell
cd greenline-hr
```

### 2. Install the packages

```powershell
npm run setup
```

This does three things, once:

1. creates `server/.env` from `server/.env.example` and copies the demo
   password into it from `db/install.sql`,
2. installs the packages of the server and of the web app,
3. builds the web app into `web/dist`.

### 3. Create the database objects

Check first that Oracle is running: `sqlplus / as sysdba` should connect.
Then:

```powershell
npm run db
```

The script creates, inside `FREEPDB1` only:

- the schema `HRPAY` (a schema-only account: nobody can log in as the owner),
- the profile `HR_APP_PROFILE` and the three roles,
- 8 tables, 5 packages, 21 views, 4 triggers,
- sample data: 28 people, 5 months of attendance, leave requests and 5
  finalized payroll months,
- one Oracle login per employee.

It ends by printing how many of each it created. Nothing else in your database
is touched.

`npm run db` can be run again at any time. It removes the earlier installation
first and rebuilds all sample dates around today, so **run it again on the day
of a demo**: the current month is then waiting to be run.

With a SYS password instead of Windows authentication:

```powershell
cd db; .\install.ps1 "sys@//localhost:1521/FREE as sysdba"
```

### 4. Start it

```powershell
npm start
```

Open <http://localhost:4000>.

### 5. Optional: check it

```powershell
npm test
```

20 tests sign in as the three demo logins and check the rules inside Oracle.
All of them should pass. They clean up after themselves.

### Changing the defaults

| To change | Do this |
|-----------|---------|
| The demo password | Edit `DEFINE demo_password` at the top of `db/install.sql` **before** step 2. Later: change it there, put the same value in `server/.env`, and run `npm run db` again. |
| The port of the app | `PORT` in `server/.env`. |
| Where Oracle is | `DB_CONNECT` in `server/.env` (default `localhost:1521/freepdb1`). |
| The one-click demo sign-in | Remove `DEMO_ACCOUNTS` and `DEMO_PASSWORD` from `server/.env` to switch it off. |

`server/.env` is not in git. It is yours.

## Sign in

![The sign-in page with three demo accounts](docs/screenshots/01-sign-in.png)

You sign in with an **Oracle user name and password**. The page also offers
three demo accounts with one click:

| Login     | Person       | Oracle role        | Sees |
|-----------|--------------|--------------------|------|
| `MNOORI`  | Mariam Noori | `HR_ADMIN_ROLE`    | everything: salaries, payroll, set-up |
| `OFAIZI`  | Omar Faizi   | `HR_MANAGER_ROLE`  | own data + attendance and leave of 5 direct reports |
| `SAHMADI` | Sara Ahmadi  | `HR_EMPLOYEE_ROLE` | own attendance, leave and payslips |

Every one of the 28 employees has a login: the first letter of the first name
followed by the last name, for example `JPOPAL`. All of them use the demo
password, which is defined at the top of `db/install.sql`.

Ten wrong passwords lock a login for one minute.

## Using the app

The bar on the left is the same for everybody; **Payroll** shows for HR only,
**Reports** for HR and managers. In the top bar: search (`Ctrl K`), the inbox
of requests waiting for you, **Your Oracle session**, settings (HR), and the
clock.

### Home

![Home, signed in as HR](docs/screenshots/02-home.png)

- **Time Off**: your leave balances, and a button to ask for leave.
- **My Time**: clock in and out. The time is the time of the database.
- **Who's Out**: who is away today and in the coming days. Everybody sees
  names and dates; the kind of leave and the reason stay private.
- Managers and HR also get **Approvals** here.

### People

The same page, signed in as HR and as an employee:

| As HR: a salary column | As an employee: no such column |
|---|---|
| ![People as HR](docs/screenshots/03-people-as-hr.png) | ![People as an employee](docs/screenshots/04-people-as-employee.png) |

The column is not hidden by the screen. For an employee the list comes from
the view `V_EMPLOYEE_DIRECTORY`, which has no salary column at all.

Click a person to open the profile. HR, and the person, see **Pay Info**:

![A profile with the Pay Info tab, as HR](docs/screenshots/05-profile-pay.png)

A colleague opening the same profile finds the compensation locked:

![The same kind of profile as an employee: compensation is locked](docs/screenshots/06-profile-locked.png)

HR adds people with **New Employee** and edits them from the profile. A salary
outside the range of the position is refused by a trigger, and the screen
shows Oracle's message.

### Attendance

![Attendance by month, as HR](docs/screenshots/07-attendance-by-month.png)

- **By Day**: who clocked in today, who is late, on leave or absent.
- **By Month**: one square per person per day. Green is present, yellow is
  late, purple is a half day, red is absent, blue is leave. Fridays are the
  weekly day off.
- **My Timesheet**: your own days and hours.

HR sees the whole company and can click a day to correct it. A manager sees
only the own team:

![Attendance by month, as a manager: six people](docs/screenshots/07b-attendance-as-manager.png)

### Time Off

![Time Off](docs/screenshots/08-time-off.png)

1. **Request Time Off**: choose the kind of leave and the dates. Oracle
   refuses a request that is only weekend days, overlaps another request, or
   needs more days than the balance (20 annual, 20 sick, 10 urgent a year;
   unpaid has no limit).
2. The manager, or HR, opens **Approvals** and approves or declines.
3. Approved days turn blue in the attendance sheet.
4. Unpaid leave lowers the pay of that month.

### Payroll (HR)

![Payroll: a month as a draft](docs/screenshots/09-payroll-draft.png)

A month has three states:

| State | What it means |
|-------|---------------|
| Not run yet | **Run Payroll** calls `PKG_PAYROLL.RUN_PAYROLL` for that month. |
| Draft | The salary sheet exists. Check it; **Calculate Again** after a correction. |
| Finalized | **Finalize Payroll** locks the month with a trigger, and every employee can open the own payslip. **Reopen** turns it back into a draft. |

The salary sheet has one row per employee, grouped by department, and can be
exported as CSV. Click a row for the payslip.

![The salary sheet of a finalized month](docs/screenshots/10-payroll-salary-sheet.png)

### Reports (HR and managers)

![Reports](docs/screenshots/11-reports.png)

Payroll cost by month and where the gross pay goes (HR only), attendance rate
by month, leave taken, and headcount by department.

### Settings (HR)

- **Departments** and **Positions**, with the salary range of each position.
- **Access**: the Oracle login of every employee. Create a login, lock it, or
  set a new password. This runs `PKG_ACCESS`, which creates the Oracle user
  and grants its role.

### Your Oracle session

The database icon in the top bar shows who you are for Oracle, and sends eight
statements with your login. Oracle answers each one itself.

![Your Oracle session, as an employee: two allowed, six refused](docs/screenshots/12-oracle-session-as-employee.png)

| Statement | HR | Manager | Employee |
|-----------|:--:|:-------:|:--------:|
| Read the employee directory | yes | yes | yes |
| Read my own record, salary included | yes | yes | yes |
| Read the salary of every employee | yes | refused | refused |
| Read the monthly salary sheet | yes | refused | refused |
| Read the attendance of my team | yes | yes | refused |
| Read the attendance of the whole company | yes | refused | refused |
| Run the payroll procedure | yes | refused | refused |
| Change a net pay directly in the table | refused | refused | refused |

Every statement is written so that it changes nothing (`WHERE 1 = 0`,
`IF 1 = 0`): it only asks whether this login may do it. The refusals are
Oracle's own errors: `ORA-00942`, `PLS-00201`, `ORA-41900`.

## What lives in the database

Everything that matters is in `db/`, in the order it is installed:

| File              | Contents |
|-------------------|----------|
| `00_schema.sql`   | Schema-only owner `HRPAY`, profile `HR_APP_PROFILE`, the three roles (each inherits the one below) |
| `01_tables.sql`   | The 8 tables with keys, check constraints, virtual columns and indexes |
| `02_packages.sql` | `PKG_SECURITY`, `PKG_ATTENDANCE`, `PKG_LEAVE`, `PKG_PAYROLL`, `PKG_ACCESS` |
| `03_views.sql`    | 21 views in three tiers: *all* (HR), *team* (manager), *my* (everybody) |
| `04_triggers.sql` | Salary inside the range of the position; finalized payroll is read-only; paid allowances keep their amount |
| `05_grants.sql`   | What each role may read and execute, including column privileges on `EMPLOYEE` |
| `06_seed.sql`     | 28 people, 6 departments, 25 positions, 5 months of attendance, leave, 5 finalized payroll months |
| `07_logins.sql`   | One Oracle user per employee, created through `PKG_ACCESS` |
| `99_drop.sql`     | Removes only what this project created |
| `install.sql`     | Runs all of the above in order |

### Tables

```mermaid
erDiagram
  DEPARTMENT ||--o{ POSITION : "has"
  DEPARTMENT ||--o{ EMPLOYEE : "employs"
  POSITION ||--o{ EMPLOYEE : "is held by"
  EMPLOYEE ||--o{ EMPLOYEE : "manages"
  EMPLOYEE ||--o{ ATTENDANCE : "one row a day"
  EMPLOYEE ||--o{ LEAVE_REQUEST : "asks for"
  EMPLOYEE ||--o{ ALLOWANCE : "receives"
  EMPLOYEE ||--o{ DEDUCTION : "pays"
  EMPLOYEE ||--o{ PAYROLL : "one row a month"
```

A department also points at the employee who leads it, and a leave request at
the employee who decided it.

### The packages

| Package | What it does | Who may run it |
|---------|--------------|----------------|
| `PKG_SECURITY` | Finds the employee behind the Oracle session; tells whether that login is HR or somebody's manager | every role |
| `PKG_ATTENDANCE` | `CHECK_IN`, `CHECK_OUT` for the signed-in person; `MARK` lets HR correct a day | every role |
| `PKG_LEAVE` | `REQUEST_LEAVE`, `CANCEL_LEAVE`, `DECIDE_LEAVE` (manager or HR) | every role |
| `PKG_PAYROLL` | `RUN_PAYROLL`, `FINALIZE_PAYROLL`, `REOPEN_PAYROLL`, `INCOME_TAX` | HR only |
| `PKG_ACCESS` | Creates, locks and resets the Oracle logins | HR only |

Each procedure checks inside who is calling. An employee can clock in for
herself, and only HR can correct somebody else's day.

### The payroll procedure

`PKG_PAYROLL.RUN_PAYROLL(month, emp_count OUT, total_net OUT)` writes one
`PAYROLL` row per active employee as a **draft**:

```
gross pay          = basic salary + allowances running in that month
days not worked    = (absent days + unpaid leave days + days before the hire date)
                     x basic salary / working days of the month
income tax         = brackets of PKG_PAYROLL.INCOME_TAX on (gross - days not worked)
                         0 -   5,000   0
                     5,001 -  12,500   2 % above 5,000
                    12,501 - 100,000   150 + 3 % above 12,500
                    above    100,000   2,775 + 10 % above 100,000
net pay            = gross - days not worked - income tax - other deductions
```

Amounts are in afghani (AFN). Fridays are the weekly day off. A draft can be
recalculated; `FINALIZE_PAYROLL` locks the month and makes the payslips
visible; `REOPEN_PAYROLL` turns it back into a draft. A month that has not
started, or a finalized month, is refused.

### How salaries are hidden

* No role except `HR_ADMIN_ROLE` has any privilege on the `EMPLOYEE`,
  `PAYROLL`, `ALLOWANCE` or `DEDUCTION` tables.
* Everybody else reads people through `V_EMPLOYEE_DIRECTORY`, a view without
  the salary and bank columns.
* `V_MY_PROFILE` and `V_MY_PAYSLIPS` return only the rows of the session user
  (`SYS_CONTEXT('USERENV','SESSION_USER')`), so everybody sees the own salary.
* Managers get `V_TEAM_ATTENDANCE`, `V_TEAM_LEAVE`: their direct reports, no pay.
* `ATTENDANCE`, `LEAVE_REQUEST` and `PAYROLL` have **no** insert/update/delete
  grant for anybody. They change only through the packages.
* HR can update an employee, but not the `DB_USERNAME` column (column
  privileges), so a record cannot be pointed at another Oracle login.

## Tests

```powershell
npm test
```

20 tests log in as the three demo accounts and check the rules inside Oracle:
who can read what, the payroll arithmetic for every row, the tax brackets,
the pro-rated first payslip of a new hire, and a leave request from request to
approval.

## A five-minute demo

Run `npm run db` first, so that the current month has not been run yet.

1. Sign in as **Sara Ahmadi** (employee). Clock in, request time off, open
   *My Info > Pay Info*. Open a colleague: the Compensation card is locked.
2. Open **Your Oracle session** and run the check: six of eight are refused.
3. Sign in as **Omar Faizi** (manager). Approve Sara's request in the inbox.
   *Attendance > By Month* shows only his team.
4. Sign in as **Mariam Noori** (HR). *People* now has a salary column.
5. *Payroll*: run the current month, open a payslip, finalize the month.
6. Back as Sara: the new payslip is there.

## Commands

| Command | What it does |
|---------|--------------|
| `npm run setup` | Once: creates `server/.env`, installs the packages, builds the web app |
| `npm run db` | Creates (or re-creates) schema, roles, sample data and logins |
| `npm start` | Starts the app on <http://localhost:4000> |
| `npm test` | Runs the 20 database tests |
| `npm run build` | Builds the web app again after changing something in `web/` |
| `npm run dev:api` and `npm run dev:web` | Development mode with hot reload; open <http://localhost:5173> |

## When something goes wrong

| What you see | What to do |
|--------------|------------|
| `sqlplus` is not recognized | Oracle's `bin` folder is not on the PATH. Open a new terminal after installing Oracle, or add the folder. |
| `npm run db` stops with `ORA-01017` or `ORA-01031` | Your Windows user may not connect as SYSDBA. Use the SYS password: `cd db; .\install.ps1 "sys@//localhost:1521/FREE as sysdba"`. |
| `ORA-12541` (no listener) or `ORA-12514` | Oracle is not running, or the service has another name. Start the Oracle services (database and listener) in Windows Services, then check `DB_CONNECT` in `server/.env`. |
| The sign-in page refuses the demo accounts | The password in `server/.env` is not the one in `db/install.sql`. Delete `server/.env`, run `node server/scripts/init-env.mjs`, start again. |
| A login is locked | Ten wrong passwords lock it for one minute. HR can unlock it under *Settings > Access*. |
| Signed out in the middle of work | `npm run db` was run again: it removes and re-creates the logins. Sign in again. |
| The page at localhost:4000 is empty | The web app has not been built: `npm run build`. |
| Port 4000 is taken | Set another `PORT` in `server/.env`. |
| The sample dates are old, or this month has already been run | `npm run db` rebuilds everything around today. |

## Remove it

`db/99_drop.sql` removes only what this project created: the logins that carry
the profile `HR_APP_PROFILE`, the schema `HRPAY`, the three roles and the
profile.

```powershell
cd db; sqlplus / as sysdba
```

```sql
ALTER SESSION SET CONTAINER = FREEPDB1;
@99_drop.sql
EXIT
```

## Project layout

```
db/        SQL scripts: schema, tables, packages, views, triggers, grants, sample data
server/    Node + Express + node-oracledb: one file of routes, one of Oracle access,
           and the database tests
web/       React + TypeScript + Tailwind; Motion for animation, Recharts for charts,
           Radix UI for menus, selects and dialogs, React Day Picker for calendars
docs/      The screenshots and the recordings used on this page
```
