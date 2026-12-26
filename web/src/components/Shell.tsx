// The frame around every screen: icon rail on the left, bar on top,
// the page itself on a soft grey sheet.
import * as Popover from '@radix-ui/react-popover';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import {
  ChartPie, CircleDollarSign, CircleUserRound, Clock, Database, House, Inbox, LogOut, Search, Settings,
  Timer, TreePalm, Users, type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useClock, useDecideLeave } from '../lib/actions';
import { api } from '../lib/api';
import { useAuth, useMe, useTicker } from '../lib/auth';
import { ago, cx, days, fmtRange, toDate } from '../lib/format';
import { LEAVE, LEAVE_STATUS, LEVEL } from '../lib/meta';
import type { HomeData, Person } from '../lib/types';
import { Avatar } from './Avatar';
import { Logo } from './Logo';
import { SessionPanel } from './SessionPanel';
import { Button, Empty, IconButton, Menu, Pill, spring, Swap, Tip } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  active: (path: string) => boolean;
}

function useNavItems(): NavItem[] {
  const me = useMe();
  const mine = `/people/${me.empId}`;
  const items: NavItem[] = [
    { to: '/', label: 'Home', icon: House, active: (p) => p === '/' },
    { to: mine, label: 'My Info', icon: CircleUserRound, active: (p) => p === mine },
    { to: '/people', label: 'People', icon: Users, active: (p) => p.startsWith('/people') && p !== mine },
    { to: '/attendance', label: 'Attendance', icon: Clock, active: (p) => p.startsWith('/attendance') },
    { to: '/time-off', label: 'Time Off', icon: TreePalm, active: (p) => p.startsWith('/time-off') },
  ];
  if (me.level === 'ADMIN') items.push({ to: '/payroll', label: 'Payroll', icon: CircleDollarSign, active: (p) => p.startsWith('/payroll') });
  if (me.level !== 'EMPLOYEE') items.push({ to: '/reports', label: 'Reports', icon: ChartPie, active: (p) => p.startsWith('/reports') });
  return items;
}

export const useHome = () => useQuery({ queryKey: ['home'], queryFn: () => api.get<HomeData>('/home') });

// ------------------------------------------------------------------ rail

function Rail({ onSession }: { onSession: () => void }) {
  const me = useMe();
  const { signOut } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const items = useNavItems();

  return (
    <nav aria-label="Main" className="no-print flex w-[76px] shrink-0 flex-col items-center gap-1.5 pt-3.5 pb-4">
      {items.map((item) => {
        const active = item.active(pathname);
        return (
          <Tip key={item.to} text={item.label} side="right">
            <NavLink
              to={item.to}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={cx('relative grid size-11 place-items-center rounded-[14px] transition-colors',
                active ? 'text-leaf-700' : 'text-ink-2 hover:bg-mist hover:text-ink')}
            >
              {active && <motion.span layoutId="rail-active" transition={spring} className="absolute inset-0 rounded-[14px] bg-fog" />}
              <motion.span className="relative" whileTap={{ scale: 0.86 }} transition={spring}>
                <item.icon size={22} strokeWidth={active ? 2.4 : 2} />
              </motion.span>
            </NavLink>
          </Tip>
        );
      })}

      <div className="mt-auto">
        <Menu
          align="start"
          trigger={
            <button type="button" aria-label="Your account" className="rounded-[14px] transition-transform hover:scale-105">
              <Avatar id={me.empId} gender={me.gender} size={44} />
            </button>
          }
          header={
            <div className="mb-1.5 border-b border-line px-2.5 pt-1.5 pb-3">
              <p className="font-semibold">{me.fullName}</p>
              <p className="text-[13px] text-ink-2">{me.positionTitle}</p>
              <div className="mt-2 flex items-center gap-2">
                <Pill tone="green">{LEVEL[me.level].label}</Pill>
                <span className="font-mono text-[12px] text-ink-3">{me.dbUsername}</span>
              </div>
            </div>
          }
          items={[
            { label: 'My info', icon: CircleUserRound, onSelect: () => navigate(`/people/${me.empId}`) },
            { label: 'Oracle session', icon: Database, onSelect: onSession },
            { label: 'Sign out', icon: LogOut, onSelect: () => { void signOut(); }, separatorBefore: true },
          ]}
        />
      </div>
    </nav>
  );
}

// ------------------------------------------------------------------ search

function SearchBox() {
  const navigate = useNavigate();
  const pages = useNavItems();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const term = query.trim();

  const people = useQuery({
    queryKey: ['search', term],
    queryFn: () => api.get<Person[]>(`/search?q=${encodeURIComponent(term)}`),
    enabled: term.length > 0,
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (to: string) => {
    navigate(to);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };
  const matchingPages = pages.filter((p) => !term || p.label.toLowerCase().includes(term.toLowerCase()));
  const found = term ? people.data ?? [] : [];

  return (
    <Command shouldFilter={false} label="Search" className="relative w-[300px] min-w-[150px] shrink"
      onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); } }}>
      <div className={cx('flex h-10 items-center gap-2.5 rounded-full border bg-white px-4 transition-all',
        open ? 'border-leaf-500 shadow-[0_0_0_3px_rgb(65_141_34/0.18)]' : 'border-line hover:border-[#c9c7c1]')}>
        <Search size={16} className="shrink-0 text-ink-3" />
        <Command.Input
          ref={inputRef} value={query} onValueChange={setQuery} placeholder="Search…"
          onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 140)}
          className="w-full bg-transparent outline-none placeholder:text-ink-3"
        />
        <kbd className="hidden shrink-0 rounded-md border border-line bg-mist px-1.5 py-0.5 text-[11px] font-medium text-ink-3 lg:block">Ctrl K</kbd>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="absolute top-12 right-0 z-40 w-[380px] rounded-2xl border border-line bg-white p-1.5 shadow-lift"
          >
            <Command.List className="max-h-[420px] overflow-y-auto">
              {term && found.length === 0 && matchingPages.length === 0 && !people.isFetching && (
                <p className="px-3 py-6 text-center text-ink-3">Nobody and nothing matches “{term}”.</p>
              )}
              {found.length > 0 && (
                <Command.Group heading="People">
                  {found.map((p) => (
                    <Command.Item key={p.empId} value={`person-${p.empId}`} onSelect={() => go(`/people/${p.empId}`)} className="menu-item">
                      <Avatar id={p.empId} gender={p.gender} size={34} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{p.fullName}</span>
                        <span className="block truncate text-[12.5px] text-ink-2">{p.positionTitle}, {p.deptName}</span>
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {matchingPages.length > 0 && (
                <Command.Group heading="Go to">
                  {matchingPages.map((p) => (
                    <Command.Item key={p.to} value={`page-${p.to}`} onSelect={() => go(p.to)} className="menu-item">
                      <span className="grid size-8 place-items-center rounded-lg bg-mist text-leaf-700"><p.icon size={16} /></span>
                      {p.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </motion.div>
        )}
      </AnimatePresence>
    </Command>
  );
}

// ------------------------------------------------------------------ inbox

function InboxButton() {
  const me = useMe();
  const { clock } = useAuth();
  const home = useHome();
  const decide = useDecideLeave();
  const [open, setOpen] = useState(false);
  const approvals = home.data?.approvals ?? [];
  const decided = (home.data?.myRequests ?? []).filter((r) => r.status !== 'PENDING' && r.decidedAt).slice(0, 3);
  const count = approvals.length;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Tip text="Inbox">
        <Popover.Trigger asChild>
          <button type="button" aria-label={`Inbox, ${count} waiting`} className="relative grid size-10 place-items-center rounded-full text-ink-2 transition-colors hover:bg-fog hover:text-ink data-[state=open]:bg-fog">
            <Inbox size={20} />
            <AnimatePresence>
              {count > 0 && (
                <motion.span
                  key={count} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                  className="absolute top-0.5 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose px-1 text-[11px] font-bold text-white ring-2 ring-white"
                >{count}</motion.span>
              )}
            </AnimatePresence>
          </button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={10} className="popover w-[400px] p-2">
          <div className="flex items-center justify-between px-3 pt-2 pb-3">
            <p className="display text-lg text-leaf-700">Inbox</p>
            <Link to="/time-off" onClick={() => setOpen(false)} className="text-[13px] font-semibold text-link hover:underline">Open Time Off</Link>
          </div>
          <div className="max-h-[440px] overflow-y-auto">
            {approvals.length === 0 && decided.length === 0 && (
              <Empty icon={Inbox} title="All caught up">Requests that need you show up here.</Empty>
            )}
            {approvals.map((r) => {
              const Icon = LEAVE[r.leaveType].icon;
              return (
                <div key={r.leaveId} className="rounded-xl px-3 py-3 hover:bg-mist">
                  <div className="flex gap-3">
                    <Avatar id={r.empId} gender={r.gender} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className="leading-snug">
                        <Link to={`/people/${r.empId}`} onClick={() => setOpen(false)} className="font-semibold text-link hover:underline">{r.fullName}</Link>
                        {' '}asks for {days(r.days)} of {LEAVE[r.leaveType].label.toLowerCase()}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-ink-2">
                        <Icon size={13} style={{ color: LEAVE[r.leaveType].color }} />
                        {fmtRange(r.startDate, r.endDate)}
                        <span className="text-ink-3">{ago(r.requestedAt, clock())}</span>
                      </p>
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="primary" loading={decide.isPending && decide.variables?.leaveId === r.leaveId && decide.variables.decision === 'APPROVED'}
                          onClick={() => decide.mutate({ leaveId: r.leaveId, decision: 'APPROVED' })}>Approve</Button>
                        <Button size="sm" variant="outline" loading={decide.isPending && decide.variables?.leaveId === r.leaveId && decide.variables.decision === 'REJECTED'}
                          onClick={() => decide.mutate({ leaveId: r.leaveId, decision: 'REJECTED' })}>Deny</Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {decided.map((r) => (
              <Link key={r.leaveId} to={`/people/${me.empId}?tab=timeoff`} onClick={() => setOpen(false)} className="flex gap-3 rounded-xl px-3 py-3 hover:bg-mist">
                <span className="grid size-[38px] shrink-0 place-items-center rounded-xl bg-leaf-50 text-leaf-700"><TreePalm size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug">
                    Your {LEAVE[r.leaveType].label.toLowerCase()} for {fmtRange(r.startDate, r.endDate)} was{' '}
                    <span className="font-semibold">{LEAVE_STATUS[r.status].label.toLowerCase()}</span>
                    {r.decidedByName ? ` by ${r.decidedByName}` : ''}.
                  </span>
                  {r.decisionNote && <span className="mt-0.5 block text-[12.5px] text-ink-2">“{r.decisionNote}”</span>}
                </span>
              </Link>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// ------------------------------------------------------------------ clock pill

function elapsed(from: string, to: Date) {
  const seconds = Math.max(0, Math.floor((to.getTime() - toDate(from).getTime()) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function ClockPill() {
  const home = useHome();
  const { clockIn, clockOut } = useClock();
  const today = home.data?.today ?? null;
  const running = !!today?.checkIn && !today.checkOut;
  const now = useTicker(running);

  if (!home.data) return <div className="skeleton h-10 w-32 !rounded-full" />;
  if (today && !today.checkIn) return null; // on leave or marked absent today
  if (today?.checkOut) {
    return (
      <Tip text="You clocked out for today">
        <span className="inline-flex h-10 items-center gap-2 rounded-full bg-mist px-4 font-semibold text-ink-2">
          <Timer size={16} /> Done for today
        </span>
      </Tip>
    );
  }
  if (running) {
    return (
      <Button variant="outline" loading={clockOut.isPending} onClick={() => clockOut.mutate()}>
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf-400 opacity-70" />
          <span className="relative inline-flex size-2.5 rounded-full bg-leaf-600" />
        </span>
        <span className="num min-w-[58px] text-left">{elapsed(today!.checkIn!, now)}</span>
        <span className="hidden font-medium text-ink-2 xl:inline">Clock out</span>
      </Button>
    );
  }
  return <Button variant="primary" icon={Timer} loading={clockIn.isPending} onClick={() => clockIn.mutate()}>Clock In</Button>;
}

// ------------------------------------------------------------------ shell

export function Shell() {
  const me = useMe();
  const location = useLocation();
  const navigate = useNavigate();
  const [sessionOpen, setSessionOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => { mainRef.current?.scrollTo({ top: 0 }); }, [location.pathname]);

  return (
    <div className="flex h-dvh bg-white">
      <Rail onSession={() => setSessionOpen(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-[68px] shrink-0 items-center gap-3 pr-6 pl-1">
          <Link to="/" aria-label="Greenline HR, home" className="rounded-lg"><Logo /></Link>
          <div className="min-w-2 flex-1" />
          <SearchBox />
          <InboxButton />
          <IconButton icon={Database} label="Oracle session" size={40} onClick={() => setSessionOpen(true)} />
          {me.level === 'ADMIN' && <IconButton icon={Settings} label="Settings" size={40} onClick={() => navigate('/settings')} />}
          <div className="ml-1"><ClockPill /></div>
        </header>
        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto rounded-tl-[28px] bg-mist px-6 py-7 lg:px-9">
          <Swap id={location.pathname} y={6}><Outlet /></Swap>
        </main>
      </div>
      <SessionPanel open={sessionOpen} onClose={() => setSessionOpen(false)} />
    </div>
  );
}
