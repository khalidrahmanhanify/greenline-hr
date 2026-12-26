import {
  CalendarClock, CalendarDays, CircleDollarSign, ClipboardCheck, Inbox, Network, DoorOpen, Send, Timer, TreePalm, Users,
  UserRoundCheck, UserRoundX, AlarmClock, type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Donut, Legend, Ring, TrendChart } from '../components/charts';
import { ApprovalRow, OutRow, RequestRow, RequestTimeOff } from '../components/leave';
import { useHome } from '../components/Shell';
import {
  Button, Card, CardTitle, CountUp, Empty, IconButton, IconTile, Money, Page, Pill, Problem, Rise, Segmented, Select, Skeleton, spring, Swap,
} from '../components/ui';
import { useClock } from '../lib/actions';
import { useAuth, useMe, useTicker } from '../lib/auth';
import { addMonths, cx, fmtDate, fmtHours, fmtMonth, fmtTime, toDate } from '../lib/format';
import { ATTENDANCE, CHART_COLORS, LEAVE, LEAVE_TYPES, PAYROLL_STATUS } from '../lib/meta';
import type { HomeData, LeaveType } from '../lib/types';

const WORK_DAY_HOURS = 8;

// ------------------------------------------------------------------ time off card

function TimeOffCard({ data, onRequest }: { data: HomeData; onRequest: (type: LeaveType) => void }) {
  const navigate = useNavigate();
  const shown = data.balances.filter((b) => b.leaveType === 'ANNUAL' || b.leaveType === 'SICK');
  return (
    <Card>
      <CardTitle icon={CalendarDays}>Time Off</CardTitle>
      <div className="grid grid-cols-2 gap-2 pt-1 pb-5">
        {shown.map((b) => {
          const Icon = LEAVE[b.leaveType].icon;
          return (
            <button key={b.leaveType} type="button" onClick={() => onRequest(b.leaveType)}
              className="group rounded-2xl py-2 text-center transition-colors hover:bg-mist">
              <span className="text-[13px] text-ink-2">{LEAVE[b.leaveType].short}</span>
              <span className="display mt-1 flex items-center justify-center gap-2 text-[30px] text-leaf-700">
                <Icon size={22} strokeWidth={2.2} className="transition-transform group-hover:-rotate-12" />
                <CountUp value={b.remainingDays ?? 0} />
              </span>
              <span className="text-[12.5px] text-ink-3">days available</span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2.5">
        <Button variant="outline" icon={Send} grow onClick={() => onRequest('ANNUAL')}>Request Time Off</Button>
        <IconButton icon={CalendarClock} label="All my time off" tone="outline" size={40} onClick={() => navigate('/time-off')} />
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ clock card

function hoursBetween(from: string, to: Date) {
  return Math.max(0, (to.getTime() - toDate(from).getTime()) / 3_600_000);
}

export function MyTimeCard({ data, className }: { data: HomeData; className?: string }) {
  const { clockIn, clockOut } = useClock();
  const today = data.today;
  const running = !!today?.checkIn && !today.checkOut;
  const now = useTicker(running);
  const hours = today?.checkIn ? (today.checkOut ? today.hoursWorked ?? 0 : hoursBetween(today.checkIn, now)) : 0;
  const onLeave = today && !today.checkIn;

  return (
    <Card className={className}>
      <CardTitle icon={Timer} action={today && <Pill tone={ATTENDANCE[today.status].tone} dot>{ATTENDANCE[today.status].label}</Pill>}>My Time</CardTitle>
      <div className="flex items-center gap-5">
        <Ring value={hours / WORK_DAY_HOURS} size={112} stroke={10} color={today?.status === 'LATE' ? '#e9a51c' : '#2e7918'}>
          <div>
            <p className="display num text-[22px] leading-none text-leaf-700">{fmtHours(hours).replace(' ', '\u00a0')}</p>
            <p className="mt-1 text-[11.5px] text-ink-3">of {WORK_DAY_HOURS}h</p>
          </div>
        </Ring>
        <div className="min-w-0 flex-1">
          {onLeave ? (
            <>
              <p className="font-semibold">{today.status === 'LEAVE' ? 'You are on leave today' : 'Marked absent today'}</p>
              <p className="mt-0.5 text-[13px] text-ink-2">{today.note ?? 'Nothing to clock.'}</p>
            </>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13.5px]">
              <dt className="text-ink-2">In</dt><dd className="num font-semibold">{fmtTime(today?.checkIn)}</dd>
              <dt className="text-ink-2">Out</dt><dd className="num font-semibold">{fmtTime(today?.checkOut)}</dd>
            </dl>
          )}
          {!onLeave && (
            <div className="mt-3.5">
              {!today && <Button variant="primary" icon={Timer} full loading={clockIn.isPending} onClick={() => clockIn.mutate()}>Clock In</Button>}
              {running && <Button variant="outline" icon={Timer} full loading={clockOut.isPending} onClick={() => clockOut.mutate()}>Clock Out</Button>}
              {today?.checkOut && <p className="text-[13px] text-ink-2">Done for today. {data.workingDay ? '' : 'Enjoy the day off.'}</p>}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ the tabbed card

type FeedTab = 'approvals' | 'out' | 'mine';

function Feed({ data, onRequest }: { data: HomeData; onRequest: () => void }) {
  const me = useMe();
  const { today } = useAuth();
  const canApprove = me.level !== 'EMPLOYEE';
  const [tab, setTab] = useState<FeedTab>(canApprove && data.approvals.length > 0 ? 'approvals' : 'out');
  const outNow = data.whosOut.filter((o) => o.startDate <= today);
  const comingUp = data.whosOut.filter((o) => o.startDate > today);

  return (
    <Card className="flex min-h-[420px] flex-col">
      <div className="mb-2 flex items-center justify-between gap-3">
        <Segmented<FeedTab>
          id="home-feed" value={tab} onChange={setTab}
          items={[
            ...(canApprove ? [{ value: 'approvals' as const, label: 'Approvals', icon: ClipboardCheck, count: data.approvals.length }] : []),
            { value: 'out', label: "Who's Out", icon: DoorOpen, count: outNow.length },
            { value: 'mine', label: 'My Requests', icon: Inbox },
          ]}
        />
        <Link to="/time-off" className="text-[13px] font-semibold text-link hover:underline">See all</Link>
      </div>

      <Swap id={tab} className="flex-1">
          {tab === 'approvals' && (
            data.approvals.length === 0
              ? <Empty icon={ClipboardCheck} title="Nothing to approve">New requests from your people land here.</Empty>
              : <ul><AnimatePresence initial={false}>{data.approvals.map((r) => <ApprovalRow key={r.leaveId} request={r} />)}</AnimatePresence></ul>
          )}
          {tab === 'out' && (
            data.whosOut.length === 0
              ? <Empty icon={DoorOpen} title="Everybody is in">Nobody is away in the next two weeks.</Empty>
              : <>
                  {outNow.length > 0 && <><p className="mt-3 text-[13px] font-semibold text-ink-2">Out today</p><ul>{outNow.map((o) => <OutRow key={o.leaveId} item={o} />)}</ul></>}
                  {comingUp.length > 0 && <><p className="mt-4 text-[13px] font-semibold text-ink-2">Coming up</p><ul>{comingUp.map((o) => <OutRow key={o.leaveId} item={o} />)}</ul></>}
                </>
          )}
          {tab === 'mine' && (
            data.myRequests.length === 0
              ? <Empty icon={TreePalm} title="No requests yet" action={<Button variant="primary" icon={Send} onClick={onRequest}>Request Time Off</Button>}>Ask for a day off and follow it here.</Empty>
              : <ul>{data.myRequests.map((r) => <RequestRow key={r.leaveId} request={r} />)}</ul>
          )}
      </Swap>
    </Card>
  );
}

// ------------------------------------------------------------------ small pieces

function StatTile({ icon, value, label, tone }: { icon: LucideIcon; value: number; label: string; tone?: string }) {
  return (
    <Card className="flex items-center gap-3.5 !py-4">
      <IconTile icon={icon} size={44} />
      <div>
        <p className={cx('display text-[24px]', tone ?? 'text-leaf-700')}><CountUp value={value} /></p>
        <p className="text-[13px] text-ink-2">{label}</p>
      </div>
    </Card>
  );
}

function TeamCard({ data }: { data: HomeData }) {
  if (data.team.length === 0) return null;
  return (
    <Card>
      <CardTitle icon={Network}>{data.teamKind === 'reports' ? 'My Direct Reports' : 'My Team'}</CardTitle>
      <div className="flex flex-wrap gap-x-3 gap-y-5 pb-1">
        {data.team.map((p, i) => {
          const out = data.whosOut.some((o) => o.empId === p.empId && o.startDate <= data.now.slice(0, 10));
          return (
            <motion.div key={p.empId} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: 0.25 + i * 0.05 }}>
              <Link to={`/people/${p.empId}`} className="group flex w-[132px] flex-col items-center text-center">
                <motion.span whileHover={{ y: -5, rotate: -2 }} transition={spring} className="relative">
                  <Avatar id={p.empId} gender={p.gender} size={76} className={out ? 'opacity-45 grayscale' : ''} />
                  {out && <span className="absolute -right-2 -bottom-1"><Pill tone="sky">Out</Pill></span>}
                </motion.span>
                <span className="mt-2.5 text-[13.5px] font-semibold group-hover:text-link">{p.fullName}</span>
                <span className="text-[12px] leading-tight text-ink-3">{p.positionTitle}</span>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </Card>
  );
}

function TimeOffUsed({ data }: { data: HomeData }) {
  const me = useMe();
  const { month } = useAuth();
  const [type, setType] = useState<string>('ALL');
  const series = useMemo(() => {
    const months = Array.from({ length: 8 }, (_, i) => addMonths(month, i - 7));
    return months.map((m) => ({
      month: fmtMonth(m, 'MMM'),
      days: data.timeOffUsed.filter((r) => r.month === m && (type === 'ALL' || r.leaveType === type)).reduce((s, r) => s + r.days, 0),
    }));
  }, [data.timeOffUsed, month, type]);
  const scope = me.level === 'ADMIN' ? 'whole company' : me.level === 'MANAGER' ? 'you and your team' : 'you';

  return (
    <Card>
      <CardTitle icon={TreePalm}>Time Off Used</CardTitle>
      <Select
        value={type} onChange={setType}
        options={[{ value: 'ALL', label: 'All kinds of leave' }, ...LEAVE_TYPES.map((t) => ({ value: t, label: LEAVE[t].label, icon: LEAVE[t].icon }))]}
      />
      <div className="mt-3">
        <TrendChart data={series} xKey="month" yKey="days" label="Days taken" height={190} color={type === 'ALL' ? '#63a53c' : LEAVE[type as LeaveType].color} yWidth={26} />
      </div>
      <p className="mt-1 text-[12.5px] text-ink-3">Approved days per month, {scope}.</p>
    </Card>
  );
}

function DepartmentCard({ data }: { data: HomeData }) {
  const total = data.headcount.reduce((s, d) => s + d.headcount, 0);
  const slices = data.headcount.map((d, i) => ({ label: d.deptName, value: d.headcount, color: CHART_COLORS[i % CHART_COLORS.length] }));
  return (
    <Card>
      <CardTitle icon={Users}>Department</CardTitle>
      <div className="flex flex-col items-center gap-5">
        <Donut data={slices} size={176} thickness={26}
          center={<div><Users size={20} className="mx-auto text-ink-3" /><p className="display mt-0.5 text-2xl text-ink">{total}</p><p className="text-[11.5px] text-ink-3">people</p></div>} />
        <Legend className="grid w-full grid-cols-2 gap-x-4 gap-y-1.5" items={slices.map((s) => ({ label: s.label, color: s.color, value: s.value }))} />
      </div>
    </Card>
  );
}

function PayrollCard({ data }: { data: HomeData }) {
  const navigate = useNavigate();
  const p = data.payroll!;
  const status = p.current?.status ?? 'OPEN';
  return (
    <Card className="flex flex-col">
      <CardTitle icon={CircleDollarSign} action={<Pill tone={PAYROLL_STATUS[status].tone} dot>{PAYROLL_STATUS[status].label}</Pill>}>Payroll</CardTitle>
      <p className="display text-[22px] text-ink">{fmtMonth(p.month)}</p>
      <p className="mt-0.5 text-[13.5px] text-ink-2">
        {status === 'OPEN' ? 'The month has not been calculated yet.' : status === 'DRAFT' ? 'Calculated. Check the sheet and finalize it.' : 'Finalized. Payslips are visible to everybody.'}
      </p>
      <div className="my-5 grid gap-3 rounded-2xl bg-mist p-4">
        {p.current && (
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-ink-2">Net pay this month</span>
            <Money value={p.current.totalNet} className="display text-xl text-leaf-700" />
          </div>
        )}
        {p.last && (
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-ink-2">Paid for {fmtMonth(p.last.payMonth, 'MMMM')}</span>
            <Money value={p.last.totalNet} className={cx('font-semibold', !p.current && 'display text-xl text-leaf-700')} />
          </div>
        )}
        {p.last && <p className="text-[12.5px] text-ink-3">{p.last.empCount} people on the last salary sheet</p>}
      </div>
      <Button variant={status === 'FINAL' ? 'outline' : 'primary'} className="mt-auto" full onClick={() => navigate('/payroll')}>
        {status === 'OPEN' ? 'Run Payroll' : status === 'DRAFT' ? 'Continue Payroll' : 'Open Payroll'}
      </Button>
    </Card>
  );
}

function MonthCard({ data }: { data: HomeData }) {
  const me = useMe();
  const get = (s: string) => data.monthAttendance.find((r) => r.status === s)?.days ?? 0;
  const hours = data.monthAttendance.reduce((s, r) => s + r.hours, 0);
  const rows = [
    { label: 'Present', value: get('PRESENT') + get('LATE') + get('HALF_DAY') * 0.5, color: ATTENDANCE.PRESENT.color },
    { label: 'Late', value: get('LATE'), color: ATTENDANCE.LATE.color },
    { label: 'On leave', value: get('LEAVE'), color: ATTENDANCE.LEAVE.color },
    { label: 'Absent', value: get('ABSENT') + get('HALF_DAY') * 0.5, color: ATTENDANCE.ABSENT.color },
  ];
  const most = Math.max(...rows.map((r) => r.value), 1);
  return (
    <Card className="flex flex-col">
      <CardTitle icon={CalendarDays}>This Month</CardTitle>
      <p className="display text-[22px] text-ink">{fmtHours(hours)}</p>
      <p className="mt-0.5 text-[13.5px] text-ink-2">worked in {fmtDate(data.now, 'MMMM')} so far</p>
      <ul className="mt-5 grid gap-3.5">
        {rows.map((r, i) => (
          <li key={r.label}>
            <div className="mb-1.5 flex justify-between text-[13px]"><span className="text-ink-2">{r.label}</span><span className="num font-semibold">{r.value} {r.value === 1 ? 'day' : 'days'}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-fog">
              <motion.div className="h-full rounded-full" style={{ background: r.color }}
                initial={{ width: 0 }} animate={{ width: `${(r.value / most) * 100}%` }} transition={{ duration: 0.9, delay: 0.3 + i * 0.08, ease: [0.16, 1, 0.3, 1] }} />
            </div>
          </li>
        ))}
      </ul>
      <Link to={`/people/${me.empId}?tab=attendance`} className="mt-auto pt-5 text-[13px] font-semibold text-link hover:underline">Open my timesheet</Link>
    </Card>
  );
}

// ------------------------------------------------------------------ page

export function Home() {
  const me = useMe();
  const home = useHome();
  const [requesting, setRequesting] = useState<LeaveType | null>(null);
  const data = home.data;

  if (home.error) return <Problem error={home.error} />;
  if (!data) {
    return (
      <div className="mx-auto grid max-w-[1240px] gap-5">
        <div className="flex items-center gap-5"><Skeleton className="size-[88px] !rounded-3xl" /><div><Skeleton className="mb-2 h-9 w-56" /><Skeleton className="h-4 w-36" /></div></div>
        <div className="grid gap-5 lg:grid-cols-[340px_1fr]"><Skeleton className="h-[420px] !rounded-2xl" /><Skeleton className="h-[420px] !rounded-2xl" /></div>
      </div>
    );
  }

  const board = data.todayBoard;
  return (
    <Page>
      <Rise className="mb-6 flex flex-wrap items-center gap-5">
        <motion.div initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
          <Avatar id={me.empId} gender={me.gender} size={88} />
        </motion.div>
        <div className="flex-1">
          <h1 className="display text-[38px] text-leaf-700">Hi, {me.firstName.split(' ')[0]}</h1>
          <p className="text-ink-2">{me.positionTitle}</p>
        </div>
        <div className="text-right">
          <p className="display text-lg text-ink">{fmtDate(data.now, 'EEEE, MMMM d')}</p>
          <p className="text-[13px] text-ink-2">{data.workingDay ? 'Work day, 8:00 AM to 4:00 PM' : 'Weekly day off'}</p>
        </div>
      </Rise>

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="grid content-start gap-5">
          <TimeOffCard data={data} onRequest={setRequesting} />
          <MyTimeCard data={data} />
        </div>
        <Feed data={data} onRequest={() => setRequesting('ANNUAL')} />
      </div>

      {board && (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile icon={UserRoundCheck} value={board.present} label={me.level === 'ADMIN' ? 'Clocked in today' : 'Of your team clocked in'} />
          <StatTile icon={AlarmClock} value={board.late} label="Came in late" tone={board.late ? 'text-[#a56a00]' : undefined} />
          <StatTile icon={DoorOpen} value={board.onLeave} label="On leave today" />
          <StatTile icon={UserRoundX} value={board.absent} label="Marked absent" tone={board.absent ? 'text-[#b3283f]' : undefined} />
        </div>
      )}

      <div className="mt-5"><TeamCard data={data} /></div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <TimeOffUsed data={data} />
        <DepartmentCard data={data} />
        {data.payroll ? <PayrollCard data={data} /> : <MonthCard data={data} />}
      </div>

      <RequestTimeOff open={requesting !== null} initialType={requesting ?? 'ANNUAL'} onClose={() => setRequesting(null)} />
    </Page>
  );
}
