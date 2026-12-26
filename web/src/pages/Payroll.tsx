import { useMutation, useQuery } from '@tanstack/react-query';
import confetti from 'canvas-confetti';
import {
  AlarmClock, BadgeCheck, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CircleDollarSign,
  Coins, Database, Download, Info, Landmark, LoaderCircle, RotateCcw, Search, UserRoundCheck, Users, X, type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { LeafMark } from '../components/Logo';
import { PayslipModal } from '../components/pay';
import { Button, Card, Confirm, CountUp, Empty, IconTile, notify, Page, PageHeader, Pill, Problem, Rise, Select, Skeleton, spring, Swap } from '../components/ui';
import { useRefreshAll } from '../lib/actions';
import { api, errorText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cx, fmtDate, fmtMonth, fmtRange, money, persons, plural } from '../lib/format';
import { CURRENCY, PAYROLL_STATUS } from '../lib/meta';
import type { PayrollMonth, Payslip } from '../lib/types';

interface Period {
  month: string;
  status: 'FINAL' | 'DRAFT' | 'OPEN' | 'UPCOMING';
  empCount: number | null;
  totalGross: number | null;
  totalNet: number | null;
}

interface Detail {
  month: string;
  summary: PayrollMonth | null;
  rows: Payslip[];
  info: {
    workingDays: number; monthEnd: string; future: number; isCurrent: number; people: number; newHires: number;
    pendingLeave: number; unpaidLeave: number; absences: number; oneOffAllowances: number; endingDeductions: number;
  };
  unmarked: { days: number; people: number };
}

// ------------------------------------------------------------------ the row of months

function PeriodTiles({ periods, value, onChange }: { periods: Period[]; value: string; onChange: (m: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [value, periods.length]);
  const nudge = (dir: number) => scroller.current?.scrollBy({ left: dir * 360, behavior: 'smooth' });
  const dot = { FINAL: 'bg-leaf-500', DRAFT: 'bg-sun', OPEN: 'bg-[#bdbab3]', UPCOMING: 'bg-[#dedcd6]' };

  return (
    <Rise className="flex items-center gap-2">
      <button type="button" aria-label="Earlier months" onClick={() => nudge(-1)} className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-white text-ink-2 shadow-card hover:bg-fog"><ChevronLeft size={18} /></button>
      <div ref={scroller} className="flex flex-1 gap-3 overflow-x-auto px-1 py-2 [scrollbar-width:none]">
        {periods.map((p, i) => {
          const active = p.month === value;
          return (
            <motion.button
              key={p.month} type="button" data-active={active} onClick={() => onChange(p.month)}
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: i * 0.04 }}
              whileHover={{ y: -3 }} whileTap={{ scale: 0.97 }}
              className={cx('relative flex w-[132px] shrink-0 flex-col items-start rounded-2xl bg-white p-3.5 text-left shadow-card', p.status === 'UPCOMING' && 'opacity-60')}
            >
              {active && <motion.span layoutId="period-ring" transition={spring} className="absolute inset-0 rounded-2xl ring-2 ring-leaf-600" />}
              <span className={cx('display grid h-[52px] w-[60px] place-items-center rounded-xl text-[19px] transition-colors', active ? 'bg-leaf-600 text-white' : 'bg-mist text-ink')}>
                {fmtMonth(p.month, 'MMM')}
              </span>
              <span className="mt-2.5 text-[13.5px] font-semibold text-leaf-700">{fmtMonth(p.month, 'MMMM')}</span>
              <span className="flex items-center gap-1.5 text-[12px] text-ink-2">
                <span className={cx('size-1.5 rounded-full', dot[p.status])} />
                {p.month.slice(0, 4)}, {PAYROLL_STATUS[p.status].label.toLowerCase()}
              </span>
            </motion.button>
          );
        })}
      </div>
      <button type="button" aria-label="Later months" onClick={() => nudge(1)} className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-white text-ink-2 shadow-card hover:bg-fog"><ChevronRight size={18} /></button>
    </Rise>
  );
}

// ------------------------------------------------------------------ reminders

interface Reminder { key: string; ok: boolean; tone: 'warn' | 'info' | 'ok'; text: string; to?: string; cta?: string }

function reminders(d: Detail): Reminder[] {
  const list: Reminder[] = [];
  const i = d.info;
  list.push(i.pendingLeave > 0
    ? { key: 'leave', ok: false, tone: 'warn', text: `${plural(i.pendingLeave, 'leave request')} for this month ${i.pendingLeave === 1 ? 'is' : 'are'} still waiting for a decision`, to: '/time-off', cta: 'Decide' }
    : { key: 'leave', ok: true, tone: 'ok', text: 'No leave request is waiting for a decision' });
  list.push(d.unmarked.days > 0
    ? { key: 'att', ok: false, tone: 'warn', text: `${plural(d.unmarked.days, 'working day')} of ${persons(d.unmarked.people)} ${d.unmarked.days === 1 ? 'has' : 'have'} no attendance record and will be paid as worked`, to: '/attendance', cta: 'Check' }
    : { key: 'att', ok: true, tone: 'ok', text: 'Every working day so far has an attendance record' });
  if (i.absences > 0) list.push({ key: 'abs', ok: false, tone: 'info', text: `${plural(i.absences, 'absent day')} will be taken off at the daily rate` });
  if (i.unpaidLeave > 0) list.push({ key: 'unpaid', ok: false, tone: 'info', text: `${plural(i.unpaidLeave, 'unpaid leave request')} ${i.unpaidLeave === 1 ? 'lowers' : 'lower'} the pay of this month` });
  if (i.newHires > 0) list.push({ key: 'hire', ok: false, tone: 'info', text: `${plural(i.newHires, 'new hire')} this month ${i.newHires === 1 ? 'is' : 'are'} paid from the hire date on` });
  if (i.oneOffAllowances > 0) list.push({ key: 'bonus', ok: false, tone: 'info', text: `${plural(i.oneOffAllowances, 'one-off payment')} (bonus or overtime) ${i.oneOffAllowances === 1 ? 'is' : 'are'} included` });
  if (i.endingDeductions > 0) list.push({ key: 'ded', ok: false, tone: 'info', text: `${plural(i.endingDeductions, 'deduction')} ${i.endingDeductions === 1 ? 'ends' : 'end'} with this month` });
  return list;
}

function Reminders({ detail }: { detail: Detail }) {
  const items = reminders(detail);
  const icon = { warn: CircleAlert, info: Info, ok: CircleCheck };
  const color = { warn: 'text-[#b06f00]', info: 'text-sky', ok: 'text-leaf-600' };
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 text-[14.5px] font-semibold text-leaf-700"><AlarmClock size={16} />{detail.summary ? 'What this run took into account' : 'Before you run it'}</h3>
      <ul>
        {items.map((r, i) => {
          const Icon = icon[r.tone];
          return (
            <motion.li key={r.key} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.05 }}
              className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
              <Icon size={18} className={cx('shrink-0', color[r.tone])} />
              <span className={cx('flex-1 text-[13.5px]', r.ok && 'text-ink-3 line-through decoration-[#c9c6bf]')}>{r.text}</span>
              {r.to && <Link to={r.to} className="text-[13px] font-semibold text-link hover:underline">{r.cta}</Link>}
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ the run, step by step

const STEPS = [
  { label: 'Reading the attendance sheet', icon: CalendarDays },
  { label: 'Counting approved leave, paid and unpaid', icon: CalendarRange },
  { label: 'Adding allowances', icon: Coins },
  { label: 'Taking off absence, tax and deductions', icon: Landmark },
  { label: 'Writing the salary sheet', icon: Database },
];

type RunState = { phase: 'running' | 'done' | 'failed'; step: number; result?: { empCount: number; totalNet: number }; error?: string };

function RunOverlay({ month, state, onClose }: { month: string; state: RunState | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {state && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-[#12240c]/60 p-6 backdrop-blur-md"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div role="dialog" aria-label="Running payroll" aria-live="polite"
            initial={{ opacity: 0, scale: 0.9, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26 }}
            className="w-full max-w-[480px] overflow-hidden rounded-[28px] bg-white shadow-pop">
            <div className="relative overflow-hidden bg-leaf-700 px-7 pt-7 pb-6 text-white" style={{ backgroundImage: 'radial-gradient(120% 120% at 0% 0%, #2e7918, #1c5010)' }}>
              <motion.div aria-hidden="true" className="absolute -top-6 -right-6 text-white/10"
                animate={state.phase === 'running' ? { rotate: 360 } : { rotate: 20 }} transition={state.phase === 'running' ? { duration: 9, repeat: Infinity, ease: 'linear' } : { type: 'spring' }}>
                <LeafMark size={150} vein="rgb(21 61 12 / 0.5)" />
              </motion.div>
              <p className="relative text-[13px] text-white/75">PKG_PAYROLL.RUN_PAYROLL</p>
              <h2 className="display relative mt-1 text-[26px]">
                {state.phase === 'done' ? `${fmtMonth(month)} is calculated` : state.phase === 'failed' ? 'Oracle stopped the run' : `Running ${fmtMonth(month)}`}
              </h2>
              <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-white/20">
                <motion.div className="h-full rounded-full bg-white" initial={{ width: '4%' }}
                  animate={{ width: `${state.phase === 'done' ? 100 : Math.min(96, ((state.step + 0.5) / STEPS.length) * 100)}%` }}
                  transition={{ duration: 0.5, ease: 'easeOut' }} />
              </div>
            </div>

            <div className="px-7 py-5">
              {state.phase === 'failed' ? (
                <div className="flex items-start gap-3 rounded-2xl bg-[#fdecef] p-4 text-[#8f1f33]">
                  <X size={18} className="mt-0.5 shrink-0" /><p className="font-medium">{state.error}</p>
                </div>
              ) : (
                <ul className="grid gap-2.5">
                  {STEPS.map((s, i) => {
                    const done = state.phase === 'done' || i < state.step;
                    const active = state.phase === 'running' && i === state.step;
                    return (
                      <li key={s.label} className={cx('flex items-center gap-3 text-[14px] transition-colors', done ? 'text-ink' : active ? 'font-semibold text-leaf-700' : 'text-ink-3')}>
                        <span className={cx('grid size-7 shrink-0 place-items-center rounded-full transition-colors', done ? 'bg-leaf-600 text-white' : active ? 'bg-leaf-50 text-leaf-700' : 'bg-fog text-ink-3')}>
                          {done ? <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 16 }}><Check size={15} strokeWidth={3} /></motion.span>
                            : active ? <LoaderCircle size={15} className="animate-spin" /> : <s.icon size={14} />}
                        </span>
                        {s.label}
                      </li>
                    );
                  })}
                </ul>
              )}

              <AnimatePresence>
                {state.phase === 'done' && state.result && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} transition={{ delay: 0.15 }} className="overflow-hidden">
                    <div className="mt-5 grid grid-cols-[auto_1fr] items-center gap-4 rounded-2xl bg-leaf-50 p-4">
                      <IconTile icon={UserRoundCheck} tone="white" size={46} />
                      <div>
                        <p className="text-[13px] text-ink-2">{state.result.empCount} people will be paid</p>
                        <p className="display text-[26px] text-leaf-700"><span className="mr-1.5 text-base font-medium opacity-60">{CURRENCY}</span><CountUp value={state.result.totalNet} duration={1.4} /></p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {state.phase !== 'running' && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-5">
                  <Button variant={state.phase === 'done' ? 'primary' : 'outline'} full onClick={onClose}>{state.phase === 'done' ? 'See the Salary Sheet' : 'Close'}</Button>
                </motion.div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------ the salary sheet

function exportCsv(month: string, rows: Payslip[]) {
  const head = ['Employee #', 'Name', 'Department', 'Position', 'Working days', 'Present', 'Paid leave', 'Unpaid leave', 'Absent',
    'Basic salary', 'Allowances', 'Gross pay', 'Days not worked', 'Income tax', 'Other deductions', 'Net pay', 'Bank account'];
  const body = rows.map((r) => [r.empId, r.fullName, r.deptName, r.positionTitle, r.workingDays, r.daysPresent, r.daysPaidLeave, r.daysUnpaidLeave, r.daysAbsent,
    r.basicSalary, r.totalAllowances, r.grossPay, r.absenceDeduction, r.incomeTax, r.otherDeductions, r.netPay, r.bankAccount ?? '']);
  const csv = [head, ...body].map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `salary-sheet-${month}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function SalarySheet({ detail }: { detail: Detail }) {
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('all');
  const [viewing, setViewing] = useState<number | null>(null);
  const s = detail.summary!;
  const depts = useMemo(() => [...new Set(detail.rows.map((r) => r.deptName))], [detail.rows]);
  const shown = detail.rows.filter((r) => (dept === 'all' || r.deptName === dept) && (!search.trim() || r.fullName.toLowerCase().includes(search.trim().toLowerCase())));
  const total = (pick: (r: Payslip) => number) => shown.reduce((sum, r) => sum + pick(r), 0);

  return (
    <Card pad={false}>
      <div className="grid gap-6 border-b border-line p-6 lg:grid-cols-[auto_1fr]">
        <div className="text-center lg:pr-8 lg:text-left">
          <p className="text-[13px] font-semibold text-ink-2">Total net pay</p>
          <p className="display text-[40px] text-leaf-700"><span className="mr-2 text-xl font-medium opacity-60">{CURRENCY}</span><CountUp value={s.totalNet} duration={1.2} /></p>
          <p className="text-[13px] text-ink-3">for {persons(s.empCount)}, {fmtMonth(detail.month)}</p>
        </div>
        <dl className="grid grid-cols-2 content-center gap-3 sm:grid-cols-5">
          {[
            ['Basic salaries', s.totalBasic], ['Allowances', s.totalAllowances], ['Days not worked', -s.totalAbsence],
            ['Income tax', -s.totalTax], ['Other deductions', -s.totalOther],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-xl border border-line px-3.5 py-2.5">
              <dt className="text-[12.5px] text-ink-2">{label}</dt>
              <dd className={cx('num font-semibold', (value as number) < 0 && 'text-[#b3283f]')}>{(value as number) < 0 ? '− ' : ''}{money(Math.abs(value as number))}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-wrap items-center gap-3 px-5 pt-4">
        <div className="flex h-9 w-60 items-center gap-2 rounded-full border border-line bg-white px-3.5 focus-within:border-leaf-500">
          <Search size={15} className="text-ink-3" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name" aria-label="Search by name" className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-ink-3" />
        </div>
        <div className="w-56"><Select size="sm" value={dept} onChange={setDept} options={[{ value: 'all', label: 'All departments' }, ...depts.map((d) => ({ value: d, label: d }))]} /></div>
        <span className="flex items-center gap-1.5 text-[13px] text-ink-2"><Users size={15} />{shown.length}</span>
        <Button size="sm" icon={Download} className="ml-auto" onClick={() => exportCsv(detail.month, shown)}>Export CSV</Button>
      </div>

      <div className="overflow-x-auto p-5 pt-3">
        <table className="table">
          <thead>
            <tr>
              <th>Employee</th><th className="right">Days</th><th className="right">Basic salary</th><th className="right">Allowances</th>
              <th className="right">Gross pay</th><th className="right">Not worked</th><th className="right">Tax</th><th className="right">Deductions</th><th className="right">Net pay</th>
            </tr>
          </thead>
          <tbody>
            <tr className="font-semibold">
              <td>Total</td><td />
              <td className="right num">{money(total((r) => r.basicSalary))}</td>
              <td className="right num">{money(total((r) => r.totalAllowances))}</td>
              <td className="right num">{money(total((r) => r.grossPay))}</td>
              <td className="right num">{money(total((r) => r.absenceDeduction))}</td>
              <td className="right num">{money(total((r) => r.incomeTax))}</td>
              <td className="right num">{money(total((r) => r.otherDeductions))}</td>
              <td className="right num text-leaf-700">{money(total((r) => r.netPay))}</td>
            </tr>
            {shown.map((r, i) => {
              const header = i === 0 || shown[i - 1].deptName !== r.deptName;
              const lost = r.daysAbsent + r.daysUnpaidLeave + r.daysNotEmployed;
              return (
                <Fragment key={r.payrollId}>
                  {header && <tr><td colSpan={9} className="!border-b-0 !pt-5 !pb-1 text-[13px] font-semibold text-leaf-700">{r.deptName}</td></tr>}
                  <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.012, 0.3) }}
                    onClick={() => setViewing(r.empId)} className="cursor-pointer transition-colors hover:bg-mist">
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar id={r.empId} gender={r.gender} size={36} />
                        <div><p className="font-semibold text-link">{r.fullName}</p><p className="text-[12.5px] text-ink-2">{r.positionTitle}</p></div>
                      </div>
                    </td>
                    <td className="right num text-ink-2">{r.workingDays - lost}<span className="text-ink-3"> / {r.workingDays}</span></td>
                    <td className="right num">{money(r.basicSalary)}</td>
                    <td className="right num text-ink-2">{money(r.totalAllowances)}</td>
                    <td className="right num">{money(r.grossPay)}</td>
                    <td className={cx('right num', r.absenceDeduction > 0 ? 'text-[#b3283f]' : 'text-ink-3')}>{money(r.absenceDeduction)}</td>
                    <td className="right num text-ink-2">{money(r.incomeTax)}</td>
                    <td className="right num text-ink-2">{money(r.otherDeductions)}</td>
                    <td className="right num font-semibold text-leaf-700">{money(r.netPay)}</td>
                  </motion.tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <PayslipModal target={viewing ? { empId: viewing, month: detail.month } : null} onClose={() => setViewing(null)} />
    </Card>
  );
}

// ------------------------------------------------------------------ page

function Fact({ icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <li className="flex items-center gap-3">
      <IconTile icon={icon} size={34} />
      <span><span className="block text-[13.5px] font-semibold">{value}</span><span className="block text-[12px] text-ink-3">{label}</span></span>
    </li>
  );
}

function celebrate() {
  const colors = ['#2e7918', '#7cb518', '#b9e37a', '#e9a51c', '#ffffff'];
  confetti({ particleCount: 110, spread: 80, origin: { y: 0.3 }, colors, scalar: 1.05 });
  window.setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 70, origin: { x: 0, y: 0.6 }, colors }), 180);
  window.setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 70, origin: { x: 1, y: 0.6 }, colors }), 300);
}

export function Payroll() {
  const auth = useAuth();
  const refresh = useRefreshAll();
  const [month, setMonth] = useState(auth.month);
  const [run, setRun] = useState<RunState | null>(null);
  const [confirm, setConfirm] = useState<'finalize' | 'reopen' | null>(null);

  const periods = useQuery({ queryKey: ['payroll-periods'], queryFn: () => api.get<{ current: string; periods: Period[] }>('/payroll/periods') });
  const detail = useQuery({ queryKey: ['payroll', month], queryFn: () => api.get<Detail>(`/payroll/${month}`) });

  /** Calls the procedure and walks through the steps while Oracle works. */
  async function runPayroll() {
    setRun({ phase: 'running', step: 0 });
    const call = api.post<{ empCount: number; totalNet: number }>(`/payroll/${month}/run`);
    call.catch(() => {}); // handled below
    for (let step = 1; step < STEPS.length; step += 1) {
      await new Promise((r) => window.setTimeout(r, 520));
      setRun((s) => (s && s.phase === 'running' ? { ...s, step } : s));
    }
    await new Promise((r) => window.setTimeout(r, 520));
    try {
      const result = await call;
      setRun({ phase: 'done', step: STEPS.length, result });
      refresh();
    } catch (err) {
      setRun({ phase: 'failed', step: 0, error: errorText(err) });
    }
  }

  const finalize = useMutation({
    mutationFn: () => api.post(`/payroll/${month}/finalize`),
    onSuccess: () => { setConfirm(null); celebrate(); notify.done(`${fmtMonth(month)} is finalized`, 'Everybody can open their payslip now.'); refresh(); },
    onError: (err) => { setConfirm(null); notify.failed(err); },
  });
  const reopen = useMutation({
    mutationFn: () => api.post(`/payroll/${month}/reopen`),
    onSuccess: () => { setConfirm(null); notify.done(`${fmtMonth(month)} is a draft again`, 'Payslips of this month are hidden until you finalize it.'); refresh(); },
    onError: (err) => { setConfirm(null); notify.failed(err); },
  });

  const d = detail.data;
  const status: Period['status'] = d ? (d.summary?.status ?? (d.info.future ? 'UPCOMING' : 'OPEN')) : 'OPEN';

  return (
    <Page>
      <PageHeader title="Payroll" sub="One salary sheet per month, calculated inside Oracle from attendance, leave, allowances and deductions." />

      {periods.error ? <Problem error={periods.error} /> : !periods.data ? <Skeleton className="h-36 !rounded-2xl" />
        : <PeriodTiles periods={periods.data.periods} value={month} onChange={setMonth} />}

      <Swap id={month} y={10} className="mt-5 grid gap-5">
          {detail.error ? <Problem error={detail.error} /> : !d ? <Skeleton className="h-72 !rounded-2xl" /> : (
            <>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="rounded-2xl bg-white p-6 shadow-card">
                  <div className="flex flex-wrap items-center gap-4">
                    <IconTile icon={CircleDollarSign} size={48} />
                    <div className="flex-1">
                      <h2 className="display text-[24px] text-leaf-700">{fmtMonth(month)} Payroll</h2>
                      <p className="text-[13.5px] text-ink-2">Monthly, {d.info.workingDays} working days</p>
                    </div>
                    <Pill tone={PAYROLL_STATUS[status].tone} dot>{PAYROLL_STATUS[status].label}</Pill>
                  </div>

                  <div className="my-5 grid gap-3 sm:grid-cols-3">
                    {[
                      { icon: Users, value: d.summary ? `${d.summary.empCount}/${d.info.people}` : String(d.info.people), label: d.summary ? 'People being paid' : 'People to pay' },
                      { icon: Coins, value: d.summary ? `${CURRENCY} ${money(d.summary.totalGross)}` : 'Not calculated', label: 'Gross pay' },
                      { icon: BadgeCheck, value: d.summary ? `${CURRENCY} ${money(d.summary.totalNet)}` : 'Not calculated', label: 'Net pay' },
                    ].map((c) => (
                      <div key={c.label} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-3">
                        <IconTile icon={c.icon} size={36} />
                        <div className="min-w-0"><p className="num truncate font-semibold">{c.value}</p><p className="text-[12.5px] text-ink-2">{c.label}</p></div>
                      </div>
                    ))}
                  </div>

                  {status === 'UPCOMING'
                    ? <p className="rounded-xl bg-mist px-4 py-3 text-[13.5px] text-ink-2">This month has not started. Oracle refuses to run payroll for it.</p>
                    : <Reminders detail={d} />}
                </div>

                <div className="grid content-start gap-3 rounded-2xl bg-white p-5 shadow-card">
                  {status === 'OPEN' && <Button variant="primary" size="lg" full onClick={runPayroll}>Run Payroll</Button>}
                  {status === 'DRAFT' && <>
                    <Button variant="primary" size="lg" full onClick={() => setConfirm('finalize')}>Finalize Payroll</Button>
                    <Button full icon={RotateCcw} onClick={runPayroll}>Calculate Again</Button>
                  </>}
                  {status === 'FINAL' && <Button full icon={RotateCcw} onClick={() => setConfirm('reopen')}>Reopen This Payroll</Button>}
                  {status === 'UPCOMING' && <Button variant="primary" size="lg" full disabled>Run Payroll</Button>}

                  <p className="flex items-start gap-2 text-[12.5px] text-ink-3">
                    <Info size={14} className="mt-0.5 shrink-0" />
                    {status === 'OPEN' ? 'Nothing is paid by running it. You get a draft to check first.'
                      : status === 'DRAFT' ? 'A draft can be calculated as often as you like. Finalizing shows the payslips to everybody.'
                      : status === 'FINAL' ? 'The sheet is locked. Reopen it only to correct a mistake.'
                      : 'Come back when the month has started.'}
                  </p>

                  <ul className="mt-1 grid gap-3 border-t border-line pt-4">
                    <Fact icon={CalendarRange} value="Monthly" label="Pay schedule" />
                    <Fact icon={CalendarDays} value={fmtRange(`${month}-01`, d.info.monthEnd)} label="Pay period" />
                    {d.summary && <Fact icon={Database} value={fmtDate(d.summary.generatedAt, 'MMM d, h:mm a')} label={`Calculated by ${d.rows[0]?.generatedBy ?? 'HR'}`} />}
                    {d.summary?.finalizedAt && <Fact icon={BadgeCheck} value={fmtDate(d.summary.finalizedAt, 'MMM d, h:mm a')} label="Finalized" />}
                  </ul>
                </div>
              </div>

              {d.summary && d.rows.length > 0
                ? <SalarySheet detail={d} />
                : status !== 'UPCOMING' && (
                  <div className="rounded-2xl bg-white shadow-card">
                    <Empty icon={CircleDollarSign} title="No salary sheet yet" action={<Button variant="primary" onClick={runPayroll}>Run Payroll</Button>}>
                      Running the payroll writes one line per employee: basic salary, allowances, absence, tax, deductions and net pay.
                    </Empty>
                  </div>
                )}
            </>
          )}
      </Swap>

      <RunOverlay month={month} state={run} onClose={() => setRun(null)} />
      <Confirm open={confirm === 'finalize'} onClose={() => setConfirm(null)} onConfirm={() => finalize.mutate()} loading={finalize.isPending}
        title={`Finalize ${fmtMonth(month)}?`} confirmLabel="Finalize Payroll">
        The salary sheet is locked and every employee can open the payslip of this month. You can still reopen it later to correct a mistake.
      </Confirm>
      <Confirm open={confirm === 'reopen'} onClose={() => setConfirm(null)} onConfirm={() => reopen.mutate()} loading={reopen.isPending}
        title={`Reopen ${fmtMonth(month)}?`} confirmLabel="Reopen" danger>
        The month becomes a draft again and its payslips are hidden from employees until you finalize it once more.
      </Confirm>
    </Page>
  );
}
