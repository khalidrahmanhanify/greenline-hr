import { useQuery } from '@tanstack/react-query';
import { AlarmClock, CalendarCheck, CircleDollarSign, Clock, Lock, TreePalm, Users, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Donut, Legend, LinesChart, RankBars, StackedBars } from '../components/charts';
import { Card, CountUp, Empty, IconTile, Page, PageHeader, Problem, Rise, SectionTitle, Skeleton, Toggle } from '../components/ui';
import { api } from '../lib/api';
import { useMe } from '../lib/auth';
import { compact, fmtMonth, money } from '../lib/format';
import { ATTENDANCE, CHART_COLORS, COLORS, CURRENCY, LEAVE } from '../lib/meta';
import type { Gender, LeaveType, PayrollMonth } from '../lib/types';

interface ReportData {
  attendance: { month: string; present: number; late: number; halfDay: number; absent: number; onLeave: number; avgHours: number | null }[];
  leaveByType: { leaveType: LeaveType; days: number; requests: number }[];
  ranking: { empId: number; fullName: string; gender: Gender; deptName: string; late: number; absent: number }[];
  headcount: { deptId: number; deptName: string; headcount: number }[];
  gender: { gender: Gender; people: number }[];
  payroll: PayrollMonth[] | null;
  payrollByDept: { deptName: string; people: number; gross: number; net: number; avgBasic: number }[] | null;
}

function Stat({ icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <Card className="flex items-center gap-3.5 !py-4">
      <IconTile icon={icon} size={44} />
      <div>
        <p className="display text-[24px] text-leaf-700">{children}</p>
        <p className="text-[13px] text-ink-2">{label}</p>
      </div>
    </Card>
  );
}

export function Reports() {
  const me = useMe();
  const [asLines, setAsLines] = useState(false);
  const [asRate, setAsRate] = useState(false);
  const query = useQuery({ queryKey: ['reports'], queryFn: () => api.get<ReportData>('/reports') });

  if (query.error) return <div className="mx-auto max-w-[1240px]"><Problem error={query.error} /></div>;
  if (!query.data) {
    return (
      <div className="mx-auto grid max-w-[1240px] gap-5">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-5 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 !rounded-2xl" />)}</div>
        <Skeleton className="h-96 !rounded-2xl" />
      </div>
    );
  }

  const r = query.data;
  const isHr = me.level === 'ADMIN';
  const scope = isHr ? 'The whole company' : 'You and your direct reports';

  // attendance
  const attendance = r.attendance.map((a) => {
    const marked = a.present + a.late + a.halfDay + a.absent;
    return {
      month: fmtMonth(a.month, 'MMM'),
      present: a.present, late: a.late, halfDay: a.halfDay, onLeave: a.onLeave, absent: a.absent,
      rate: marked ? Math.round(((a.present + a.late + a.halfDay * 0.5) / marked) * 1000) / 10 : 0,
      onTime: marked ? Math.round((a.present / marked) * 1000) / 10 : 0,
    };
  });
  const thisMonth = attendance[attendance.length - 1];
  const hours = r.attendance[r.attendance.length - 1]?.avgHours ?? 0;
  const leaveDays = r.leaveByType.reduce((s, l) => s + l.days, 0);

  // payroll
  const payroll = (r.payroll ?? []).map((p) => ({
    month: fmtMonth(p.payMonth, 'MMM'), net: p.totalNet, tax: p.totalTax, other: p.totalOther, absence: p.totalAbsence, gross: p.totalGross,
  }));
  const lastPaid = [...(r.payroll ?? [])].reverse().find((p) => p.status === 'FINAL');

  const leaveSlices = r.leaveByType.map((l) => ({ label: LEAVE[l.leaveType].label, value: l.days, color: LEAVE[l.leaveType].color }));
  const women = r.gender.find((g) => g.gender === 'F')?.people ?? 0;
  const men = r.gender.find((g) => g.gender === 'M')?.people ?? 0;

  return (
    <Page>
      <PageHeader title="Reports" sub={`${scope}. Figures come straight from the views your role may read.`} />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={CalendarCheck} label={`Attendance rate, ${thisMonth?.month ?? ''}`}><CountUp value={thisMonth?.rate ?? 0} decimals={1} />%</Stat>
        <Stat icon={Clock} label="Average hours on a work day"><CountUp value={hours} decimals={1} />h</Stat>
        <Stat icon={TreePalm} label="Leave days in the last 12 months"><CountUp value={leaveDays} /></Stat>
        {lastPaid
          ? <Stat icon={CircleDollarSign} label={`Net pay, ${fmtMonth(lastPaid.payMonth, 'MMMM')}`}><span className="mr-1 text-base font-medium opacity-60">{CURRENCY}</span><CountUp value={lastPaid.totalNet} /></Stat>
          : <Stat icon={Users} label="People in view"><CountUp value={r.headcount.reduce((s, h) => s + h.headcount, 0)} /></Stat>}
      </div>

      {isHr && r.payroll && (
        <Card className="mt-5">
          <SectionTitle icon={CircleDollarSign} action={<Toggle checked={asLines} onChange={setAsLines} label="Show gross against net" />}>
            Payroll cost by month
          </SectionTitle>
          {payroll.length === 0 ? <Empty icon={CircleDollarSign} title="No payroll has been run yet" /> : (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_200px]">
              <motion.div key={String(asLines)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
                {asLines
                  ? <LinesChart data={payroll} xKey="month" format={compact} height={320} yWidth={48}
                      series={[{ key: 'gross', label: 'Gross pay', color: COLORS.ink3 }, { key: 'net', label: 'Net pay', color: COLORS.leaf }]} />
                  : <StackedBars data={payroll} xKey="month" format={compact} height={320} yWidth={48} barSize={46}
                      series={[
                        { key: 'net', label: 'Net pay', color: COLORS.leaf },
                        { key: 'tax', label: 'Income tax', color: COLORS.rose },
                        { key: 'other', label: 'Other deductions', color: COLORS.sun },
                        { key: 'absence', label: 'Days not worked', color: COLORS.sprout },
                      ]} />}
              </motion.div>
              <div>
                <p className="mb-3 text-[13px] font-semibold text-ink-2">{asLines ? 'Lines' : 'Where the gross pay goes'}</p>
                <Legend items={asLines
                  ? [{ label: 'Gross pay', color: COLORS.ink3 }, { label: 'Net pay', color: COLORS.leaf }]
                  : [{ label: 'Net pay', color: COLORS.leaf }, { label: 'Income tax', color: COLORS.rose }, { label: 'Other deductions', color: COLORS.sun }, { label: 'Days not worked', color: COLORS.sprout }]} />
                <p className="mt-5 flex items-start gap-2 text-[12.5px] text-ink-3"><Lock size={13} className="mt-0.5 shrink-0" />Only HR sees this chart. It reads V_PAYROLL_MONTHLY.</p>
              </div>
            </div>
          )}
        </Card>
      )}

      <Card className="mt-5">
        <SectionTitle icon={CalendarCheck} action={<Toggle checked={asRate} onChange={setAsRate} label="Show as a rate" />}>Attendance by month</SectionTitle>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_200px]">
          <motion.div key={String(asRate)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
            {asRate
              ? <LinesChart data={attendance} xKey="month" height={300} format={(v) => `${v}%`}
                  series={[{ key: 'rate', label: 'Attendance rate', color: COLORS.leaf }, { key: 'onTime', label: 'On time', color: COLORS.ink3 }]} />
              : <StackedBars data={attendance} xKey="month" height={300} barSize={46}
                  series={[
                    { key: 'present', label: ATTENDANCE.PRESENT.label, color: ATTENDANCE.PRESENT.color },
                    { key: 'late', label: ATTENDANCE.LATE.label, color: ATTENDANCE.LATE.color },
                    { key: 'halfDay', label: ATTENDANCE.HALF_DAY.label, color: ATTENDANCE.HALF_DAY.color },
                    { key: 'onLeave', label: ATTENDANCE.LEAVE.label, color: ATTENDANCE.LEAVE.color },
                    { key: 'absent', label: ATTENDANCE.ABSENT.label, color: ATTENDANCE.ABSENT.color },
                  ]} />}
          </motion.div>
          <div>
            <p className="mb-3 text-[13px] font-semibold text-ink-2">{asRate ? 'Share of marked days' : 'Days, all people together'}</p>
            <Legend items={asRate
              ? [{ label: 'Attendance rate', color: COLORS.leaf }, { label: 'On time', color: COLORS.ink3 }]
              : (['PRESENT', 'LATE', 'HALF_DAY', 'LEAVE', 'ABSENT'] as const).map((s) => ({ label: ATTENDANCE[s].label, color: ATTENDANCE[s].color }))} />
          </div>
        </div>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card>
          <SectionTitle icon={TreePalm}>Time off by kind</SectionTitle>
          {leaveSlices.length === 0 ? <Empty icon={TreePalm} title="No leave taken" /> : (
            <div className="flex flex-col items-center gap-5">
              <Donut data={leaveSlices} size={170} thickness={24}
                center={<div><p className="display text-2xl">{leaveDays}</p><p className="text-[11.5px] text-ink-3">days</p></div>} />
              <Legend className="grid w-full gap-2" items={r.leaveByType.map((l) => ({ label: LEAVE[l.leaveType].label, color: LEAVE[l.leaveType].color, value: `${l.days} days, ${l.requests} requests` }))} />
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle icon={Users}>People by department</SectionTitle>
          <RankBars data={r.headcount} labelKey="deptName" valueKey="headcount" color={COLORS.leaf} />
          <div className="mt-4 rounded-xl bg-mist p-3.5">
            <div className="mb-1.5 flex justify-between text-[13px]"><span>{women} women</span><span>{men} men</span></div>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-fog">
              <motion.div className="h-full bg-rose" initial={{ width: 0 }} animate={{ width: `${(women / Math.max(women + men, 1)) * 100}%` }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
              <div className="h-full flex-1 bg-sky" />
            </div>
          </div>
        </Card>

        <Card>
          <SectionTitle icon={AlarmClock}>Late and absent</SectionTitle>
          <p className="-mt-2 mb-2 text-[12.5px] text-ink-3">The last three months</p>
          <ul>
            {r.ranking.filter((p) => p.late + p.absent > 0).map((p, i) => (
              <motion.li key={p.empId} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.05 }}
                className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                <Avatar id={p.empId} gender={p.gender} size={36} />
                <div className="min-w-0 flex-1">
                  <Link to={`/people/${p.empId}?tab=attendance`} className="block truncate font-semibold text-link hover:underline">{p.fullName}</Link>
                  <p className="truncate text-[12.5px] text-ink-2">{p.deptName}</p>
                </div>
                <div className="text-right text-[12.5px]">
                  <p className="font-semibold text-[#a56a00]">{p.late} late</p>
                  <p className={p.absent ? 'font-semibold text-[#b3283f]' : 'text-ink-3'}>{p.absent} absent</p>
                </div>
              </motion.li>
            ))}
          </ul>
        </Card>
      </div>

      {isHr && r.payrollByDept && r.payrollByDept.length > 0 && (
        <Rise>
          <Card className="mt-5">
            <SectionTitle icon={CircleDollarSign}>Net pay by department{lastPaid ? `, ${fmtMonth(lastPaid.payMonth)}` : ''}</SectionTitle>
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <RankBars data={r.payrollByDept} labelKey="deptName" valueKey="net" color={COLORS.sprout} format={money} />
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Department</th><th className="right">People</th><th className="right">Average basic</th><th className="right">Net pay</th></tr></thead>
                  <tbody>
                    {r.payrollByDept.map((dept, i) => (
                      <tr key={dept.deptName}>
                        <td><span className="flex items-center gap-2.5"><span className="size-2.5 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{dept.deptName}</span></td>
                        <td className="right num">{dept.people}</td>
                        <td className="right num text-ink-2">{money(dept.avgBasic)}</td>
                        <td className="right num font-semibold text-leaf-700">{money(dept.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>
        </Rise>
      )}
    </Page>
  );
}
