// The month calendar of one person, and the dialog HR uses to correct a day.
import { useMutation, useQuery } from '@tanstack/react-query';
import { PencilLine } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useRefreshAll } from '../lib/actions';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cx, fmtDate, fmtHours, fmtTime, toDate } from '../lib/format';
import { ATTENDANCE, ATTENDANCE_STATUSES } from '../lib/meta';
import type { AttendanceDay, AttendanceStatus, MonthDay } from '../lib/types';
import { Button, CountUp, Field, Input, Modal, MonthPicker, notify, Problem, Skeleton, Swap } from './ui';

const WEEKDAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const TONE_BG: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-leaf-50 border-leaf-200',
  LATE: 'bg-[#fdf3dc] border-[#f3dca4]',
  HALF_DAY: 'bg-[#f7ebf5] border-[#e8c9e2]',
  ABSENT: 'bg-[#fdecef] border-[#f6c5cd]',
  LEAVE: 'bg-[#eaf1fd] border-[#c8dafa]',
};

export interface MarkTarget {
  empId: number;
  fullName: string;
  date: string;
  current?: { status: AttendanceStatus | null; checkIn: string | null; checkOut: string | null; note: string | null } | null;
}

const hhmm = (text: string | null | undefined) => (text && text.length > 10 ? text.slice(11, 16) : '');

/** HR sets or corrects one day. PKG_ATTENDANCE.MARK does the writing. */
export function MarkAttendance({ target, onClose }: { target: MarkTarget | null; onClose: () => void }) {
  const refresh = useRefreshAll();
  const [status, setStatus] = useState<AttendanceStatus>('PRESENT');
  const [checkIn, setCheckIn] = useState('08:00');
  const [checkOut, setCheckOut] = useState('16:00');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!target) return;
    setStatus(target.current?.status ?? 'PRESENT');
    setCheckIn(hhmm(target.current?.checkIn) || '08:00');
    setCheckOut(hhmm(target.current?.checkOut) || '16:00');
    setNote(target.current?.note ?? '');
  }, [target]);

  const timed = status === 'PRESENT' || status === 'LATE' || status === 'HALF_DAY';
  const save = useMutation({
    mutationFn: () => api.put('/attendance/mark', {
      empId: target!.empId, date: target!.date, status,
      checkIn: timed ? checkIn : null, checkOut: timed ? checkOut : null, note,
    }),
    onSuccess: () => { notify.done('Attendance saved'); refresh(); onClose(); },
    onError: notify.failed,
  });
  const clear = useMutation({
    mutationFn: () => api.del(`/attendance/mark?empId=${target!.empId}&date=${target!.date}`),
    onSuccess: () => { notify.done('Record removed'); refresh(); onClose(); },
    onError: notify.failed,
  });

  return (
    <Modal open={target !== null} onClose={onClose} icon={PencilLine} width={500}
      title={target ? target.fullName : ''} sub={target ? fmtDate(target.date, 'EEEE, MMMM d, yyyy') : ''}
      footer={<>
        {target?.current?.status && <Button variant="danger" className="mr-auto" loading={clear.isPending} onClick={() => clear.mutate()}>Remove Record</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
      </>}
    >
      <div className="grid gap-4">
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ink-2">That day they were</p>
          <div className="flex flex-wrap gap-2">
            {ATTENDANCE_STATUSES.map((s) => (
              <button key={s} type="button" onClick={() => setStatus(s)}
                className={cx('flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-semibold transition-all',
                  status === s ? 'border-transparent text-white shadow-card' : 'border-line bg-white text-ink-2 hover:border-[#bbb8b1]')}
                style={status === s ? { background: ATTENDANCE[s].color } : undefined}>
                <span className="size-2 rounded-full" style={{ background: status === s ? '#fff' : ATTENDANCE[s].color }} />
                {ATTENDANCE[s].label}
              </button>
            ))}
          </div>
        </div>
        <AnimatePresence initial={false}>
          {timed && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Clocked in"><Input type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="num" /></Field>
                <Field label="Clocked out"><Input type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="num" /></Field>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <Field label="Note" hint="Optional"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} /></Field>
      </div>
    </Modal>
  );
}

interface MonthData {
  month: string;
  rows: AttendanceDay[];
  days: MonthDay[];
}

function Summary({ rows }: { rows: AttendanceDay[] }) {
  const count = (s: AttendanceStatus) => rows.filter((r) => r.status === s).length;
  const hours = rows.reduce((s, r) => s + (r.hoursWorked ?? 0), 0);
  const worked = rows.filter((r) => r.hoursWorked != null).length;
  const tiles = [
    { label: 'Days present', value: count('PRESENT') + count('LATE'), color: ATTENDANCE.PRESENT.color },
    { label: 'Late arrivals', value: count('LATE'), color: ATTENDANCE.LATE.color },
    { label: 'Half days', value: count('HALF_DAY'), color: ATTENDANCE.HALF_DAY.color },
    { label: 'Days on leave', value: count('LEAVE'), color: ATTENDANCE.LEAVE.color },
    { label: 'Days absent', value: count('ABSENT'), color: ATTENDANCE.ABSENT.color },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-2xl border border-line bg-white px-4 py-3">
          <p className="display text-2xl" style={{ color: t.color }}><CountUp value={t.value} duration={0.6} /></p>
          <p className="text-[12.5px] text-ink-2">{t.label}</p>
        </div>
      ))}
      <div className="rounded-2xl border border-line bg-white px-4 py-3">
        <p className="display text-2xl text-ink">{fmtHours(hours)}</p>
        <p className="text-[12.5px] text-ink-2">{worked ? `Worked, ${fmtHours(hours / worked)} a day` : 'Worked'}</p>
      </div>
    </div>
  );
}

/** One month of one person as a Saturday-to-Friday calendar. */
export function AttendanceCalendar({ empId, fullName, canEdit }: { empId: number; fullName: string; canEdit?: boolean }) {
  const auth = useAuth();
  const [month, setMonth] = useState(auth.month);
  const [marking, setMarking] = useState<MarkTarget | null>(null);
  const query = useQuery({
    queryKey: ['attendance', empId, month],
    queryFn: () => api.get<MonthData>(`/employees/${empId}/attendance?month=${month}`),
  });

  const byDate = new Map((query.data?.rows ?? []).map((r) => [r.workDate, r]));
  const first = toDate(month);
  const offset = (first.getDay() + 1) % 7; // Saturday is the first column

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthPicker value={month} onChange={setMonth} max={auth.month} />
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-2">
          {ATTENDANCE_STATUSES.map((s) => (
            <li key={s} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: ATTENDANCE[s].color }} />{ATTENDANCE[s].label}</li>
          ))}
        </ul>
      </div>

      {query.error ? <Problem error={query.error} /> : !query.data ? <Skeleton className="h-[460px] !rounded-2xl" /> : (
        <>
          <Summary rows={query.data.rows} />
          <div className="rounded-2xl bg-white p-3 shadow-card">
            <div className="mb-1.5 grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((d) => <div key={d} className={cx('px-2 py-1 text-[12.5px] font-semibold', d === 'Fri' ? 'text-ink-3' : 'text-ink-2')}>{d}</div>)}
            </div>
            <Swap id={month} y={6} className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: offset }, (_, i) => <div key={`blank-${i}`} />)}
                {query.data.days.map((day) => {
                  const row = byDate.get(day.workDate);
                  const isToday = day.workDate === auth.today;
                  const weekend = day.working === 0;
                  const missing = !row && !weekend && day.future === 0 && !isToday;
                  const clickable = !!canEdit && day.future === 0;
                  const Cell = clickable ? 'button' : 'div';
                  return (
                    <Cell
                      key={day.day}
                      {...(clickable ? { type: 'button' as const, onClick: () => setMarking({ empId, fullName, date: day.workDate, current: row ?? null }) } : {})}
                      className={cx(
                        'group relative flex min-h-[86px] flex-col rounded-xl border p-2 text-left transition-all',
                        row ? TONE_BG[row.status] : weekend ? 'border-transparent bg-mist' : missing ? 'border-dashed border-[#d5d3cd] bg-white' : 'border-line bg-white',
                        day.future === 1 && 'opacity-45',
                        clickable && 'hover:-translate-y-0.5 hover:shadow-card',
                        isToday && 'ring-2 ring-leaf-500 ring-offset-1',
                      )}
                    >
                      <span className="flex items-center justify-between">
                        <span className={cx('num text-[13px] font-semibold', weekend && !row ? 'text-ink-3' : 'text-ink')}>{day.day}</span>
                        {row && <span className="size-2 rounded-full" style={{ background: ATTENDANCE[row.status].color }} />}
                        {clickable && <PencilLine size={12} className="absolute top-2 right-2 hidden text-ink-3 group-hover:block" />}
                      </span>
                      {row ? (
                        <span className="mt-auto">
                          <span className="block text-[12px] font-semibold" style={{ color: ATTENDANCE[row.status].color }}>{ATTENDANCE[row.status].label}</span>
                          {row.checkIn
                            ? <span className="num block text-[11.5px] text-ink-2">{fmtTime(row.checkIn).replace(' ', '')} – {row.checkOut ? fmtTime(row.checkOut).replace(' ', '') : '…'}</span>
                            : row.note && <span className="block truncate text-[11.5px] text-ink-2">{row.note}</span>}
                        </span>
                      ) : (
                        <span className="mt-auto text-[11.5px] text-ink-3">{weekend ? 'Day off' : missing ? 'No record' : isToday ? 'Today' : ''}</span>
                      )}
                    </Cell>
                  );
                })}
            </Swap>
          </div>
        </>
      )}
      <MarkAttendance target={marking} onClose={() => setMarking(null)} />
    </div>
  );
}

