import { useQuery } from '@tanstack/react-query';
import {
  BriefcaseBusiness, Building2, Cake, CalendarDays, CircleUserRound, Clock, Contact, Hash, History, IdCard, KeyRound, Landmark,
  Lock, Mail, MapPin, Pencil, Phone, Send, TreePalm, Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AttendanceCalendar } from '../components/attendance';
import { Avatar } from '../components/Avatar';
import { EmployeeForm } from '../components/EmployeeForm';
import { RequestRow, RequestTimeOff } from '../components/leave';
import { PayTab } from '../components/pay';
import { Button, Card, CountUp, Empty, IconTile, Money, Page, Pill, Problem, Rise, SectionTitle, Skeleton, spring, Swap } from '../components/ui';
import { api } from '../lib/api';
import { useAuth, useMe } from '../lib/auth';
import { cx, fmtDate, tenure } from '../lib/format';
import { LEAVE, LEVEL } from '../lib/meta';
import type { Balance, Employee, LeaveRequest, LeaveType, Person, ProfileData } from '../lib/types';

type Tab = 'personal' | 'job' | 'timeoff' | 'attendance' | 'pay';

// ------------------------------------------------------------------ the green band

function Band({ employee, tabs, tab, onTab, out, onEdit }: {
  employee: Employee; tabs: { value: Tab; label: string }[]; tab: Tab; onTab: (t: Tab) => void; out: boolean; onEdit?: () => void;
}) {
  return (
    <Rise className="relative mt-9">
      <div className="relative rounded-[20px] bg-leaf-600 pr-4 pl-4"
        style={{ backgroundImage: 'linear-gradient(100deg, #2e7918 0%, #256614 100%)' }}>
        {/* Wide screens: name and tabs side by side. Narrower: the tabs get their own row,
            and on a phone that row starts below the portrait. One row always, never wrapped. */}
        <div className="flex min-h-[84px] min-w-0 flex-col justify-end xl:flex-row xl:items-end xl:gap-x-8">
          <div className={cx('ml-[152px] min-w-0 py-3 xl:self-center', onEdit && 'pr-24 xl:pr-0')}>
            <h1 className="display truncate text-[28px] text-white">{employee.fullName}</h1>
            <p className="truncate text-[13.5px] text-white/75">{employee.positionTitle}</p>
          </div>
          <div role="tablist" className={cx('-mx-3.5 mt-7 flex items-end gap-0.5 overflow-x-auto px-3.5 [scrollbar-width:none] md:mt-0 md:ml-[138px] xl:ml-0', onEdit && 'xl:mr-24')}>
            {tabs.map((t) => {
              const active = t.value === tab;
              return (
                <button key={t.value} role="tab" aria-selected={active} type="button" onClick={() => onTab(t.value)}
                  className={cx('relative h-[48px] shrink-0 px-4 text-[15px] font-semibold whitespace-nowrap transition-colors',
                    active ? 'text-leaf-700' : 'text-white/90 hover:text-white')}>
                  {active && (
                    <motion.span layoutId="profile-tab" transition={spring} className="absolute inset-0 rounded-t-[14px] bg-mist">
                      {/* the two little curves that make the tab grow out of the page */}
                      <span className="absolute bottom-0 -left-3.5 size-3.5 bg-[radial-gradient(circle_at_0_0,transparent_14px,var(--color-mist)_14.5px)]" />
                      <span className="absolute -right-3.5 bottom-0 size-3.5 bg-[radial-gradient(circle_at_100%_0,transparent_14px,var(--color-mist)_14.5px)]" />
                    </motion.span>
                  )}
                  <span className="relative">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        {onEdit && <div className="absolute top-3.5 right-4 xl:top-1/2 xl:-translate-y-1/2"><Button variant="white" size="sm" icon={Pencil} onClick={onEdit}>Edit</Button></div>}
      </div>
      <motion.div className="absolute -top-9 left-7" initial={{ scale: 0.5, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 240, damping: 17, delay: 0.1 }}>
        <Avatar id={employee.empId} gender={employee.gender} size={124} ring className={out ? 'grayscale' : ''} />
        {out && <span className="absolute -right-3 bottom-1"><Pill tone="sky" dot>Out</Pill></span>}
      </motion.div>
    </Rise>
  );
}

// ------------------------------------------------------------------ the left column

function VitalRow({ icon: Icon, children }: { icon: typeof Phone; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-[13.5px]">
      <Icon size={15} className="mt-0.5 shrink-0 text-ink-3" />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

function PersonLink({ person }: { person: Person }) {
  return (
    <Link to={`/people/${person.empId}`} className="group flex items-center gap-2.5">
      <Avatar id={person.empId} gender={person.gender} size={36} />
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] font-semibold group-hover:text-link">{person.fullName}</span>
        <span className="block truncate text-[12.5px] text-ink-3">{person.positionTitle}</span>
      </span>
    </Link>
  );
}

function Vitals({ data }: { data: ProfileData }) {
  const { clock } = useAuth();
  const e = data.employee;
  return (
    <Rise className="order-2 grid content-start gap-6 pl-1 lg:order-1">
      <section>
        <h3 className="mb-2.5 text-[13.5px] font-semibold">Vitals</h3>
        <ul className="grid gap-2">
          {e.phone && <VitalRow icon={Phone}>{e.phone}</VitalRow>}
          <VitalRow icon={Mail}><a href={`mailto:${e.email}`} className="text-link hover:underline">{e.email}</a></VitalRow>
          <VitalRow icon={BriefcaseBusiness}>{e.positionTitle}</VitalRow>
          <VitalRow icon={Building2}>{e.deptName}</VitalRow>
          <VitalRow icon={MapPin}>{e.location}</VitalRow>
          <VitalRow icon={Hash}>{e.empId}</VitalRow>
        </ul>
      </section>
      <section className="border-t border-line pt-5">
        <h3 className="mb-2.5 text-[13.5px] font-semibold">Hire Date</h3>
        <ul className="grid gap-2">
          <VitalRow icon={CalendarDays}>{fmtDate(e.hireDate)}<span className="block text-[12.5px] text-ink-3">{tenure(e.hireDate, clock())}</span></VitalRow>
        </ul>
      </section>
      {data.manager && (
        <section className="border-t border-line pt-5">
          <h3 className="mb-2.5 text-[13.5px] font-semibold">Manager</h3>
          <PersonLink person={data.manager} />
        </section>
      )}
      {data.reports.length > 0 && (
        <section className="border-t border-line pt-5">
          <h3 className="mb-2.5 text-[13.5px] font-semibold">Direct Reports</h3>
          <div className="grid gap-2.5">{data.reports.map((p) => <PersonLink key={p.empId} person={p} />)}</div>
        </section>
      )}
    </Rise>
  );
}

// ------------------------------------------------------------------ Personal and Job

function Info({ label, children, locked }: { label: string; children: ReactNode; locked?: boolean }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[12.5px] text-ink-3">{label}{locked && <Lock size={11} />}</dt>
      <dd className="mt-0.5 min-h-6 text-[14.5px] font-medium">{children || <span className="font-normal text-ink-3">Not given</span>}</dd>
    </div>
  );
}

function Hidden() {
  return <span className="inline-flex items-center gap-1.5 font-normal text-ink-3"><Lock size={13} />Not visible to your role</span>;
}

function PersonalTab({ e, privateData }: { e: Employee; privateData: boolean }) {
  return (
    <div className="grid gap-5">
      <Card>
        <SectionTitle icon={CircleUserRound}>Personal</SectionTitle>
        <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
          <Info label="Employee #">{e.empId}</Info>
          <Info label="First name">{e.firstName}</Info>
          <Info label="Last name">{e.lastName}</Info>
          <Info label="Gender">{e.gender === 'F' ? 'Female' : 'Male'}</Info>
          <Info label="Birth date" locked>{privateData ? (e.birthDate ? <span className="inline-flex items-center gap-2"><Cake size={15} className="text-leaf-600" />{fmtDate(e.birthDate)}</span> : null) : <Hidden />}</Info>
          <Info label="Status"><Pill tone={e.status === 'ACTIVE' ? 'green' : 'grey'} dot>{e.status === 'ACTIVE' ? 'Active' : 'Left the company'}</Pill></Info>
        </dl>
      </Card>
      <Card>
        <SectionTitle icon={Contact}>Contact</SectionTitle>
        <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
          <Info label="Work email"><a href={`mailto:${e.email}`} className="text-link hover:underline">{e.email}</a></Info>
          <Info label="Phone">{e.phone}</Info>
          <Info label="Home address" locked>{privateData ? e.address : <Hidden />}</Info>
        </dl>
      </Card>
    </div>
  );
}

function JobTab({ data }: { data: ProfileData }) {
  const { clock } = useAuth();
  const me = useMe();
  const e = data.employee;
  const seesPay = e.basicSalary != null;
  return (
    <div className="grid gap-5">
      <Card>
        <SectionTitle icon={BriefcaseBusiness}>Job</SectionTitle>
        <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
          <Info label="Hire date">{fmtDate(e.hireDate)}</Info>
          <Info label="With the company">{tenure(e.hireDate, clock())}</Info>
          <Info label="Position">{e.positionTitle}</Info>
          <Info label="Department">{e.deptName}</Info>
          <Info label="Location">{e.location}</Info>
          <Info label="Reports to">{data.manager ? <Link to={`/people/${data.manager.empId}`} className="text-link hover:underline">{data.manager.fullName}</Link> : 'Nobody'}</Info>
        </dl>
      </Card>

      <Card>
        <SectionTitle icon={Wallet}>Compensation</SectionTitle>
        {seesPay ? (
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
            <Info label="Basic salary per month" locked><Money value={e.basicSalary} className="display text-2xl text-leaf-700" /></Info>
            <Info label="Bank account" locked><span className="inline-flex items-center gap-2"><Landmark size={15} className="text-leaf-600" />{e.bankAccount}</span></Info>
            <Info label="Pay schedule">Monthly</Info>
          </dl>
        ) : (
          <div className="flex items-center gap-4 rounded-2xl bg-mist p-4">
            <IconTile icon={Lock} tone="white" size={44} />
            <div>
              <p className="font-semibold">Salary is visible to {e.firstName.split(' ')[0]} and to HR only</p>
              <p className="text-[13.5px] text-ink-2">
                Your role, {LEVEL[me.level].role}, reads people through a view that has no salary column, so there is nothing to show here.
              </p>
            </div>
          </div>
        )}
      </Card>

      {e.dbUsername !== undefined && (
        <Card>
          <SectionTitle icon={KeyRound}>Login</SectionTitle>
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
            <Info label="Oracle user name"><span className="font-mono text-[13.5px]">{e.dbUsername ?? ''}</span></Info>
            {me.level === 'ADMIN' && <Info label="Manage"><Link to="/settings?tab=access" className="text-link hover:underline">Open Access in Settings</Link></Info>}
          </dl>
        </Card>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Time Off

export function BalanceCard({ b, index, onRequest }: { b: Balance; index: number; onRequest?: (t: LeaveType) => void }) {
  const meta = LEAVE[b.leaveType];
  const limited = b.entitlement != null;
  const share = limited ? b.usedDays / b.entitlement! : 0;
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: index * 0.06 }}
      whileHover={{ y: -3 }} className="rounded-2xl bg-white p-5 shadow-card">
      <IconTile icon={meta.icon} size={42} />
      <p className="display mt-3 text-[24px] text-leaf-700">
        <CountUp value={limited ? b.remainingDays ?? 0 : b.usedDays} /> {(limited ? b.remainingDays : b.usedDays) === 1 ? 'Day' : 'Days'}
      </p>
      <p className="text-[13.5px] font-semibold">{meta.short} {limited ? 'Available' : 'Taken (this year)'}</p>
      {limited ? (
        <>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fog">
            <motion.div className="h-full rounded-full" style={{ background: meta.color }}
              initial={{ width: 0 }} animate={{ width: `${Math.min(share, 1) * 100}%` }} transition={{ duration: 0.9, delay: 0.2 + index * 0.06, ease: [0.16, 1, 0.3, 1] }} />
          </div>
          <p className="mt-1.5 text-[12.5px] text-ink-3">{b.usedDays} of {b.entitlement} used{b.pendingDays ? `, ${b.pendingDays} waiting` : ''}</p>
        </>
      ) : <p className="mt-3 text-[12.5px] text-ink-3">No yearly limit. Taken off the salary.</p>}
      {onRequest && <Button size="sm" className="mt-3.5" icon={Send} onClick={() => onRequest(b.leaveType)}>Request</Button>}
    </motion.div>
  );
}

export function TimeOffTab({ empId, own }: { empId: number; own: boolean }) {
  const { today } = useAuth();
  const [requesting, setRequesting] = useState<LeaveType | null>(null);
  const query = useQuery({
    queryKey: ['leave', empId],
    queryFn: () => api.get<{ balances: Balance[]; requests: LeaveRequest[] }>(`/employees/${empId}/leave`),
  });
  if (query.error) return <Problem error={query.error} />;
  if (!query.data) return <div className="grid gap-5"><div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-44 !rounded-2xl" />)}</div><Skeleton className="h-56 !rounded-2xl" /></div>;

  const { balances, requests } = query.data;
  const upcoming = requests.filter((r) => r.endDate >= today && (r.status === 'APPROVED' || r.status === 'PENDING')).reverse();
  const history = requests.filter((r) => !upcoming.includes(r));

  return (
    <div className="grid gap-5">
      <SectionTitle icon={TreePalm} className="!mb-0"
        action={own && <Button variant="primary" icon={Send} onClick={() => setRequesting('ANNUAL')}>Request Time Off</Button>}>
        Time Off
      </SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {balances.map((b, i) => <BalanceCard key={b.leaveType} b={b} index={i} onRequest={own ? setRequesting : undefined} />)}
      </div>
      <Card>
        <SectionTitle icon={Clock}>Upcoming Time Off</SectionTitle>
        {upcoming.length === 0 ? <p className="py-3 text-ink-3">Nothing planned.</p>
          : <ul><AnimatePresence initial={false}>{upcoming.map((r) => <RequestRow key={r.leaveId} request={r} />)}</AnimatePresence></ul>}
      </Card>
      <Card>
        <SectionTitle icon={History}>History</SectionTitle>
        {history.length === 0 ? <Empty icon={TreePalm} title="No time off taken yet" />
          : <ul>{history.map((r) => <RequestRow key={r.leaveId} request={r} />)}</ul>}
      </Card>
      <RequestTimeOff open={requesting !== null} initialType={requesting ?? 'ANNUAL'} onClose={() => setRequesting(null)} />
    </div>
  );
}

// ------------------------------------------------------------------ page

export function Profile() {
  const me = useMe();
  const { id } = useParams();
  const empId = Number(id);
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const query = useQuery({ queryKey: ['employee', empId], queryFn: () => api.get<ProfileData>(`/employees/${empId}`), enabled: Number.isInteger(empId) });

  if (query.error) return <div className="mx-auto max-w-[1240px]"><Problem error={query.error} /></div>;
  if (!query.data) {
    return (
      <div className="mx-auto max-w-[1240px]">
        <Skeleton className="mt-9 h-[84px] !rounded-[20px]" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[230px_1fr]"><Skeleton className="h-80" /><Skeleton className="h-96 !rounded-2xl" /></div>
      </div>
    );
  }

  const data = query.data;
  const e = data.employee;
  const own = e.empId === me.empId;
  const tabs: { value: Tab; label: string }[] = [
    { value: 'personal', label: 'Personal' },
    { value: 'job', label: 'Job' },
    ...(data.can.time ? [{ value: 'timeoff' as const, label: 'Time Off' }, { value: 'attendance' as const, label: 'Attendance' }] : []),
    ...(data.can.pay ? [{ value: 'pay' as const, label: 'Pay Info' }] : []),
  ];
  const asked = params.get('tab') as Tab | null;
  const tab: Tab = tabs.some((t) => t.value === asked) ? asked! : 'personal';

  return (
    <Page>
      <Band employee={e} tabs={tabs} tab={tab} out={data.outNow !== null} onTab={(t) => setParams(t === 'personal' ? {} : { tab: t }, { replace: true })}
        onEdit={data.can.edit ? () => setEditing(true) : undefined} />

      <div className="mt-8 grid gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        <Vitals data={data} />
        <Swap id={tab} y={10} className="order-1 min-w-0 lg:order-2">
            {data.outNow && tab !== 'timeoff' && (
              <div className="mb-5 flex items-center gap-3 rounded-2xl bg-[#eaf1fd] px-4 py-3 text-[#285fc4]">
                <TreePalm size={18} />
                <p className="text-[13.5px] font-medium">{own ? 'You are' : `${e.firstName.split(' ')[0]} is`} away until {fmtDate(data.outNow.endDate, 'EEEE, MMMM d')}.</p>
              </div>
            )}
            {tab === 'personal' && <PersonalTab e={e} privateData={e.birthDate !== undefined} />}
            {tab === 'job' && <JobTab data={data} />}
            {tab === 'timeoff' && <TimeOffTab empId={e.empId} own={own} />}
            {tab === 'attendance' && (
              <div className="grid gap-4">
                <SectionTitle icon={IdCard} className="!mb-0">Attendance</SectionTitle>
                <AttendanceCalendar empId={e.empId} fullName={e.fullName} canEdit={me.level === 'ADMIN'} />
              </div>
            )}
            {tab === 'pay' && <PayTab empId={e.empId} fullName={e.fullName} />}
        </Swap>
      </div>

      {data.can.edit && <EmployeeForm open={editing} onClose={() => setEditing(false)} employee={e} />}
    </Page>
  );
}
