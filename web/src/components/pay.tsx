// Payslips, and the allowances and deductions behind them.
import { useMutation, useQuery } from '@tanstack/react-query';
import { CirclePlus, Ellipsis, FileText, HandCoins, Lock, Printer, Receipt, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useRefreshAll } from '../lib/actions';
import { api } from '../lib/api';
import { useAuth, useMe } from '../lib/auth';
import { addMonths, compact, cx, fmtMonth, money, monthKey } from '../lib/format';
import { ALLOWANCE, COLORS, CURRENCY, DEDUCTION, PAYROLL_STATUS } from '../lib/meta';
import type { PayItem, Payslip } from '../lib/types';
import { Donut, Legend, TrendChart } from './charts';
import { LeafMark } from './Logo';
import {
  Button, Card, CountUp, Empty, Field, IconTile, Input, Menu, Modal, Money, MonthPicker, notify, Pill, Problem, SectionTitle, Select, Skeleton,
} from './ui';

interface SlipData {
  slip: Payslip;
  allowances: { item: string; amount: number; note: string | null }[];
  deductions: { item: string; amount: number; note: string | null }[];
}

// ------------------------------------------------------------------ payslip

function Line({ label, note, amount, strong, minus }: { label: string; note?: string | null; amount: number; strong?: boolean; minus?: boolean }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-4 py-2', strong ? 'border-t border-ink/15 font-semibold' : 'border-b border-line last:border-0')}>
      <span>
        {label}
        {note && <span className="ml-2 text-[12.5px] font-normal text-ink-3">{note}</span>}
      </span>
      <span className="num whitespace-nowrap">{minus && amount > 0 ? '− ' : ''}{new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 }).format(amount)}</span>
    </div>
  );
}

export function PayslipModal({ target, onClose }: { target: { empId: number; month: string } | null; onClose: () => void }) {
  const query = useQuery({
    queryKey: ['payslip', target?.empId, target?.month],
    queryFn: () => api.get<SlipData>(`/payslips/${target!.empId}/${target!.month}`),
    enabled: target !== null,
  });
  const d = query.data;
  const s = d?.slip;
  const absenceDays = s ? s.daysAbsent + s.daysUnpaidLeave + s.daysNotEmployed : 0;

  return (
    <Modal open={target !== null} onClose={onClose} icon={FileText} width={700}
      title="Payslip" sub={target ? fmtMonth(target.month) : ''}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Close</Button>
        <Button variant="primary" icon={Printer} disabled={!d} onClick={() => window.print()}>Print</Button>
      </>}
    >
      {query.error ? <Problem error={query.error} /> : !s || !d ? <Skeleton className="h-96" /> : (
        <div className="print-area rounded-2xl border border-line bg-white p-6">
          <div className="flex items-start justify-between border-b border-line pb-4">
            <div>
              <span className="flex items-center gap-2 text-leaf-600"><LeafMark size={22} /><span className="text-lg font-extrabold tracking-tight">greenline</span><span className="font-light">HR</span></span>
              <p className="mt-3 display text-xl text-ink">{s.fullName}</p>
              <p className="text-[13px] text-ink-2">{s.positionTitle}, {s.deptName}</p>
              <p className="text-[13px] text-ink-3">Employee #{s.empId}{s.bankAccount ? `, account ${s.bankAccount}` : ''}</p>
            </div>
            <div className="text-right">
              <p className="display text-xl text-leaf-700">{fmtMonth(s.payMonth)}</p>
              <p className="text-[13px] text-ink-2">Monthly salary</p>
              <div className="mt-1.5"><Pill tone={PAYROLL_STATUS[s.status].tone} dot>{PAYROLL_STATUS[s.status].label}</Pill></div>
            </div>
          </div>

          <dl className="grid grid-cols-3 gap-x-4 gap-y-2 border-b border-line py-4 text-[13px] sm:grid-cols-6">
            {[
              ['Working days', s.workingDays], ['Present', s.daysPresent], ['Paid leave', s.daysPaidLeave],
              ['Unpaid leave', s.daysUnpaidLeave], ['Absent', s.daysAbsent], ['Late', s.lateCount],
            ].map(([label, value]) => (
              <div key={label}><dt className="text-ink-3">{label}</dt><dd className="num text-base font-semibold">{value}</dd></div>
            ))}
          </dl>

          <div className="grid gap-x-8 gap-y-4 pt-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[13px] font-semibold text-leaf-700">Earnings ({CURRENCY})</p>
              <Line label="Basic salary" amount={s.basicSalary} />
              {d.allowances.map((a, i) => <Line key={i} label={ALLOWANCE[a.item]?.label ?? a.item} note={a.note} amount={a.amount} />)}
              <Line label="Gross pay" amount={s.grossPay} strong />
            </div>
            <div>
              <p className="mb-1 text-[13px] font-semibold text-[#b3283f]">Deductions ({CURRENCY})</p>
              {s.absenceDeduction > 0 && <Line label="Days not worked" note={`${absenceDays} of ${s.workingDays} days`} amount={s.absenceDeduction} minus />}
              <Line label="Income tax" amount={s.incomeTax} minus />
              {d.deductions.map((x, i) => <Line key={i} label={DEDUCTION[x.item]?.label ?? x.item} note={x.note} amount={x.amount} minus />)}
              <Line label="Total deductions" amount={s.totalDeductions} strong minus />
            </div>
          </div>

          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            className="mt-5 flex items-center justify-between rounded-2xl bg-leaf-600 px-5 py-4 text-white">
            <div>
              <p className="text-[13px] text-white/80">Net pay</p>
              <p className="text-[12.5px] text-white/60">Gross pay minus all deductions</p>
            </div>
            <p className="display text-[28px]"><span className="mr-1.5 text-base font-medium opacity-70">{CURRENCY}</span><CountUp value={s.netPay} decimals={2} /></p>
          </motion.div>
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ allowances and deductions

type Kind = 'allowance' | 'deduction';

function period(item: PayItem) {
  const start = monthKey(item.startMonth);
  const end = item.endMonth ? monthKey(item.endMonth) : null;
  if (end === start) return `${fmtMonth(start, 'MMM yyyy')} only`;
  if (end) return `${fmtMonth(start, 'MMM yyyy')} to ${fmtMonth(end, 'MMM yyyy')}`;
  return `Every month since ${fmtMonth(start, 'MMM yyyy')}`;
}

function AddPayItem({ kind, empId, open, onClose }: { kind: Kind; empId: number; open: boolean; onClose: () => void }) {
  const { month } = useAuth();
  const refresh = useRefreshAll();
  const meta = kind === 'allowance' ? ALLOWANCE : DEDUCTION;
  const [type, setType] = useState('');
  const [amount, setAmount] = useState('');
  const [startMonth, setStartMonth] = useState(month);
  const [once, setOnce] = useState('ongoing');
  const [endMonth, setEndMonth] = useState(addMonths(month, 5));
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) { setType(''); setAmount(''); setStartMonth(month); setOnce('ongoing'); setEndMonth(addMonths(month, 5)); setNote(''); }
  }, [open, month]);

  const save = useMutation({
    mutationFn: () => api.post(`/employees/${empId}/${kind}s`, {
      type, amount, startMonth, note,
      endMonth: once === 'once' ? startMonth : once === 'until' ? endMonth : null,
    }),
    onSuccess: () => { notify.done(kind === 'allowance' ? 'Allowance added' : 'Deduction added', 'It counts from the next payroll run.'); refresh(); onClose(); },
    onError: notify.failed,
  });

  return (
    <Modal open={open} onClose={onClose} width={500} icon={kind === 'allowance' ? CirclePlus : HandCoins}
      title={kind === 'allowance' ? 'Add Allowance' : 'Add Deduction'}
      sub={kind === 'allowance' ? 'Paid on top of the basic salary.' : 'Taken off the salary. Tax and absence are calculated by the payroll itself.'}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" loading={save.isPending} disabled={!type || !(Number(amount) > 0)} onClick={() => save.mutate()}>Add</Button>
      </>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <Select value={type} onChange={setType} options={Object.entries(meta).map(([value, m]) => ({ value, label: m.label, icon: m.icon }))} />
        </Field>
        <Field label={`Amount per month (${CURRENCY})`}>
          <Input inputMode="numeric" className="num" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
        </Field>
        <Field label="How long">
          <Select value={once} onChange={setOnce} options={[
            { value: 'ongoing', label: 'Every month', hint: 'Until somebody ends it' },
            { value: 'once', label: 'One month only', hint: 'A bonus, an advance' },
            { value: 'until', label: 'Until a month', hint: 'A loan with instalments' },
          ]} />
        </Field>
        <Field label={once === 'once' ? 'Month' : 'First month'}>
          <MonthPicker value={startMonth} onChange={setStartMonth} />
        </Field>
        {once === 'until' && <Field label="Last month"><MonthPicker value={endMonth} onChange={setEndMonth} min={startMonth} /></Field>}
        <Field label="Note" className="col-span-full" hint="Shown on the payslip"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} /></Field>
      </div>
    </Modal>
  );
}

function PayItems({ kind, items, empId, canEdit }: { kind: Kind; items: PayItem[]; empId: number; canEdit: boolean }) {
  const { month } = useAuth();
  const refresh = useRefreshAll();
  const [adding, setAdding] = useState(false);
  const meta = kind === 'allowance' ? ALLOWANCE : DEDUCTION;
  const idOf = (i: PayItem) => (kind === 'allowance' ? i.allowanceId : i.deductionId)!;
  const typeOf = (i: PayItem) => (kind === 'allowance' ? i.allowanceType : i.deductionType)!;
  const running = (i: PayItem) => monthKey(i.startMonth) <= month && (!i.endMonth || monthKey(i.endMonth) >= month);

  const end = useMutation({
    mutationFn: (id: number) => api.put(`/${kind}s/${id}/end`, { endMonth: month }),
    onSuccess: () => { notify.done('It ends after this month'); refresh(); },
    onError: notify.failed,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/${kind}s/${id}`),
    onSuccess: () => { notify.done('Removed'); refresh(); },
    onError: notify.failed,
  });

  const total = items.filter(running).reduce((s, i) => s + i.amount, 0);
  return (
    <Card>
      <SectionTitle icon={kind === 'allowance' ? Wallet : Receipt}
        action={canEdit && <Button size="sm" icon={CirclePlus} onClick={() => setAdding(true)}>Add</Button>}>
        {kind === 'allowance' ? 'Allowances' : 'Deductions'}
      </SectionTitle>
      {items.length === 0 ? <p className="py-4 text-ink-3">None.</p> : (
        <ul>
          {items.map((item) => {
            const m = meta[typeOf(item)] ?? meta.OTHER;
            const live = running(item);
            return (
              <li key={idOf(item)} className={cx('flex items-center gap-3 border-b border-line py-3 last:border-0', !live && 'opacity-55')}>
                <IconTile icon={m.icon} size={38} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{m.label}</p>
                  <p className="truncate text-[12.5px] text-ink-2">{period(item)}{item.note ? `, ${item.note}` : ''}</p>
                </div>
                <Money value={item.amount} className="font-semibold" />
                {canEdit && (
                  <Menu
                    trigger={<button type="button" aria-label="More" className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-fog hover:text-ink"><Ellipsis size={17} /></button>}
                    items={[
                      { label: 'End after this month', onSelect: () => end.mutate(idOf(item)), disabled: !live || monthKey(item.endMonth ?? '') === month },
                      { label: 'Delete', danger: true, onSelect: () => remove.mutate(idOf(item)), separatorBefore: true },
                    ]}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex items-center justify-between rounded-xl bg-mist px-4 py-2.5 text-[13.5px]">
        <span className="text-ink-2">Running this month</span>
        <Money value={total} className="font-semibold" />
      </div>
      <AddPayItem kind={kind} empId={empId} open={adding} onClose={() => setAdding(false)} />
    </Card>
  );
}

// ------------------------------------------------------------------ the Pay Info tab

interface PayData {
  payslips: Payslip[];
  allowances: PayItem[];
  deductions: PayItem[];
}

export function PayTab({ empId, fullName }: { empId: number; fullName: string }) {
  const me = useMe();
  const isHr = me.level === 'ADMIN';
  const [viewing, setViewing] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['pay', empId], queryFn: () => api.get<PayData>(`/employees/${empId}/pay`) });

  const data = query.data;
  const finals = useMemo(() => (data?.payslips ?? []).filter((p) => p.status === 'FINAL'), [data]);
  const last = finals[0];
  const year = last ? last.payMonth.slice(0, 4) : '';
  const ytd = finals.filter((p) => p.payMonth.startsWith(year));
  const sum = (pick: (p: Payslip) => number) => ytd.reduce((s, p) => s + pick(p), 0);
  const gross = sum((p) => p.grossPay);
  const shares = [
    { label: 'Take-home pay', value: sum((p) => p.netPay), color: COLORS.leaf },
    { label: 'Income tax', value: sum((p) => p.incomeTax), color: COLORS.rose },
    { label: 'Other deductions', value: sum((p) => p.otherDeductions), color: COLORS.sun },
    { label: 'Days not worked', value: sum((p) => p.absenceDeduction), color: COLORS.plum },
  ];
  const trend = [...finals].reverse().map((p) => ({ month: fmtMonth(p.payMonth, 'MMM'), net: p.netPay }));

  if (query.error) return <Problem error={query.error} />;
  if (!data) return <div className="grid gap-5"><Skeleton className="h-72 !rounded-2xl" /><Skeleton className="h-64 !rounded-2xl" /></div>;

  return (
    <div className="grid gap-5">
      <p className="flex items-center gap-2 text-[13px] text-ink-3">
        <Lock size={13} />
        {isHr ? `Only HR and ${fullName.split(' ')[0]} can open this tab.` : 'Only you and HR can open this tab.'}
      </p>

      {!last ? (
        <Card><Empty icon={FileText} title="No payslip yet">The first one appears when HR finalizes a payroll month.</Empty></Card>
      ) : (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="display text-[26px] text-leaf-700">Last Payslip</h2>
            <Button size="sm" onClick={() => setViewing(monthKey(last.payMonth))}>View Payslip</Button>
          </div>
          <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[13px] text-ink-2">{fmtMonth(last.payMonth)}</p>
                  <p className="font-semibold">{fullName}</p>
                </div>
                <p className="display text-[34px] text-leaf-700"><span className="mr-1.5 text-lg font-medium opacity-60">{CURRENCY}</span><CountUp value={last.netPay} /></p>
              </div>
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-[13px]">
                <div><dt className="text-ink-3">Gross pay</dt><dd className="num font-semibold">{money(last.grossPay)}</dd></div>
                <div><dt className="text-ink-3">Tax</dt><dd className="num font-semibold">{money(last.incomeTax)}</dd></div>
                <div><dt className="text-ink-3">Deductions</dt><dd className="num font-semibold">{money(last.otherDeductions + last.absenceDeduction)}</dd></div>
              </dl>
              <div className="mt-4">
                <TrendChart data={trend} xKey="month" yKey="net" label="Net pay" height={170} format={compact} yWidth={40} />
              </div>
            </div>
            <div className="rounded-2xl bg-mist p-4">
              <p className="mb-3 text-[13.5px] font-semibold">Year to date, {year}</p>
              <div className="flex justify-center">
                <Donut data={shares} size={150} thickness={16} format={money}
                  center={<div><p className="display num text-xl">{compact(gross)}</p><p className="text-[11px] text-ink-3">gross pay</p></div>} />
              </div>
              <Legend className="mt-4 grid gap-2" items={shares.filter((x) => x.value > 0).map((x) => ({
                label: x.label, color: x.color, value: `${money(x.value)} (${gross ? Math.round((x.value / gross) * 100) : 0}%)`,
              }))} />
            </div>
          </div>
        </Card>
      )}

      {data.payslips.length > 0 && (
        <Card>
          <h2 className="display mb-4 text-[22px] text-leaf-700">Payslips</h2>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Pay month</th><th className="right">Gross pay</th><th className="right">Tax</th><th className="right">Deductions</th><th className="right">Net pay</th><th /></tr>
              </thead>
              <tbody>
                {data.payslips.map((p) => (
                  <tr key={p.payrollId} className="cursor-pointer transition-colors hover:bg-mist" onClick={() => setViewing(monthKey(p.payMonth))}>
                    <td className="font-semibold">{fmtMonth(p.payMonth)}{p.status === 'DRAFT' && <Pill tone="amber" className="ml-2">Draft</Pill>}</td>
                    <td className="right num">{money(p.grossPay)}</td>
                    <td className="right num text-ink-2">{money(p.incomeTax)}</td>
                    <td className="right num text-ink-2">{money(p.otherDeductions + p.absenceDeduction)}</td>
                    <td className="right num font-semibold text-leaf-700">{money(p.netPay)}</td>
                    <td className="right"><span className="text-[13px] font-semibold text-link">View</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <PayItems kind="allowance" items={data.allowances} empId={empId} canEdit={isHr} />
        <PayItems kind="deduction" items={data.deductions} empId={empId} canEdit={isHr} />
      </div>

      <PayslipModal target={viewing ? { empId, month: viewing } : null} onClose={() => setViewing(null)} />
    </div>
  );
}
