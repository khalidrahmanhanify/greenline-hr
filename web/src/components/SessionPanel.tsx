// "Who am I in Oracle?"  Shows the database session behind the screen and lets
// anybody ask Oracle eight questions to see what the role allows.
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Database, Lock, Play, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { LEVEL } from '../lib/meta';
import type { Level } from '../lib/types';
import { Button, Modal, Pill, Skeleton } from './ui';

interface SessionInfo {
  login: string;
  currentSchema: string;
  container: string;
  service: string;
  host: string;
  sid: string;
  version: string;
  level: Level;
  roles: string[];
  grants: { objectName: string; privileges: string }[];
}

interface Probe {
  label: string;
  note: string;
  sql: string;
  allowed: boolean;
  error: string | null;
}

export function SessionPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useQuery({ queryKey: ['session'], queryFn: () => api.get<SessionInfo>('/session'), enabled: open });
  const probe = useMutation({ mutationFn: () => api.post<Probe[]>('/session/probe') });
  const [shown, setShown] = useState(0);

  // reveal the answers one after the other
  useEffect(() => {
    if (!probe.data) return;
    setShown(0);
    const id = window.setInterval(() => setShown((n) => {
      if (n >= probe.data.length) { window.clearInterval(id); return n; }
      return n + 1;
    }), 260);
    return () => window.clearInterval(id);
  }, [probe.data]);

  useEffect(() => { if (!open) { probe.reset(); setShown(0); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = session.data;
  return (
    <Modal open={open} onClose={onClose} icon={Database} title="Your Oracle session" width={720}
      sub="Every screen of this app reads the database as you. What you can open is decided by your role, inside Oracle.">
      {!s ? (
        <div className="grid gap-3"><Skeleton className="h-20" /><Skeleton className="h-40" /></div>
      ) : (
        <div className="grid gap-5">
          <div className="grid gap-3 rounded-2xl bg-mist p-4 sm:grid-cols-[1.1fr_1fr]">
            <div>
              <p className="text-[13px] text-ink-2">Connected as</p>
              <p className="display mt-0.5 text-2xl text-leaf-700">{s.login}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {s.roles.map((role) => (
                  <Pill key={role} tone={role === LEVEL[s.level].role ? 'green' : 'grey'}>{role}</Pill>
                ))}
              </div>
            </div>
            <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 text-[13.5px]">
              <dt className="text-ink-2">Database</dt><dd className="font-medium">Oracle {s.version}</dd>
              <dt className="text-ink-2">Container</dt><dd className="font-medium">{s.container}</dd>
              <dt className="text-ink-2">Schema</dt><dd className="font-medium">{s.currentSchema}</dd>
              <dt className="text-ink-2">Session</dt><dd className="font-medium">SID {s.sid} on {s.host}</dd>
            </dl>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="display text-lg text-leaf-700">Ask Oracle what this role may do</h3>
                <p className="text-[13.5px] text-ink-2">Eight statements are sent with your login. Oracle answers each one itself.</p>
              </div>
              <Button variant="primary" icon={probe.data ? ShieldCheck : Play} loading={probe.isPending} onClick={() => probe.mutate()}>
                {probe.data ? 'Ask again' : 'Run the check'}
              </Button>
            </div>

            <ul className="grid gap-1.5">
              <AnimatePresence initial={false}>
                {(probe.data ?? []).slice(0, shown).map((p) => (
                  <motion.li
                    key={p.label}
                    initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="flex items-start gap-3 rounded-xl border border-line px-3.5 py-2.5"
                  >
                    <motion.span
                      initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18, delay: 0.08 }}
                      className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-white ${p.allowed ? 'bg-leaf-600' : 'bg-rose'}`}
                    >
                      {p.allowed ? <Check size={14} strokeWidth={3} /> : <Lock size={12} strokeWidth={2.6} />}
                    </motion.span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{p.label}</p>
                      <code className="mt-0.5 block truncate font-mono text-[12px] text-ink-3">{p.sql}</code>
                      {p.error && <p className="mt-1 text-[12.5px] font-medium text-[#b3283f]">{p.error}</p>}
                    </div>
                    <Pill tone={p.allowed ? 'green' : 'rose'}>{p.allowed ? 'Allowed' : 'Refused'}</Pill>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            {!probe.data && !probe.isPending && (
              <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-ink-3">
                Nothing asked yet. Sign in as HR, as a manager and as an employee to compare the answers.
              </p>
            )}
          </div>

          <details className="group rounded-2xl border border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold">
              Objects of HRPAY granted to your roles
              <span className="text-[13px] font-medium text-ink-3">{s.grants.length} objects</span>
            </summary>
            <div className="max-h-56 overflow-y-auto border-t border-line px-4 py-2">
              <table className="w-full text-[13px]">
                <tbody>
                  {s.grants.map((g) => (
                    <tr key={g.objectName} className="border-b border-line last:border-0">
                      <td className="py-1.5 font-mono text-[12.5px]">{g.objectName}</td>
                      <td className="py-1.5 text-right text-ink-2">{g.privileges}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </Modal>
  );
}
