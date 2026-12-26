// HR adds a person or changes one. The rules (salary inside the range of the
// position, a unique email) are checked by Oracle; its answer is shown as is.
import { useMutation, useQuery } from '@tanstack/react-query';
import { UserRoundPlus, Pencil } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRefreshAll } from '../lib/actions';
import { api, errorText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { money } from '../lib/format';
import { CURRENCY } from '../lib/meta';
import type { Department, Employee, Position } from '../lib/types';
import { Button, DateField, Field, Input, Modal, notify, Select } from './ui';

interface FormState {
  firstName: string; lastName: string; email: string; phone: string; gender: string;
  birthDate: string; address: string; hireDate: string; deptId: string; positionId: string;
  managerId: string; basicSalary: string; bankAccount: string; status: string;
}

const blank = (today: string): FormState => ({
  firstName: '', lastName: '', email: '', phone: '', gender: '', birthDate: '', address: '', hireDate: today,
  deptId: '', positionId: '', managerId: '', basicSalary: '', bankAccount: '', status: 'ACTIVE',
});

const fromEmployee = (e: Employee): FormState => ({
  firstName: e.firstName, lastName: e.lastName, email: e.email, phone: e.phone ?? '', gender: e.gender,
  birthDate: e.birthDate ?? '', address: e.address ?? '', hireDate: e.hireDate,
  deptId: String(e.deptId), positionId: String(e.positionId), managerId: e.managerId ? String(e.managerId) : '',
  basicSalary: e.basicSalary != null ? String(e.basicSalary) : '', bankAccount: e.bankAccount ?? '', status: e.status,
});

export function EmployeeForm({ open, onClose, employee }: { open: boolean; onClose: () => void; employee?: Employee }) {
  const { today } = useAuth();
  const navigate = useNavigate();
  const refresh = useRefreshAll();
  const [form, setForm] = useState<FormState>(blank(today));
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    if (open) { setForm(employee ? fromEmployee(employee) : blank(today)); setError(null); }
  }, [open, employee, today]);

  const departments = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Department[]>('/departments'), enabled: open });
  const positions = useQuery({ queryKey: ['positions'], queryFn: () => api.get<Position[]>('/positions'), enabled: open });
  const people = useQuery({ queryKey: ['employees'], queryFn: () => api.get<Employee[]>('/employees'), enabled: open });

  const position = positions.data?.find((p) => String(p.positionId) === form.positionId);
  const positionOptions = useMemo(
    () => (positions.data ?? []).filter((p) => String(p.deptId) === form.deptId)
      .map((p) => ({ value: String(p.positionId), label: p.title, hint: `${money(p.minSalary)} to ${money(p.maxSalary)} ${CURRENCY}` })),
    [positions.data, form.deptId],
  );
  const salary = Number(form.basicSalary);
  const outOfRange = position && form.basicSalary !== '' && (salary < position.minSalary || salary > position.maxSalary);

  const save = useMutation({
    mutationFn: () => employee
      ? api.put<{ ok: boolean }>(`/employees/${employee.empId}`, form).then(() => employee.empId)
      : api.post<{ empId: number }>('/employees', form).then((r) => r.empId),
    onSuccess: (empId) => {
      notify.done(employee ? 'Changes saved' : `${form.firstName} ${form.lastName} was added`,
        employee ? undefined : 'Give them a login under Settings, Access.');
      refresh();
      onClose();
      if (!employee) navigate(`/people/${empId}`);
    },
    onError: (err) => setError(errorText(err)),
  });

  return (
    <Modal open={open} onClose={onClose} width={720}
      icon={employee ? Pencil : UserRoundPlus}
      title={employee ? `Edit ${employee.fullName}` : 'New Employee'}
      sub={employee ? `Employee #${employee.empId}` : 'The employee number is given by the database.'}
      footer={<>
        {error && <p role="alert" className="mr-auto max-w-sm text-[13px] font-medium text-[#b3283f]">{error}</p>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" loading={save.isPending} onClick={() => { setError(null); save.mutate(); }}>
          {employee ? 'Save Changes' : 'Add Employee'}
        </Button>
      </>}
    >
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <h3 className="display col-span-full text-base text-leaf-700">Personal</h3>
        <Field label="First name"><Input value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} /></Field>
        <Field label="Last name"><Input value={form.lastName} onChange={(e) => set({ lastName: e.target.value })} /></Field>
        <Field label="Gender">
          <Select value={form.gender} onChange={(v) => set({ gender: v })} options={[{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }]} />
        </Field>
        <Field label="Birth date"><DateField value={form.birthDate} onChange={(v) => set({ birthDate: v })} max={today} /></Field>
        <Field label="Email"><Input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="name@greenline.af" /></Field>
        <Field label="Phone"><Input value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="+93 70 000 0000" /></Field>
        <Field label="Address" className="col-span-full"><Input value={form.address} onChange={(e) => set({ address: e.target.value })} /></Field>

        <h3 className="display col-span-full mt-2 text-base text-leaf-700">Job</h3>
        <Field label="Department">
          <Select value={form.deptId} onChange={(v) => set({ deptId: v, positionId: '' })}
            options={(departments.data ?? []).map((d) => ({ value: String(d.deptId), label: d.deptName, hint: d.location }))} />
        </Field>
        <Field label="Position">
          <Select value={form.positionId} onChange={(v) => set({ positionId: v })} options={positionOptions}
            disabled={!form.deptId} placeholder={form.deptId ? 'Choose…' : 'Choose a department first'} />
        </Field>
        <Field label="Reports to">
          <Select value={form.managerId || 'none'} onChange={(v) => set({ managerId: v === 'none' ? '' : v })}
            options={[{ value: 'none', label: 'Nobody' }, ...(people.data ?? [])
              .filter((p) => p.empId !== employee?.empId && p.status === 'ACTIVE')
              .map((p) => ({ value: String(p.empId), label: p.fullName, hint: p.positionTitle }))]} />
        </Field>
        <Field label="Hire date"><DateField value={form.hireDate} onChange={(v) => set({ hireDate: v })} /></Field>

        <h3 className="display col-span-full mt-2 text-base text-leaf-700">Pay</h3>
        <Field label={`Basic salary per month (${CURRENCY})`}
          error={outOfRange ? `A ${position!.title} earns between ${money(position!.minSalary)} and ${money(position!.maxSalary)}.` : undefined}
          hint={position ? `Range of the position: ${money(position.minSalary)} to ${money(position.maxSalary)}` : 'Choose a position to see its range'}>
          <Input inputMode="numeric" className="num" value={form.basicSalary} onChange={(e) => set({ basicSalary: e.target.value.replace(/[^\d.]/g, '') })} />
        </Field>
        <Field label="Bank account"><Input value={form.bankAccount} onChange={(e) => set({ bankAccount: e.target.value })} /></Field>
        {employee && (
          <Field label="Status">
            <Select value={form.status} onChange={(v) => set({ status: v })}
              options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'TERMINATED', label: 'Left the company', hint: 'No longer on the payroll' }]} />
          </Field>
        )}
      </div>
    </Modal>
  );
}
