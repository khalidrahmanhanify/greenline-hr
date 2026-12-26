import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, List, Lock, Mail, MapPin, Phone, Search, UserRoundPlus, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { EmployeeForm } from '../components/EmployeeForm';
import { Button, Card, Empty, Money, Page, PageHeader, Pill, Problem, Segmented, Select, Skeleton, spring, Swap, Tip } from '../components/ui';
import { api } from '../lib/api';
import { useMe } from '../lib/auth';
import { fmtDate, plural } from '../lib/format';
import type { Department, Employee } from '../lib/types';

type View = 'list' | 'cards';

export function People() {
  const me = useMe();
  const navigate = useNavigate();
  const isHr = me.level === 'ADMIN';
  const [view, setView] = useState<View>('list');
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('all');
  const [adding, setAdding] = useState(false);

  const people = useQuery({ queryKey: ['employees'], queryFn: () => api.get<Employee[]>('/employees') });
  const departments = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Department[]>('/departments') });

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (people.data ?? []).filter((p) =>
      (dept === 'all' || String(p.deptId) === dept) &&
      (!term || `${p.fullName} ${p.positionTitle} ${p.deptName} ${p.email}`.toLowerCase().includes(term)));
  }, [people.data, search, dept]);

  // Oracle only sends BASIC_SALARY to HR: for everybody else the column is not in the view.
  const hasSalary = shown.some((p) => p.basicSalary != null);

  return (
    <Page>
      <PageHeader title="People" sub={people.data ? `${people.data.filter((p) => p.status === 'ACTIVE').length} people in ${plural(departments.data?.length ?? 0, 'department')}` : ' '}>
        {isHr && <Button variant="primary" icon={UserRoundPlus} onClick={() => setAdding(true)}>New Employee</Button>}
      </PageHeader>

      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex h-9 w-64 items-center gap-2 rounded-full border border-line bg-white px-3.5 focus-within:border-leaf-500 focus-within:shadow-[0_0_0_3px_rgb(65_141_34/0.18)]">
            <Search size={15} className="text-ink-3" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or job" aria-label="Search people"
              className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-ink-3" />
          </div>
          <div className="w-56">
            <Select size="sm" value={dept} onChange={setDept}
              options={[{ value: 'all', label: 'All departments' }, ...(departments.data ?? []).map((d) => ({ value: String(d.deptId), label: d.deptName }))]} />
          </div>
          <span className="flex items-center gap-1.5 text-[13px] text-ink-2"><Users size={15} />{shown.length}</span>
          <div className="ml-auto">
            <Segmented<View> id="people-view" value={view} onChange={setView}
              items={[{ value: 'list', label: 'List', icon: List }, { value: 'cards', label: 'Directory', icon: LayoutGrid }]} />
          </div>
        </div>

        {people.error ? <div className="p-4"><Problem error={people.error} /></div>
          : !people.data ? <div className="grid gap-2 p-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>
          : shown.length === 0 ? <Empty icon={Users} title="Nobody matches">Try another name or department.</Empty>
          : (
            <Swap id={view}>
              {view === 'list' ? (
                <div className="overflow-x-auto px-4 pb-4">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th><th>Employee #</th><th>Department</th><th>Location</th><th>Hire date</th>
                        {hasSalary && (
                          <th className="right">
                            <Tip text="Only HR receives this column from Oracle">
                              <span className="inline-flex items-center gap-1.5"><Lock size={13} /> Basic salary</span>
                            </Tip>
                          </th>
                        )}
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((p, i) => (
                        <motion.tr
                          key={p.empId}
                          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.018, 0.4), duration: 0.25 }}
                          onClick={() => navigate(`/people/${p.empId}`)}
                          className="cursor-pointer transition-colors hover:bg-mist"
                        >
                          <td>
                            <div className="flex items-center gap-3">
                              <Avatar id={p.empId} gender={p.gender} size={40} className={p.status === 'TERMINATED' ? 'opacity-40 grayscale' : ''} />
                              <div className="min-w-0">
                                <Link to={`/people/${p.empId}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-link hover:underline">{p.fullName}</Link>
                                <p className="truncate text-[13px] text-ink-2">{p.positionTitle}</p>
                              </div>
                            </div>
                          </td>
                          <td className="num text-ink-2">{p.empId}</td>
                          <td>{p.deptName}</td>
                          <td className="text-ink-2">{p.location}</td>
                          <td className="text-ink-2">{fmtDate(p.hireDate)}</td>
                          {hasSalary && <td className="right font-semibold"><Money value={p.basicSalary} /></td>}
                          <td className="right">
                            {p.status === 'TERMINATED' ? <Pill tone="grey">Left</Pill> : p.outToday ? <Pill tone="sky" dot>Out today</Pill> : null}
                          </td>
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {shown.map((p, i) => (
                    <motion.div key={p.empId} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}
                      transition={{ ...spring, delay: Math.min(i * 0.02, 0.4) }} whileHover={{ y: -4 }}>
                      <Link to={`/people/${p.empId}`} className="flex h-full flex-col items-center rounded-2xl border border-line bg-white p-5 text-center transition-shadow hover:shadow-lift">
                        <span className="relative">
                          <Avatar id={p.empId} gender={p.gender} size={84} className={p.outToday ? 'opacity-45 grayscale' : ''} />
                          {p.outToday ? <span className="absolute -right-3 -bottom-1"><Pill tone="sky">Out</Pill></span> : null}
                        </span>
                        <p className="mt-3 font-semibold">{p.fullName}</p>
                        <p className="text-[13px] text-ink-2">{p.positionTitle}</p>
                        <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-ink-3"><MapPin size={13} />{p.deptName}, {p.location}</p>
                        <div className="mt-3 grid w-full gap-1 border-t border-line pt-3 text-left text-[12.5px] text-ink-2">
                          <span className="flex items-center gap-2 truncate"><Mail size={13} className="shrink-0 text-leaf-600" />{p.email}</span>
                          <span className="flex items-center gap-2"><Phone size={13} className="shrink-0 text-leaf-600" />{p.phone ?? 'No phone'}</span>
                        </div>
                      </Link>
                    </motion.div>
                  ))}
                </div>
              )}
            </Swap>
          )}
      </Card>

      <EmployeeForm open={adding} onClose={() => setAdding(false)} />
    </Page>
  );
}
