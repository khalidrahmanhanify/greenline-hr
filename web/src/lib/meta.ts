// How the codes of the database are shown to people: wording, icon and colour.
import {
  CircleSlash, Stethoscope, TreePalm, Zap,
  Banknote, BriefcaseBusiness, Gift, HandCoins, Landmark, Phone, Receipt, ShieldCheck, Timer, TriangleAlert, Utensils, Bus, House,
  type LucideIcon,
} from 'lucide-react';
import type { AttendanceStatus, LeaveStatus, LeaveType, Level } from './types';

export const COLORS = {
  leaf: '#2e7918',
  sprout: '#7cb518',
  rose: '#e0516a',
  apricot: '#ee8a3c',
  sun: '#e9a51c',
  sky: '#4f86e8',
  plum: '#b0559f',
  teal: '#1f9d92',
  ink3: '#8b8884',
};

export const LEAVE: Record<LeaveType, { label: string; short: string; icon: LucideIcon; color: string }> = {
  ANNUAL: { label: 'Annual leave', short: 'Annual', icon: TreePalm, color: COLORS.leaf },
  SICK: { label: 'Sick leave', short: 'Sick', icon: Stethoscope, color: COLORS.rose },
  URGENT: { label: 'Urgent leave', short: 'Urgent', icon: Zap, color: COLORS.apricot },
  UNPAID: { label: 'Unpaid leave', short: 'Unpaid', icon: CircleSlash, color: COLORS.plum },
};
export const LEAVE_TYPES = Object.keys(LEAVE) as LeaveType[];

type Tone = 'green' | 'amber' | 'rose' | 'sky' | 'plum' | 'grey';

export const ATTENDANCE: Record<AttendanceStatus, { label: string; tone: Tone; color: string }> = {
  PRESENT: { label: 'Present', tone: 'green', color: COLORS.leaf },
  LATE: { label: 'Late', tone: 'amber', color: COLORS.sun },
  HALF_DAY: { label: 'Half day', tone: 'plum', color: COLORS.plum },
  ABSENT: { label: 'Absent', tone: 'rose', color: COLORS.rose },
  LEAVE: { label: 'On leave', tone: 'sky', color: COLORS.sky },
};
export const ATTENDANCE_STATUSES = Object.keys(ATTENDANCE) as AttendanceStatus[];

export const LEAVE_STATUS: Record<LeaveStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'Waiting', tone: 'amber' },
  APPROVED: { label: 'Approved', tone: 'green' },
  REJECTED: { label: 'Denied', tone: 'rose' },
  CANCELLED: { label: 'Cancelled', tone: 'grey' },
};

export const PAYROLL_STATUS: Record<string, { label: string; tone: Tone }> = {
  FINAL: { label: 'Finalized', tone: 'green' },
  DRAFT: { label: 'Draft', tone: 'amber' },
  OPEN: { label: 'Not run yet', tone: 'grey' },
  UPCOMING: { label: 'Upcoming', tone: 'grey' },
};

export const LEVEL: Record<Level, { label: string; role: string; blurb: string }> = {
  ADMIN: { label: 'HR', role: 'HR_ADMIN_ROLE', blurb: 'Sees salaries, runs payroll, manages people' },
  MANAGER: { label: 'Manager', role: 'HR_MANAGER_ROLE', blurb: 'Approves leave, sees the team, no salaries' },
  EMPLOYEE: { label: 'Employee', role: 'HR_EMPLOYEE_ROLE', blurb: 'Own attendance, leave and payslips' },
};

export const ALLOWANCE: Record<string, { label: string; icon: LucideIcon }> = {
  HOUSING: { label: 'Housing', icon: House },
  TRANSPORT: { label: 'Transport', icon: Bus },
  FOOD: { label: 'Food', icon: Utensils },
  COMMUNICATION: { label: 'Communication', icon: Phone },
  BONUS: { label: 'Bonus', icon: Gift },
  OVERTIME: { label: 'Overtime', icon: Timer },
  OTHER: { label: 'Other', icon: Banknote },
};

export const DEDUCTION: Record<string, { label: string; icon: LucideIcon }> = {
  PENSION: { label: 'Pension', icon: Landmark },
  LOAN: { label: 'Loan', icon: HandCoins },
  ADVANCE: { label: 'Salary advance', icon: Receipt },
  INSURANCE: { label: 'Insurance', icon: ShieldCheck },
  PENALTY: { label: 'Penalty', icon: TriangleAlert },
  OTHER: { label: 'Other', icon: BriefcaseBusiness },
};

export const CURRENCY = 'AFN';
export const CHART_COLORS = [COLORS.leaf, COLORS.sprout, COLORS.rose, COLORS.apricot, COLORS.sky, COLORS.plum, COLORS.teal, COLORS.sun];
