import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { motion, MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { LeafMark } from './components/Logo';
import { Shell } from './components/Shell';
import { TooltipProvider } from './components/ui';
import { AuthProvider, useAuth } from './lib/auth';
import { Attendance } from './pages/Attendance';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { Payroll } from './pages/Payroll';
import { People } from './pages/People';
import { Profile } from './pages/Profile';
import { Reports } from './pages/Reports';
import { SettingsPage } from './pages/Settings';
import { TimeOff } from './pages/TimeOff';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, refetchOnWindowFocus: false, retry: false },
  },
});

function Splash() {
  return (
    <div className="grid h-dvh place-items-center bg-white text-leaf-600">
      <motion.div animate={{ rotate: [0, -10, 8, 0], scale: [1, 1.06, 1] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}>
        <LeafMark size={56} />
      </motion.div>
    </div>
  );
}

function Screens() {
  const { user, ready } = useAuth();
  const level = user?.level;
  // Each of the three screens is put on the page at once; none waits for the
  // one before it to fade out.
  if (!ready) return <Splash />;
  if (!user) return <Login />;
  return (
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<Home />} />
              <Route path="people" element={<People />} />
              <Route path="people/:id" element={<Profile />} />
              <Route path="attendance" element={<Attendance />} />
              <Route path="time-off" element={<TimeOff />} />
              {level === 'ADMIN' && <Route path="payroll" element={<Payroll />} />}
              {level !== 'EMPLOYEE' && <Route path="reports" element={<Reports />} />}
              {level === 'ADMIN' && <Route path="settings" element={<SettingsPage />} />}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={250} skipDelayDuration={200}>
          <BrowserRouter>
            <AuthProvider>
              <Screens />
            </AuthProvider>
          </BrowserRouter>
          <Toaster
            position="top-center"
            richColors
            closeButton
            toastOptions={{ style: { borderRadius: 14, fontFamily: 'inherit', fontSize: 14 } }}
          />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
