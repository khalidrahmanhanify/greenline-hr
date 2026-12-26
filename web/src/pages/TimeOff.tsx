import { useMutation, useQuery } from '@tanstack/react-query';
import { CalendarRange, ClipboardCheck, Ellipsis, Inbox, ListFilter, Send, TreePalm } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { ApprovalRow, RequestRow, RequestTimeOff } from '../components/leave';
import { Button, Card, Empty, Menu, MonthPicker, notify, Page, PageHeader, Problem, Rise, Segmented, Select, Skeleton, Swap } from '../components/ui';
import { useRefreshAll } from '../lib/actions';
import { api } from '../lib/api';
import { useAuth, useMe } from '../lib/auth';
import { cx, days, fmtDate, fmtRange } from '../lib/format';
import { LEAVE, LEAVE_STATUS, LEAVE_TYPES } from '../lib/meta';
import type { Balance, LeaveRequest, LeaveType, MonthDay, WhoIsOut } from '../lib/types';
import { BalanceCard } from './Profile';

type Tab = 'mine' | 'approvals' | 'all' | 'calendar';

// ------------------------------------------------------------------ who's out, as a month timeline

function OutCalendar() {
  const auth = useAuth();
  const [month, setMonth] = useState(auth.month);
  const query = useQuery({
    queryKey: ['leave-calendar', month],
    queryFn: () => api.get<{ rows: WhoIsOut[]; days: MonthDay[] }>(`/leave/calendar?month=${month}`),
  });
  const data = query.data;
  const count = data?.days.length ?? 30;
  const first = data?.days[0]?.workDate ?? '';
  const last = data?.days[count - 1]?.workDate ?? '';
  const dayOf = (date: string) => Number(date.slice(8, 10));

  // one line per person, even when they are away twice in the month
  const byPerson = new Map<number, WhoIsOut[]>();
  for (const r of data?.rows ?? []) byPerson.set(r.empId, [...(byPerson.get(r.empId) ?? []), r]);

  return (
    <div className="grid gap-4">
      <MonthPicker value={month} onChange={setMonth} />
      {query.error ? <Problem error={query.error} /> : !data ? <Skeleton className="h-72 !rounded-2xl" /> : (
        <Card pad={false} className="overflow-hidden">
          {byPerson.size === 0 ? <Empty icon={TreePalm} title="Nobody is away this month">Approved time off shows up here as soon as it is decided.</Empty> : (
            <div className="overflow-x-auto p-5">
              <div className="min-w-[860px]">
                <div className="grid items-end" style={{ gridTemplateColumns: `220px repeat(${count}, minmax(0, 1fr))` }}>
                  <span />
                  {data.days.map((d) => (
                    <span key={d.day} className={cx('pb-2 text-center text-[12px]', d.workDate === auth.today ? 'font-bold text-leaf-700' : d.working ? 'text-ink-2' : 'text-ink-3')}>
                      <span className="block text-[10.5px] leading-none text-ink-3">{fmtDate(d.workDate, 'EEEEE')}</span>{d.day}
                    </span>
                  ))}
                </div>
                {[...byPerson.entries()].map(([empId, items], row) => (
                  <div key={empId} className="relative grid items-center border-t border-line" style={{ gridTemplateColumns: `220px repeat(${count}, minmax(0, 1fr))` }}>
                    <Link to={`/people/${empId}`} className="flex items-center gap-2.5 py-2.5 pr-3">
                      <Avatar id={empId} gender={items[0].gender} size={32} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold hover:text-link">{items[0].fullName}</span>
                        <span className="block truncate text-[12px] text-ink-3">{items[0].deptName}</span>
                      </span>
                    </Link>
                    {data.days.map((d) => (
                      <span key={d.day} className={cx('h-full border-l border-line/60', d.working === 0 && 'bg-mist', d.workDate === auth.today && 'bg-leaf-50')} style={{ gridColumn: d.day + 1, gridRow: 1 }} />
                    ))}
                    {items.map((item, i) => {
                      const from = item.startDate < first ? 1 : dayOf(item.startDate);
                      const to = item.endDate > last ? count : dayOf(item.endDate);
                      return (
                        <motion.div
                          key={item.leaveId}
                          title={`${item.fullName}: ${fmtRange(item.startDate, item.endDate)}, ${days(item.days)}`}
                          initial={{ scaleX: 0, opacity: 0 }} animate={{ scaleX: 1, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 220, damping: 26, delay: 0.1 + row * 0.05 + i * 0.05 }}
                          className="z-[1] mx-0.5 flex h-8 origin-left items-center overflow-hidden rounded-full bg-leaf-600 px-3 text-[12px] font-semibold whitespace-nowrap text-white shadow-card"
                          style={{ gridColumn: `${from + 1} / ${to + 2}`, gridRow: 1 }}
                        >
                          {to - from >= 2 ? days(item.days) : item.days}
                        </motion.div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
      <p className="text-[12.5px] text-ink-3">Everybody sees who is away and when. The kind of leave and the reason stay between the person, the manager and HR.</p>
    </div>
  );
}

// ------------------------------------------------------------------ every request (manager, HR)

function AllRequests() {
  const me = useMe();
  const refresh = useRefreshAll();
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const query = useQuery({ queryKey: ['leave-all'], queryFn: () => api.get<LeaveRequest[]>('/leave?scope=all') });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/leave/${id}`),
    onSuccess: () => { notify.done('Request deleted', 'Its leave days were taken out of the attendance.'); refresh(); },
    onError: notify.failed,
  });
  const shown = (query.data ?? []).filter((r) => (status === 'all' || r.status === status) && (type === 'all' || r.leaveType === type));

  return (
    <Card pad={false}>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <ListFilter size={16} className="text-ink-3" />
        <div className="w-44">
          <Select size="sm" value={status} onChange={setStatus}
            options={[{ value: 'all', label: 'Any status' }, ...Object.entries(LEAVE_STATUS).map(([value, m]) => ({ value, label: m.label }))]} />
        </div>
        <div className="w-48">
          <Select size="sm" value={type} onChange={setType}
            options={[{ value: 'all', label: 'Any kind of leave' }, ...LEAVE_TYPES.map((t) => ({ value: t, label: LEAVE[t].label, icon: LEAVE[t].icon }))]} />
        </div>
        <span className="text-[13px] text-ink-2">{shown.length} requests</span>
      </div>
      {query.error ? <div className="p-4"><Problem error={query.error} /></div>
        : !query.data ? <div className="grid gap-2 p-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>
        : shown.length === 0 ? <Empty icon={Inbox} title="No request matches" />
        : (
          <ul className="px-5 pb-3">
            {shown.map((r) => (
              <div key={r.leaveId} className="flex items-center gap-1">
                <div className="min-w-0 flex-1"><ul><RequestRow request={r} showPerson /></ul></div>
                {me.level === 'ADMIN' && (
                  <Menu
                    trigger={<button type="button" aria-label="More" className="grid size-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-fog hover:text-ink"><Ellipsis size={17} /></button>}
                    items={[{ label: 'Delete this request', danger: true, onSelect: () => remove.mutate(r.leaveId) }]}
                  />
                )}
              </div>
            ))}
          </ul>
        )}
    </Card>
  );
}

// ------------------------------------------------------------------ page

export function TimeOff() {
  const me = useMe();
  const lead = me.level !== 'EMPLOYEE';
  const [requesting, setRequesting] = useState<LeaveType | null>(null);

  const balances = useQuery({ queryKey: ['leave-balance'], queryFn: () => api.get<Balance[]>('/leave/balance') });
  const mine = useQuery({ queryKey: ['leave-mine'], queryFn: () => api.get<LeaveRequest[]>('/leave?scope=mine') });
  const inbox = useQuery({ queryKey: ['leave-inbox'], queryFn: () => api.get<LeaveRequest[]>('/leave?scope=inbox'), enabled: lead });
  const waiting = inbox.data?.length ?? 0;
  const [tab, setTab] = useState<Tab>(lead ? 'approvals' : 'mine');

  return (
    <Page>
      <PageHeader title="Time Off" sub="Annual, sick and urgent leave are paid. Unpaid leave is taken off the salary of that month.">
        <Button variant="primary" icon={Send} onClick={() => setRequesting('ANNUAL')}>Request Time Off</Button>
      </PageHeader>

      <Rise className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {balances.data
          ? balances.data.map((b, i) => <BalanceCard key={b.leaveType} b={b} index={i} onRequest={setRequesting} />)
          : [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-52 !rounded-2xl" />)}
      </Rise>

      <Rise className="mt-7 mb-4">
        <Segmented<Tab> id="timeoff-tab" value={tab} onChange={setTab} items={[
          ...(lead ? [{ value: 'approvals' as const, label: 'Approvals', icon: ClipboardCheck, count: waiting }] : []),
          { value: 'mine', label: 'My Requests', icon: Inbox },
          ...(lead ? [{ value: 'all' as const, label: me.level === 'ADMIN' ? 'All Requests' : 'Team Requests', icon: ListFilter }] : []),
          { value: 'calendar', label: "Who's Out", icon: CalendarRange },
        ]} />
      </Rise>

      <Rise>
        <Swap id={tab}>
            {tab === 'approvals' && (
              <Card>
                {inbox.error ? <Problem error={inbox.error} />
                  : !inbox.data ? <Skeleton className="h-40" />
                  : inbox.data.length === 0 ? <Empty icon={ClipboardCheck} title="Nothing to approve">New requests from {me.level === 'ADMIN' ? 'anybody in the company' : 'your team'} land here.</Empty>
                  : <ul><AnimatePresence initial={false}>{inbox.data.map((r) => <ApprovalRow key={r.leaveId} request={r} />)}</AnimatePresence></ul>}
              </Card>
            )}
            {tab === 'mine' && (
              <Card>
                {mine.error ? <Problem error={mine.error} />
                  : !mine.data ? <Skeleton className="h-40" />
                  : mine.data.length === 0
                    ? <Empty icon={TreePalm} title="No requests yet" action={<Button variant="primary" icon={Send} onClick={() => setRequesting('ANNUAL')}>Request Time Off</Button>}>Ask for a day off and follow it here.</Empty>
                    : <ul><AnimatePresence initial={false}>{mine.data.map((r) => <RequestRow key={r.leaveId} request={r} />)}</AnimatePresence></ul>}
              </Card>
            )}
            {tab === 'all' && <AllRequests />}
            {tab === 'calendar' && <OutCalendar />}
        </Swap>
      </Rise>

      <RequestTimeOff open={requesting !== null} initialType={requesting ?? 'ANNUAL'} onClose={() => setRequesting(null)} />
    </Page>
  );
}
