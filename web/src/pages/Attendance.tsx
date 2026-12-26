import { useQuery } from '@tanstack/react-query';
import { AlarmClock, CalendarDays, ChevronLeft, ChevronRight, DoorOpen, PencilLine, Search, Table2, Timer, UserRoundCheck, UserRoundX, Users, CircleHelp } from 'lucide-react';
import { motion } from 'motion/react';
import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AttendanceCalendar, MarkAttendance, type MarkTarget } from '../components/attendance';
import { Avatar } from '../components/Avatar';
import { useHome } from '../components/Shell';
import { Card, CountUp, DateField, Empty, IconTile, MonthPicker, Page, PageHeader, Pill, Problem, Rise, Segmented, Select, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { useAuth, useMe } from '../lib/auth';
import { cx, fmtDate, fmtHours, fmtTime, toDate, toISO } from '../lib/format';
import { ATTENDANCE, ATTENDANCE_STATUSES } from '../lib/meta';
import type { AttendanceStatus, Gender, MonthDay } from '../lib/types';
import { MyTimeCard } from './Home';

type Tab = 'mine' | 'today' | 'month';

// ------------------------------------------------------------------ one day, everybody

interface DayRow {
  empId: number; fullName: string; gender: Gender; deptName: string; positionTitle: string;
  checkIn: string | null; checkOut: string | null; status: AttendanceStatus | null; hoursWorked: number | null; note: string | null;
}
interface DayData { date: string; working: boolean; future: boolean; rows: DayRow[] }

function TeamDay({ canEdit }: { canEdit: boolean }) {
  const { today } = useAuth();
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [marking, setMarking] = useState<MarkTarget | null>(null);
  const query = useQuery({ queryKey: ['attendance-day', date], queryFn: () => api.get<DayData>(`/attendance/day?date=${date}`) });

  const shift = (n: number) => {
    const d = toDate(date);
    d.setDate(d.getDate() + n);
    const next = toISO(d);
    if (next <= today) setDate(next);
  };
  const rows = query.data?.rows ?? [];
  const count = (test: (r: DayRow) => boolean) => rows.filter(test).length;
  const stats = [
    { label: 'Clocked in', value: count((r) => !!r.checkIn), icon: UserRoundCheck },
    { label: 'Late', value: count((r) => r.status === 'LATE'), icon: AlarmClock },
    { label: 'On leave', value: count((r) => r.status === 'LEAVE'), icon: DoorOpen },
    { label: 'Absent', value: count((r) => r.status === 'ABSENT'), icon: UserRoundX },
    { label: 'No record', value: count((r) => !r.status), icon: CircleHelp },
  ];
  const shown = rows.filter((r) =>
    (filter === 'all' || (filter === 'NONE' ? !r.status : r.status === filter)) &&
    (!search.trim() || r.fullName.toLowerCase().includes(search.trim().toLowerCase())));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-full border border-line bg-white p-0.5 shadow-card">
          <button type="button" aria-label="Previous day" onClick={() => shift(-1)} className="grid size-8 place-items-center rounded-full text-ink-2 hover:bg-fog"><ChevronLeft size={17} /></button>
          <span className="min-w-44 px-2 text-center font-semibold">{date === today ? 'Today, ' : ''}{fmtDate(date, 'EEE, MMM d')}</span>
          <button type="button" aria-label="Next day" onClick={() => shift(1)} disabled={date >= today} className="grid size-8 place-items-center rounded-full text-ink-2 hover:bg-fog disabled:opacity-30"><ChevronRight size={17} /></button>
        </div>
        <div className="w-56"><DateField value={date} onChange={setDate} max={today} /></div>
        {query.data && !query.data.working && <Pill tone="grey">Weekly day off</Pill>}
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 shadow-card">
            <IconTile icon={s.icon} size={40} />
            <div><p className="display text-2xl text-leaf-700"><CountUp value={s.value} duration={0.6} /></p><p className="text-[12.5px] text-ink-2">{s.label}</p></div>
          </div>
        ))}
      </div>

      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex h-9 w-60 items-center gap-2 rounded-full border border-line bg-white px-3.5 focus-within:border-leaf-500">
            <Search size={15} className="text-ink-3" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name" aria-label="Search by name" className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-ink-3" />
          </div>
          <div className="w-48">
            <Select size="sm" value={filter} onChange={setFilter} options={[
              { value: 'all', label: 'Everybody' }, ...ATTENDANCE_STATUSES.map((s) => ({ value: s, label: ATTENDANCE[s].label })), { value: 'NONE', label: 'No record' },
            ]} />
          </div>
          <span className="flex items-center gap-1.5 text-[13px] text-ink-2"><Users size={15} />{shown.length}</span>
        </div>
        {query.error ? <div className="p-4"><Problem error={query.error} /></div>
          : !query.data ? <div className="grid gap-2 p-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
          : shown.length === 0 ? <Empty icon={Users} title="Nobody to show" />
          : (
            <div className="overflow-x-auto px-4 pb-4">
              <table className="table">
                <thead><tr><th>Name</th><th>Department</th><th>In</th><th>Out</th><th>Hours</th><th>Status</th>{canEdit && <th />}</tr></thead>
                <tbody>
                  {shown.map((r, i) => (
                    <motion.tr key={r.empId} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.015, 0.3), duration: 0.22 }}>
                      <td>
                        <div className="flex items-center gap-3">
                          <Avatar id={r.empId} gender={r.gender} size={36} />
                          <div>
                            <Link to={`/people/${r.empId}?tab=attendance`} className="font-semibold text-link hover:underline">{r.fullName}</Link>
                            <p className="text-[12.5px] text-ink-2">{r.positionTitle}</p>
                          </div>
                        </div>
                      </td>
                      <td className="text-ink-2">{r.deptName}</td>
                      <td className="num">{fmtTime(r.checkIn)}</td>
                      <td className="num">{fmtTime(r.checkOut)}</td>
                      <td className="num">{fmtHours(r.hoursWorked)}</td>
                      <td>
                        {r.status ? <Pill tone={ATTENDANCE[r.status].tone} dot>{ATTENDANCE[r.status].label}</Pill> : <Pill tone="grey">No record</Pill>}
                        {r.note && <span className="ml-2 text-[12.5px] text-ink-3">{r.note}</span>}
                      </td>
                      {canEdit && (
                        <td className="right">
                          <button type="button" aria-label={`Correct ${r.fullName}`} disabled={query.data.future}
                            onClick={() => setMarking({ empId: r.empId, fullName: r.fullName, date, current: r.status ? r : null })}
                            className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-fog hover:text-ink"><PencilLine size={15} /></button>
                        </td>
                      )}
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Card>
      <MarkAttendance target={marking} onClose={() => setMarking(null)} />
    </div>
  );
}

// ------------------------------------------------------------------ one month, everybody

interface GridData {
  month: string;
  people: { empId: number; fullName: string; gender: Gender; deptName: string; positionTitle: string; hireDate: string }[];
  marks: { empId: number; day: number; status: AttendanceStatus; hoursWorked: number | null }[];
  days: MonthDay[];
}

function MonthGrid({ canEdit }: { canEdit: boolean }) {
  const auth = useAuth();
  const [month, setMonth] = useState(auth.month);
  const [marking, setMarking] = useState<MarkTarget | null>(null);
  const query = useQuery({ queryKey: ['attendance-grid', month], queryFn: () => api.get<GridData>(`/attendance/grid?month=${month}`) });

  const marks = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    for (const m of query.data?.marks ?? []) map.set(`${m.empId}-${m.day}`, m.status);
    return map;
  }, [query.data]);

  const data = query.data;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthPicker value={month} onChange={setMonth} max={auth.month} />
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-2">
          {ATTENDANCE_STATUSES.map((s) => <li key={s} className="flex items-center gap-1.5"><span className="size-3 rounded-[4px]" style={{ background: ATTENDANCE[s].color }} />{ATTENDANCE[s].label}</li>)}
          <li className="flex items-center gap-1.5"><span className="size-3 rounded-[4px] border border-dashed border-[#bdbab3]" />No record</li>
        </ul>
      </div>
      {query.error ? <Problem error={query.error} /> : !data ? <Skeleton className="h-[520px] !rounded-2xl" /> : (
        <Card pad={false} className="overflow-hidden">
          <div className="overflow-x-auto p-4">
            <table className="border-separate border-spacing-0 text-[12.5px]">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 min-w-56 bg-white pb-2 text-left text-[13px] font-semibold text-ink-2">{data.people.length} people</th>
                  {data.days.map((d) => (
                    <th key={d.day} className={cx('w-7 min-w-7 pb-2 text-center font-medium', d.working ? 'text-ink-2' : 'text-ink-3', d.workDate === auth.today && 'font-bold text-leaf-700')}>
                      <span className="block text-[10.5px] leading-none text-ink-3">{fmtDate(d.workDate, 'EEEEE')}</span>{d.day}
                    </th>
                  ))}
                  <th className="pb-2 pl-3 text-right font-semibold text-ink-2">Present</th>
                  <th className="pb-2 pl-3 text-right font-semibold text-ink-2">Late</th>
                  <th className="pb-2 pl-3 text-right font-semibold text-ink-2">Absent</th>
                </tr>
              </thead>
              <tbody>
                {data.people.map((p, row) => {
                  const newDept = row === 0 || data.people[row - 1].deptName !== p.deptName;
                  let present = 0, late = 0, absent = 0;
                  const cells = data.days.map((d) => {
                    const status = marks.get(`${p.empId}-${d.day}`);
                    if (status === 'PRESENT' || status === 'LATE') present += 1;
                    if (status === 'HALF_DAY') { present += 0.5; absent += 0.5; }
                    if (status === 'LATE') late += 1;
                    if (status === 'ABSENT') absent += 1;
                    const before = d.workDate < p.hireDate;
                    const empty = !status && d.working === 1 && d.future === 0 && !before && d.workDate !== auth.today;
                    const clickable = canEdit && d.future === 0 && !before;
                    return (
                      <td key={d.day} className={cx('p-[2px]', d.working === 0 && 'bg-mist')}>
                        <button type="button" disabled={!clickable} tabIndex={clickable ? 0 : -1}
                          title={`${p.fullName}, ${fmtDate(d.workDate, 'EEE MMM d')}: ${status ? ATTENDANCE[status].label : d.working ? (d.future ? 'Not yet' : before ? 'Not hired yet' : 'No record') : 'Day off'}`}
                          onClick={() => setMarking({ empId: p.empId, fullName: p.fullName, date: d.workDate, current: status ? { status, checkIn: null, checkOut: null, note: null } : null })}
                          className={cx('block size-6 rounded-[6px] transition-transform', clickable && 'hover:scale-125 hover:shadow-card',
                            !status && (empty ? 'border border-dashed border-[#c9c6bf]' : ''), d.future === 1 && 'opacity-40')}
                          style={status ? { background: ATTENDANCE[status].color } : undefined}
                        />
                      </td>
                    );
                  });
                  return (
                    <Fragment key={p.empId}>
                      {newDept && (
                        <tr><td colSpan={data.days.length + 4} className="sticky left-0 pt-3 pb-1 text-[12.5px] font-semibold text-leaf-700">{p.deptName}</td></tr>
                      )}
                      <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(row * 0.012, 0.3) }} className="group">
                        <td className="sticky left-0 z-10 bg-white py-0.5 pr-3 group-hover:bg-mist">
                          <Link to={`/people/${p.empId}?tab=attendance`} className="flex items-center gap-2.5">
                            <Avatar id={p.empId} gender={p.gender} size={26} />
                            <span className="truncate text-[13px] font-medium hover:text-link">{p.fullName}</span>
                          </Link>
                        </td>
                        {cells}
                        <td className="num pl-3 text-right font-semibold">{present}</td>
                        <td className={cx('num pl-3 text-right', late ? 'font-semibold text-[#a56a00]' : 'text-ink-3')}>{late}</td>
                        <td className={cx('num pl-3 text-right', absent ? 'font-semibold text-[#b3283f]' : 'text-ink-3')}>{absent}</td>
                      </motion.tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <MarkAttendance target={marking} onClose={() => setMarking(null)} />
    </div>
  );
}

// ------------------------------------------------------------------ page

export function Attendance() {
  const me = useMe();
  const home = useHome();
  const lead = me.level !== 'EMPLOYEE';
  const [tab, setTab] = useState<Tab>(lead ? 'today' : 'mine');

  return (
    <Page>
      <PageHeader title="Attendance" sub={lead ? (me.level === 'ADMIN' ? 'Everybody in the company. Click a day to correct it.' : 'You and the people who report to you.') : 'Your own days. Clock in when you start, clock out when you leave.'}>
        {lead && (
          <Segmented<Tab> id="attendance-tab" value={tab} onChange={setTab} items={[
            { value: 'today', label: 'By Day', icon: CalendarDays },
            { value: 'month', label: 'By Month', icon: Table2 },
            { value: 'mine', label: 'My Timesheet', icon: Timer },
          ]} />
        )}
      </PageHeader>

      <Rise>
        {tab === 'today' && <TeamDay canEdit={me.level === 'ADMIN'} />}
        {tab === 'month' && <MonthGrid canEdit={me.level === 'ADMIN'} />}
        {tab === 'mine' && (
          <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
            <div className="grid content-start gap-5">
              {home.data ? <MyTimeCard data={home.data} /> : <Skeleton className="h-48 !rounded-2xl" />}
              <div className="rounded-2xl bg-white p-5 text-[13.5px] text-ink-2 shadow-card">
                <p className="mb-1 font-semibold text-ink">How a day is counted</p>
                <p>The work day starts at 8:00 AM. Clocking in after 8:15 AM is marked as late. Fridays are the weekly day off.</p>
              </div>
            </div>
            <AttendanceCalendar empId={me.empId} fullName={me.fullName} canEdit={me.level === 'ADMIN'} />
          </div>
        )}
      </Rise>
    </Page>
  );
}
