export type Level = 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
export type Gender = 'M' | 'F';
export type AttendanceStatus = 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT' | 'LEAVE';
export type LeaveType = 'ANNUAL' | 'SICK' | 'URGENT' | 'UNPAID';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type PayrollStatus = 'DRAFT' | 'FINAL';

/** A row of V_EMPLOYEE_DIRECTORY. The salary fields exist only when Oracle returned them. */
export interface Employee {
  empId: number;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string | null;
  gender: Gender;
  hireDate: string;
  status: 'ACTIVE' | 'TERMINATED';
  deptId: number;
  deptName: string;
  location: string;
  positionId: number;
  positionTitle: string;
  managerId: number | null;
  managerName: string | null;
  birthDate?: string | null;
  address?: string | null;
  basicSalary?: number;
  bankAccount?: string | null;
  dbUsername?: string | null;
  outToday?: number;
}

export interface User extends Employee {
  level: Level;
  roles: string[];
  reportCount: number;
}

export interface Person {
  empId: number;
  fullName: string;
  gender: Gender;
  positionTitle: string;
  deptName?: string;
}

export interface Balance {
  leaveType: LeaveType;
  entitlement: number | null;
  usedDays: number;
  pendingDays: number;
  remainingDays: number | null;
}

export interface AttendanceDay {
  workDate: string;
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  hoursWorked: number | null;
  note: string | null;
}

export interface MonthDay {
  day: number;
  workDate: string;
  working: number;
  future: number;
}

export interface LeaveRequest {
  leaveId: number;
  empId: number;
  fullName: string;
  gender: Gender;
  deptName: string;
  positionTitle: string;
  managerId: number | null;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason: string | null;
  status: LeaveStatus;
  requestedAt: string;
  decidedBy: number | null;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
}

export interface WhoIsOut {
  leaveId: number;
  empId: number;
  fullName: string;
  gender: Gender;
  deptName: string;
  positionTitle: string;
  startDate: string;
  endDate: string;
  days: number;
}

export interface PayrollMonth {
  payMonth: string;
  status: PayrollStatus;
  empCount: number;
  totalBasic: number;
  totalAllowances: number;
  totalGross: number;
  totalAbsence: number;
  totalTax: number;
  totalOther: number;
  totalNet: number;
  generatedAt: string;
  finalizedAt: string | null;
}

export interface Payslip {
  payrollId: number;
  empId: number;
  fullName: string;
  gender: Gender;
  deptId: number;
  deptName: string;
  positionTitle: string;
  bankAccount: string | null;
  payMonth: string;
  workingDays: number;
  daysPresent: number;
  daysPaidLeave: number;
  daysUnpaidLeave: number;
  daysAbsent: number;
  daysNotEmployed: number;
  lateCount: number;
  basicSalary: number;
  totalAllowances: number;
  grossPay: number;
  absenceDeduction: number;
  incomeTax: number;
  otherDeductions: number;
  totalDeductions: number;
  netPay: number;
  status: PayrollStatus;
  generatedAt: string;
  generatedBy: string;
  finalizedAt: string | null;
}

export interface PayItem {
  allowanceId?: number;
  deductionId?: number;
  empId: number;
  allowanceType?: string;
  deductionType?: string;
  amount: number;
  startMonth: string;
  endMonth: string | null;
  note: string | null;
}

export interface Department {
  deptId: number;
  deptName: string;
  location: string;
  managerId: number | null;
  managerName: string | null;
  headcount: number;
}

export interface Position {
  positionId: number;
  title: string;
  deptId: number;
  deptName: string;
  minSalary: number;
  maxSalary: number;
  people: number;
}

export interface HomeData {
  now: string;
  workingDay: boolean;
  balances: Balance[];
  today: AttendanceDay | null;
  monthAttendance: { status: AttendanceStatus; days: number; hours: number }[];
  whosOut: WhoIsOut[];
  team: Person[];
  teamKind: 'reports' | 'peers';
  timeOffUsed: { month: string; leaveType: LeaveType; days: number }[];
  headcount: { deptId: number; deptName: string; headcount: number }[];
  myRequests: LeaveRequest[];
  approvals: LeaveRequest[];
  todayBoard: { present: number; late: number; onLeave: number; absent: number } | null;
  payroll: { current: PayrollMonth | null; last: PayrollMonth | null; month: string } | null;
}

export interface ProfileData {
  employee: Employee;
  reports: Person[];
  manager: Person | null;
  outNow: { startDate: string; endDate: string } | null;
  can: { pay: boolean; time: boolean; edit: boolean };
}
