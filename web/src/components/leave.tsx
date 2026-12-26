// The pieces about time off that several screens share.
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, MessageSquareText, TreePalm, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCancelLeave, useDecideLeave, useRefreshAll } from '../lib/actions';
import { api } from '../lib/api';
import { useAuth, useMe } from '../lib/auth';
import { ago, cx, days, fmtDate, fmtRange, relativeDay } from '../lib/format';
import { LEAVE, LEAVE_STATUS, LEAVE_TYPES } from '../lib/meta';
import type { Balance, LeaveRequest, LeaveType, WhoIsOut } from '../lib/types';
import { Avatar } from './Avatar';
import { Button, CountUp, DateRangeField, Field, IconTile, Modal, notify, Pill, Select, Textarea } from './ui';

// ------------------------------------------------------------------ request dialog

export function RequestTimeOff({ open, onClose, initialType = 'ANNUAL' }: { open: boolean; onClose: () => void; initialType?: LeaveType }) {
  const refresh = useRefreshAll();
  const [type, setType] = useState<LeaveType>(initialType);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) { setType(initialType); setStart(null); setEnd(null); setReason(''); }
  }, [open, initialType]);

  const balances = useQuery({ queryKey: ['leave-balance'], queryFn: () => api.get<Balance[]>('/leave/balance'), enabled: open });
  const count = useQuery({
    queryKey: ['leave-days', start, end],
    queryFn: () => api.get<{ days: number }>(`/leave/days?start=${start}&end=${end}`),
    enabled: !!start && !!end,
  });
  const send = useMutation({
    mutationFn: () => api.post('/leave', { leaveType: type, startDate: start, endDate: end, reason }),
    onSuccess: () => {
      notify.done('Request sent', 'Your manager will see it in the inbox.');
      refresh();
      onClose();
    },
    onError: notify.failed,
  });

  const balance = balances.data?.find((b) => b.leaveType === type);
  const asked = count.data?.days ?? 0;
  const left = balance?.remainingDays != null ? balance.remainingDays - (balance.pendingDays ?? 0) : null;
  const tooMany = left != null && asked > left;

  return (
    <Modal open={open} onClose={onClose} icon={TreePalm} title="Request Time Off" sub="Your manager or HR decides. You are told here when they do." width={560}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" loading={send.isPending} disabled={!start || !end || asked === 0} onClick={() => send.mutate()}>Send Request</Button>
      </>}
    >
      <div className="grid gap-4">
        <Field label="Kind of leave">
          <Select
            value={type} onChange={(v) => setType(v as LeaveType)}
            options={LEAVE_TYPES.map((t) => {
              const b = balances.data?.find((x) => x.leaveType === t);
              return {
                value: t, label: LEAVE[t].label, icon: LEAVE[t].icon,
                hint: b ? (b.remainingDays == null ? 'No yearly limit, taken off the salary' : `${b.remainingDays} of ${b.entitlement} days left this year`) : undefined,
              };
            })}
          />
        </Field>
        <Field label="First and last day">
          <DateRangeField start={start} end={end} onChange={(s, e) => { setStart(s); setEnd(e); }} />
        </Field>

        <motion.div layout className={cx('flex items-center gap-4 rounded-2xl p-4', tooMany ? 'bg-[#fdecef]' : 'bg-leaf-50')}>
          <IconTile icon={LEAVE[type].icon} tone="white" size={46} />
          <div className="flex-1">
            <p className={cx('display text-2xl', tooMany ? 'text-[#b3283f]' : 'text-leaf-700')}>
              <CountUp value={asked} duration={0.5} /> working {asked === 1 ? 'day' : 'days'}
            </p>
            <p className="text-[13.5px] text-ink-2">
              {!start || !end ? 'Pick the days to see how many count.'
                : left == null ? 'Unpaid leave is taken off the salary of that month.'
                : tooMany ? `You only have ${left} ${LEAVE[type].short.toLowerCase()} ${left === 1 ? 'day' : 'days'} left.`
                : `${left - asked} of ${balance?.entitlement} ${LEAVE[type].short.toLowerCase()} days will be left.`}
            </p>
          </div>
        </motion.div>

        <Field label="Note for your manager" hint="Optional">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="What is it for?" />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ rows

export function LeaveBadge({ type }: { type: LeaveType }) {
  const Icon = LEAVE[type].icon;
  return (
    <span className="inline-flex items-center gap-1.5 font-medium">
      <Icon size={15} style={{ color: LEAVE[type].color }} />
      {LEAVE[type].label}
    </span>
  );
}

/** A request waiting for the signed-in manager or HR. */
export function ApprovalRow({ request }: { request: LeaveRequest }) {
  const { clock } = useAuth();
  const decide = useDecideLeave();
  const [note, setNote] = useState('');
  const [noting, setNoting] = useState(false);
  const busy = (d: string) => decide.isPending && decide.variables?.leaveId === request.leaveId && decide.variables.decision === d;
  const Icon = LEAVE[request.leaveType].icon;

  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
      className="border-b border-line py-4 last:border-0">
      <div className="flex gap-3.5">
        <Link to={`/people/${request.empId}`}><Avatar id={request.empId} gender={request.gender} size={44} /></Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <p>
                <Link to={`/people/${request.empId}`} className="font-semibold text-link hover:underline">{request.fullName}</Link>
                <span className="text-ink-2"> asks for </span>
                <span className="font-semibold">{days(request.days)}</span>
                <span className="text-ink-2"> of {LEAVE[request.leaveType].label.toLowerCase()}</span>
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-2">
                <Icon size={14} style={{ color: LEAVE[request.leaveType].color }} />
                <span className="font-medium text-ink">{fmtRange(request.startDate, request.endDate)}</span>
                <span className="text-ink-3">{request.positionTitle}, asked {ago(request.requestedAt, clock())}</span>
              </p>
              {request.reason && <p className="mt-1.5 text-[13.5px] text-ink-2">“{request.reason}”</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" aria-label="Add a note" onClick={() => setNoting(!noting)}
                className={cx('grid size-8 place-items-center rounded-full text-ink-3 hover:bg-fog hover:text-ink', noting && 'bg-fog text-ink')}>
                <MessageSquareText size={16} />
              </button>
              <Button size="sm" variant="primary" icon={Check} loading={busy('APPROVED')}
                onClick={() => decide.mutate({ leaveId: request.leaveId, decision: 'APPROVED', note })}>Approve</Button>
              <Button size="sm" variant="outline" icon={X} loading={busy('REJECTED')}
                onClick={() => decide.mutate({ leaveId: request.leaveId, decision: 'REJECTED', note })}>Deny</Button>
            </div>
          </div>
          {noting && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
              <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={300}
                placeholder="A note that goes with your decision" className="field mt-3" />
            </motion.div>
          )}
        </div>
      </div>
    </motion.li>
  );
}

/** One of somebody's own requests. */
export function RequestRow({ request, showPerson }: { request: LeaveRequest; showPerson?: boolean }) {
  const me = useMe();
  const cancel = useCancelLeave();
  const status = LEAVE_STATUS[request.status];
  return (
    <motion.li layout className="flex items-center gap-3.5 border-b border-line py-3.5 last:border-0">
      {showPerson
        ? <Link to={`/people/${request.empId}`}><Avatar id={request.empId} gender={request.gender} size={40} /></Link>
        : <IconTile icon={LEAVE[request.leaveType].icon} size={40} />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {showPerson && <><Link to={`/people/${request.empId}`} className="text-link hover:underline">{request.fullName}</Link><span className="font-normal text-ink-2">, </span></>}
          {fmtRange(request.startDate, request.endDate)}
        </p>
        <p className="truncate text-[13px] text-ink-2">
          {LEAVE[request.leaveType].label}, {days(request.days)}
          {request.decidedByName && request.status !== 'CANCELLED' && `, ${status.label.toLowerCase()} by ${request.decidedByName}`}
          {request.decisionNote && `: “${request.decisionNote}”`}
        </p>
      </div>
      <Pill tone={status.tone} dot>{status.label}</Pill>
      {request.status === 'PENDING' && request.empId === me.empId && (
        <Button size="sm" variant="ghost" loading={cancel.isPending && cancel.variables === request.leaveId}
          onClick={() => cancel.mutate(request.leaveId)}>Cancel</Button>
      )}
    </motion.li>
  );
}

/** "tomorrow", "Tuesday", "Jan 4": only the relative words go lower case. */
function startsWhen(date: string, now: Date) {
  const when = relativeDay(date, now);
  return /^(Today|Tomorrow|Yesterday)$/.test(when) ? when.toLowerCase() : when;
}

/** Somebody who is away: only the name and the dates are known to everybody. */
export function OutRow({ item }: { item: WhoIsOut }) {
  const { clock, today } = useAuth();
  const now = clock();
  const away = item.startDate <= today && item.endDate >= today;
  return (
    <li className="flex items-center gap-3.5 border-b border-line py-3 last:border-0">
      <Link to={`/people/${item.empId}`}><Avatar id={item.empId} gender={item.gender} size={40} /></Link>
      <div className="min-w-0 flex-1">
        <Link to={`/people/${item.empId}`} className="font-semibold text-link hover:underline">{item.fullName}</Link>
        <p className="truncate text-[13px] text-ink-2">{item.positionTitle}, {item.deptName}</p>
      </div>
      <div className="text-right">
        <p className="text-[13.5px] font-medium">{fmtRange(item.startDate, item.endDate)}</p>
        <p className="text-[12.5px] text-ink-3">
          {away ? (item.endDate === today ? 'Back tomorrow' : `Back after ${fmtDate(item.endDate, 'EEE, MMM d')}`) : `Starts ${startsWhen(item.startDate, now)}`}
        </p>
      </div>
      <Pill tone={away ? 'sky' : 'grey'}>{away ? 'Out now' : days(item.days)}</Pill>
    </li>
  );
}
