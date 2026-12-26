import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Eye, EyeOff, KeyRound } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { LeafMark, Logo } from '../components/Logo';
import { Button, Field, Input, Pill } from '../components/ui';
import { api, errorText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { LEVEL } from '../lib/meta';
import type { Gender, Level } from '../lib/types';

interface DemoAccount {
  username: string;
  empId: number;
  fullName: string;
  gender: Gender;
  positionTitle: string;
  level: Level;
}

/** Leaves drifting across the green half of the page. */
function Leaves() {
  const leaves = [
    { x: '8%', y: '12%', size: 120, rotate: -18, delay: 0 },
    { x: '68%', y: '6%', size: 76, rotate: 34, delay: 0.6 },
    { x: '78%', y: '58%', size: 170, rotate: 112, delay: 0.2 },
    { x: '14%', y: '70%', size: 96, rotate: 196, delay: 0.9 },
    { x: '46%', y: '36%', size: 54, rotate: 70, delay: 0.4 },
  ];
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      {leaves.map((leaf, i) => (
        <motion.div
          key={i}
          className="absolute text-white/[0.07]"
          style={{ left: leaf.x, top: leaf.y }}
          initial={{ opacity: 0, scale: 0.6, rotate: leaf.rotate - 30 }}
          animate={{ opacity: 1, scale: 1, rotate: leaf.rotate, y: [0, -14, 0] }}
          transition={{
            opacity: { duration: 0.9, delay: leaf.delay },
            scale: { type: 'spring', stiffness: 60, damping: 14, delay: leaf.delay },
            rotate: { type: 'spring', stiffness: 40, damping: 12, delay: leaf.delay },
            y: { duration: 7 + i, repeat: Infinity, ease: 'easeInOut', delay: leaf.delay },
          }}
        >
          <LeafMark size={leaf.size} vein="rgb(21 61 12 / 0.55)" />
        </motion.div>
      ))}
    </div>
  );
}

export function Login() {
  const { signIn } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const demo = useQuery({
    queryKey: ['demo-accounts'],
    queryFn: () => api.get<{ accounts: DemoAccount[]; password?: string }>('/auth/demo'),
    staleTime: Infinity,
    retry: false,
  });

  async function enter(user: string, pass: string) {
    setBusy(user);
    setError(null);
    try {
      await signIn(user, pass);
    } catch (err) {
      setError(errorText(err));
      setBusy(null);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Enter your user name and password.');
      return;
    }
    void enter(username.trim(), password);
  };

  const accounts = demo.data?.accounts ?? [];

  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[1.05fr_1fr]">
      {/* the green half */}
      <motion.section
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}
        className="relative hidden overflow-hidden bg-leaf-700 p-12 text-white lg:flex lg:flex-col lg:justify-between"
        style={{ backgroundImage: 'radial-gradient(120% 90% at 0% 0%, #2e7918 0%, #1c5010 60%, #153d0c 100%)' }}
      >
        <Leaves />
        <motion.div className="relative" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <Logo white size={30} />
        </motion.div>
        <div className="relative max-w-lg">
          <motion.h1
            className="display text-[56px] leading-[1.04]"
            initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 120, damping: 20, delay: 0.25 }}
          >
            Attendance, leave and payroll, kept in one place.
          </motion.h1>
          <motion.p
            className="mt-5 max-w-md text-[17px] leading-relaxed text-white/80"
            initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.5 }}
          >
            You sign in with your own Oracle account. The database decides what you can see,
            so a salary is shown only to the person it belongs to, and to HR.
          </motion.p>
        </div>
        <motion.p className="relative text-[13px] text-white/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
          Oracle Database 23ai, schema HRPAY
        </motion.p>
      </motion.section>

      {/* the form */}
      <section className="flex items-center justify-center p-6 sm:p-10">
        <motion.div
          className="w-full max-w-[420px]"
          initial="hidden" animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.2 } } }}
        >
          <motion.div variants={item} className="mb-8 lg:hidden"><Logo size={28} /></motion.div>
          <motion.h2 variants={item} className="display text-[34px] text-leaf-700">Sign in</motion.h2>
          <motion.p variants={item} className="mt-1.5 text-ink-2">Use the Oracle user name HR gave you.</motion.p>

          <form onSubmit={submit} className="mt-7 grid gap-4" noValidate>
            <motion.div variants={item}>
              <Field label="User name">
                <Input autoFocus autoComplete="username" spellCheck={false} placeholder="for example SAHMADI"
                  value={username} onChange={(e) => setUsername(e.target.value)} className="!h-12 uppercase placeholder:normal-case" />
              </Field>
            </motion.div>
            <motion.div variants={item}>
              <Field label="Password">
                <div className="relative">
                  <Input type={show ? 'text' : 'password'} autoComplete="current-password"
                    value={password} onChange={(e) => setPassword(e.target.value)} className="!h-12 pr-12" />
                  <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}
                    className="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-fog hover:text-ink">
                    {show ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </Field>
            </motion.div>

            <AnimatePresence>
              {error && (
                <motion.p
                  role="alert"
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden rounded-xl bg-[#fdecef] px-4 text-[13.5px] font-medium text-[#b3283f]"
                >
                  <span className="block py-2.5">{error}</span>
                </motion.p>
              )}
            </AnimatePresence>

            <motion.div variants={item}>
              <Button type="submit" variant="primary" size="lg" full loading={busy !== null && !accounts.some((a) => a.username === busy)}>
                Sign in <ArrowRight size={17} />
              </Button>
            </motion.div>
          </form>

          {accounts.length > 0 && (
            <motion.div variants={item} className="mt-9">
              <div className="mb-3 flex items-center gap-3 text-[13px] text-ink-3">
                <span className="h-px flex-1 bg-line" />
                <KeyRound size={14} /> or open a demo account
                <span className="h-px flex-1 bg-line" />
              </div>
              <div className="grid gap-2">
                {accounts.map((a) => (
                  <motion.button
                    key={a.username} type="button" disabled={busy !== null}
                    whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }}
                    onClick={() => enter(a.username, demo.data?.password ?? '')}
                    className="flex items-center gap-3.5 rounded-2xl border border-line bg-white p-3 text-left transition-shadow hover:border-leaf-300 hover:shadow-card disabled:opacity-60"
                  >
                    <Avatar id={a.empId} gender={a.gender} size={46} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{a.fullName}</span>
                      <span className="block truncate text-[13px] text-ink-2">{a.positionTitle}</span>
                      <span className="block truncate text-[12.5px] text-ink-3">{LEVEL[a.level].blurb}</span>
                    </span>
                    {busy === a.username
                      ? <span className="size-5 animate-spin rounded-full border-2 border-leaf-200 border-t-leaf-600" />
                      : <Pill tone={a.level === 'ADMIN' ? 'green' : a.level === 'MANAGER' ? 'sky' : 'grey'}>{LEVEL[a.level].label}</Pill>}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}
        </motion.div>
      </section>
    </div>
  );
}

const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 28 } },
} as const;
