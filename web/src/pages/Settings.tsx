import { useMutation, useQuery } from '@tanstack/react-query';
import { BriefcaseBusiness, Building2, CirclePlus, Ellipsis, KeyRound, Lock, LockOpen, Pencil, ShieldCheck, Trash2, UserRoundPlus, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { Fragment, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Button, Card, Confirm, Field, Input, Menu, Modal, notify, Page, PageHeader, Pill, Problem, Rise, Select, Skeleton, spring, Swap } from '../components/ui';
import { useRefreshAll } from '../lib/actions';
import { api } from '../lib/api';
import { useMe } from '../lib/auth';
import { cx, fmtDate, money } from '../lib/format';
import { CURRENCY, LEVEL } from '../lib/meta';
import type { Department, Employee, Gender, Level, Position } from '../lib/types';

type Tab = 'departments' | 'positions' | 'access';
const TABS: { value: Tab; label: string; icon: LucideIcon; blurb: string }[] = [
  { value: 'departments', label: 'Departments', icon: Building2, blurb: 'Where people work and who leads them' },
  { value: 'positions', label: 'Positions', icon: BriefcaseBusiness, blurb: 'Job titles and their salary ranges' },
  { value: 'access', label: 'Access', icon: KeyRound, blurb: 'Oracle logins and their roles' },
];

function useSave<T>(fn: (input: T) => Promise<unknown>, done: string, after?: () => void) {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { notify.done(done); refresh(); after?.(); },
    onError: notify.failed,
  });
}

// ------------------------------------------------------------------ departments

function Departments() {
  const [editing, setEditing] = useState<Department | 'new' | null>(null);
  const [removing, setRemoving] = useState<Department | null>(null);
  const [form, setForm] = useState({ deptName: '', location: '', managerId: '' });
  const query = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Department[]>('/departments') });
  const people = useQuery({ queryKey: ['employees'], queryFn: () => api.get<Employee[]>('/employees') });

  useEffect(() => {
    if (editing === 'new') setForm({ deptName: '', location: 'Kabul', managerId: '' });
    else if (editing) setForm({ deptName: editing.deptName, location: editing.location, managerId: editing.managerId ? String(editing.managerId) : '' });
  }, [editing]);

  const save = useSave(
    () => (editing === 'new' ? api.post('/departments', form) : api.put(`/departments/${(editing as Department).deptId}`, form)),
    'Department saved', () => setEditing(null));
  const remove = useSave(() => api.del(`/departments/${removing!.deptId}`), 'Department removed', () => setRemoving(null));

  return (
    <Card pad={false}>
      <div className="flex items-center justify-between p-5 pb-3">
        <h2 className="display text-[21px] text-leaf-700">Departments</h2>
        <Button variant="primary" size="sm" icon={CirclePlus} onClick={() => setEditing('new')}>Add Department</Button>
      </div>
      {query.error ? <div className="p-5"><Problem error={query.error} /></div> : !query.data ? <div className="p-5"><Skeleton className="h-48" /></div> : (
        <div className="overflow-x-auto px-5 pb-5">
          <table className="table">
            <thead><tr><th>Department</th><th>Location</th><th>Led by</th><th className="right">People</th><th /></tr></thead>
            <tbody>
              {query.data.map((d) => {
                const lead = people.data?.find((p) => p.empId === d.managerId);
                return (
                  <tr key={d.deptId}>
                    <td className="font-semibold">{d.deptName}</td>
                    <td className="text-ink-2">{d.location}</td>
                    <td>{lead ? (
                      <Link to={`/people/${lead.empId}`} className="flex items-center gap-2.5">
                        <Avatar id={lead.empId} gender={lead.gender} size={30} /><span className="text-link hover:underline">{lead.fullName}</span>
                      </Link>
                    ) : <span className="text-ink-3">{d.managerName ?? 'Nobody yet'}</span>}</td>
                    <td className="right num font-semibold">{d.headcount}</td>
                    <td className="right">
                      <Menu trigger={<button type="button" aria-label="More" className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-fog hover:text-ink"><Ellipsis size={17} /></button>}
                        items={[{ label: 'Edit', icon: Pencil, onSelect: () => setEditing(d) }, { label: 'Remove', icon: Trash2, danger: true, onSelect: () => setRemoving(d), separatorBefore: true }]} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} icon={Building2} width={480}
        title={editing === 'new' ? 'Add Department' : 'Edit Department'}
        footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined)}>Save</Button></>}>
        <div className="grid gap-4">
          <Field label="Name"><Input autoFocus value={form.deptName} onChange={(e) => setForm({ ...form, deptName: e.target.value })} /></Field>
          <Field label="Location"><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
          <Field label="Led by">
            <Select value={form.managerId || 'none'} onChange={(v) => setForm({ ...form, managerId: v === 'none' ? '' : v })}
              options={[{ value: 'none', label: 'Nobody yet' }, ...(people.data ?? []).filter((p) => p.status === 'ACTIVE').map((p) => ({ value: String(p.empId), label: p.fullName, hint: p.positionTitle }))]} />
          </Field>
        </div>
      </Modal>
      <Confirm open={removing !== null} onClose={() => setRemoving(null)} onConfirm={() => remove.mutate(undefined)} loading={remove.isPending}
        title={`Remove ${removing?.deptName}?`} confirmLabel="Remove" danger>
        Oracle only allows this when no employee and no position belongs to the department any more.
      </Confirm>
    </Card>
  );
}

// ------------------------------------------------------------------ positions

function Positions() {
  const [editing, setEditing] = useState<Position | 'new' | null>(null);
  const [removing, setRemoving] = useState<Position | null>(null);
  const [form, setForm] = useState({ title: '', deptId: '', minSalary: '', maxSalary: '' });
  const query = useQuery({ queryKey: ['positions'], queryFn: () => api.get<Position[]>('/positions') });
  const departments = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Department[]>('/departments') });

  useEffect(() => {
    if (editing === 'new') setForm({ title: '', deptId: '', minSalary: '', maxSalary: '' });
    else if (editing) setForm({ title: editing.title, deptId: String(editing.deptId), minSalary: String(editing.minSalary), maxSalary: String(editing.maxSalary) });
  }, [editing]);

  const save = useSave(
    () => (editing === 'new' ? api.post('/positions', form) : api.put(`/positions/${(editing as Position).positionId}`, form)),
    'Position saved', () => setEditing(null));
  const remove = useSave(() => api.del(`/positions/${removing!.positionId}`), 'Position removed', () => setRemoving(null));
  const top = Math.max(...(query.data ?? []).map((p) => p.maxSalary), 1);
  const digits = (v: string) => v.replace(/[^\d.]/g, '');

  return (
    <Card pad={false}>
      <div className="flex items-center justify-between p-5 pb-3">
        <h2 className="display text-[21px] text-leaf-700">Positions</h2>
        <Button variant="primary" size="sm" icon={CirclePlus} onClick={() => setEditing('new')}>Add Position</Button>
      </div>
      {query.error ? <div className="p-5"><Problem error={query.error} /></div> : !query.data ? <div className="p-5"><Skeleton className="h-64" /></div> : (
        <div className="overflow-x-auto px-5 pb-5">
          <table className="table">
            <thead><tr><th>Position</th><th className="w-[38%]">Salary range per month ({CURRENCY})</th><th className="right">People</th><th /></tr></thead>
            <tbody>
              {query.data.map((p, i) => {
                const header = i === 0 || query.data[i - 1].deptName !== p.deptName;
                return (
                  <Fragment key={p.positionId}>
                    {header && <tr><td colSpan={4} className="!border-b-0 !pt-5 !pb-1 text-[13px] font-semibold text-leaf-700">{p.deptName}</td></tr>}
                    <tr>
                      <td className="font-semibold">{p.title}</td>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="num w-16 text-right text-[13px] text-ink-2">{money(p.minSalary)}</span>
                          <div className="relative h-2 flex-1 rounded-full bg-fog">
                            <motion.div className="absolute inset-y-0 rounded-full bg-leaf-400"
                              initial={{ left: `${(p.minSalary / top) * 100}%`, width: 0 }}
                              animate={{ left: `${(p.minSalary / top) * 100}%`, width: `${((p.maxSalary - p.minSalary) / top) * 100}%` }}
                              transition={{ duration: 0.8, delay: Math.min(i * 0.02, 0.4), ease: [0.16, 1, 0.3, 1] }} />
                          </div>
                          <span className="num w-16 text-[13px] font-medium">{money(p.maxSalary)}</span>
                        </div>
                      </td>
                      <td className="right num font-semibold">{p.people}</td>
                      <td className="right">
                        <Menu trigger={<button type="button" aria-label="More" className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-fog hover:text-ink"><Ellipsis size={17} /></button>}
                          items={[{ label: 'Edit', icon: Pencil, onSelect: () => setEditing(p) }, { label: 'Remove', icon: Trash2, danger: true, onSelect: () => setRemoving(p), separatorBefore: true }]} />
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} icon={BriefcaseBusiness} width={500}
        title={editing === 'new' ? 'Add Position' : 'Edit Position'} sub="A salary outside this range is refused by a trigger on EMPLOYEE."
        footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined)}>Save</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" className="col-span-full"><Input autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Department" className="col-span-full">
            <Select value={form.deptId} onChange={(v) => setForm({ ...form, deptId: v })} options={(departments.data ?? []).map((d) => ({ value: String(d.deptId), label: d.deptName }))} />
          </Field>
          <Field label={`Lowest salary (${CURRENCY})`}><Input inputMode="numeric" className="num" value={form.minSalary} onChange={(e) => setForm({ ...form, minSalary: digits(e.target.value) })} /></Field>
          <Field label={`Highest salary (${CURRENCY})`}><Input inputMode="numeric" className="num" value={form.maxSalary} onChange={(e) => setForm({ ...form, maxSalary: digits(e.target.value) })} /></Field>
        </div>
      </Modal>
      <Confirm open={removing !== null} onClose={() => setRemoving(null)} onConfirm={() => remove.mutate(undefined)} loading={remove.isPending}
        title={`Remove ${removing?.title}?`} confirmLabel="Remove" danger>
        Oracle only allows this when nobody holds the position.
      </Confirm>
    </Card>
  );
}

// ------------------------------------------------------------------ access

interface Login {
  empId: number; fullName: string; gender: Gender; deptName: string; positionTitle: string; empStatus: string;
  dbUsername: string | null; accountStatus: string | null; created: string | null; lastLogin: string | null; accessLevel: Level | null;
}

const LEVEL_OPTIONS = (['EMPLOYEE', 'MANAGER', 'ADMIN'] as Level[]).map((l) => ({ value: l, label: LEVEL[l].label, hint: LEVEL[l].blurb }));

function Access() {
  const me = useMe();
  const [creating, setCreating] = useState<Login | null>(null);
  const [resetting, setResetting] = useState<Login | null>(null);
  const [level, setLevel] = useState<string>('EMPLOYEE');
  const [password, setPassword] = useState('');
  const query = useQuery({ queryKey: ['access'], queryFn: () => api.get<Login[]>('/access') });

  useEffect(() => { setPassword(''); setLevel('EMPLOYEE'); }, [creating, resetting]);

  const create = useSave(() => api.post(`/access/${creating!.empId}/login`, { level, password }), 'Login created', () => setCreating(null));
  const reset = useSave(() => api.post(`/access/${resetting!.empId}/password`, { password }), 'Password changed', () => setResetting(null));
  const changeLevel = useSave((input: { empId: number; level: string }) => api.post(`/access/${input.empId}/level`, { level: input.level }), 'Access level changed');
  const lock = useSave((input: { empId: number; locked: boolean }) => api.post(`/access/${input.empId}/lock`, { locked: input.locked }), 'Login updated');

  return (
    <Card pad={false}>
      <div className="p-5 pb-3">
        <h2 className="display text-[21px] text-leaf-700">Access</h2>
        <p className="mt-1 max-w-2xl text-[13.5px] text-ink-2">
          Every person signs in with an own Oracle account. The access level is a database role, so changing it here changes what Oracle lets that person read.
        </p>
      </div>
      {query.error ? <div className="p-5"><Problem error={query.error} /></div> : !query.data ? <div className="p-5"><Skeleton className="h-64" /></div> : (
        <div className="overflow-x-auto px-5 pb-5">
          <table className="table">
            <thead><tr><th>Person</th><th>Oracle login</th><th className="w-48">Access level</th><th>Status</th><th>Last sign-in</th><th /></tr></thead>
            <tbody>
              {query.data.map((l, i) => {
                const locked = !!l.accountStatus && l.accountStatus.includes('LOCKED');
                const self = l.empId === me.empId;
                return (
                  <motion.tr key={l.empId} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.012, 0.3) }}>
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar id={l.empId} gender={l.gender} size={36} />
                        <div><Link to={`/people/${l.empId}`} className="font-semibold text-link hover:underline">{l.fullName}</Link><p className="text-[12.5px] text-ink-2">{l.positionTitle}</p></div>
                      </div>
                    </td>
                    <td>{l.dbUsername ? <span className="font-mono text-[13px]">{l.dbUsername}</span> : <span className="text-ink-3">No login</span>}</td>
                    <td>
                      {l.dbUsername && l.accessLevel
                        ? <Select size="sm" value={l.accessLevel} disabled={self || changeLevel.isPending} options={LEVEL_OPTIONS}
                            onChange={(v) => changeLevel.mutate({ empId: l.empId, level: v })} />
                        : <span className="text-ink-3">None</span>}
                    </td>
                    <td>{l.dbUsername ? <Pill tone={locked ? 'rose' : 'green'} dot>{locked ? 'Locked' : 'Open'}</Pill> : null}</td>
                    <td className="text-ink-2">{l.lastLogin ? fmtDate(l.lastLogin, 'MMM d, h:mm a') : l.dbUsername ? 'Never' : ''}</td>
                    <td className="right">
                      {l.dbUsername ? (
                        <Menu trigger={<button type="button" aria-label="More" className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-fog hover:text-ink"><Ellipsis size={17} /></button>}
                          items={[
                            { label: 'Set a new password', icon: KeyRound, onSelect: () => setResetting(l) },
                            { label: locked ? 'Unlock the login' : 'Lock the login', icon: locked ? LockOpen : Lock, disabled: self, danger: !locked,
                              onSelect: () => lock.mutate({ empId: l.empId, locked: !locked }), separatorBefore: true },
                          ]} />
                      ) : <Button size="sm" icon={UserRoundPlus} onClick={() => setCreating(l)}>Create Login</Button>}
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={creating !== null} onClose={() => setCreating(null)} icon={ShieldCheck} width={500}
        title={`Create a login for ${creating?.fullName ?? ''}`} sub="PKG_ACCESS creates the Oracle user and grants the role."
        footer={<><Button variant="ghost" onClick={() => setCreating(null)}>Cancel</Button><Button variant="primary" loading={create.isPending} onClick={() => create.mutate(undefined)}>Create Login</Button></>}>
        <div className="grid gap-4">
          <Field label="Access level"><Select value={level} onChange={setLevel} options={LEVEL_OPTIONS} /></Field>
          <Field label="First password" hint="At least 8 characters. Tell it to the person; they sign in with it.">
            <Input type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        </div>
      </Modal>
      <Modal open={resetting !== null} onClose={() => setResetting(null)} icon={KeyRound} width={460}
        title={`New password for ${resetting?.dbUsername ?? ''}`} sub="The login is unlocked at the same time."
        footer={<><Button variant="ghost" onClick={() => setResetting(null)}>Cancel</Button><Button variant="primary" loading={reset.isPending} onClick={() => reset.mutate(undefined)}>Change Password</Button></>}>
        <Field label="New password" hint="At least 8 characters.">
          <Input type="text" autoComplete="off" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </Modal>
    </Card>
  );
}

// ------------------------------------------------------------------ page

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab') as Tab | null;
  const tab: Tab = TABS.some((t) => t.value === asked) ? asked! : 'departments';

  return (
    <Page>
      <PageHeader title="Settings" sub="Set-up that only HR can change." />
      <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <Rise>
          <nav aria-label="Settings" className="grid gap-1">
            {TABS.map((t) => {
              const active = t.value === tab;
              return (
                <button key={t.value} type="button" onClick={() => setParams({ tab: t.value }, { replace: true })}
                  className={cx('relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-colors', active ? 'text-leaf-700' : 'text-ink-2 hover:bg-fog')}>
                  {active && <motion.span layoutId="settings-tab" transition={spring} className="absolute inset-0 rounded-xl bg-white shadow-card" />}
                  <t.icon size={18} className="relative shrink-0" />
                  <span className="relative">
                    <span className="block font-semibold">{t.label}</span>
                    <span className="block text-[12.5px] font-normal text-ink-3">{t.blurb}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </Rise>
        <Rise>
          <Swap id={tab}>
            {tab === 'departments' && <Departments />}
            {tab === 'positions' && <Positions />}
            {tab === 'access' && <Access />}
          </Swap>
        </Rise>
      </div>
    </Page>
  );
}
