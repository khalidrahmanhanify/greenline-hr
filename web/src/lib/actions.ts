// The few writes that several screens share.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { notify } from '../components/ui';
import { api } from './api';
import type { AttendanceDay } from './types';

/** After a change, everything on screen is read again from Oracle. */
export function useRefreshAll() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

export function useClock() {
  const refresh = useRefreshAll();
  const clockIn = useMutation({
    mutationFn: () => api.post<AttendanceDay>('/attendance/check-in'),
    onSuccess: (row) => {
      notify.done(row.status === 'LATE' ? 'Clocked in, marked as late' : 'Clocked in', 'Have a good day.');
      refresh();
    },
    onError: notify.failed,
  });
  const clockOut = useMutation({
    mutationFn: () => api.post<AttendanceDay>('/attendance/check-out'),
    onSuccess: () => {
      notify.done('Clocked out', 'See you tomorrow.');
      refresh();
    },
    onError: notify.failed,
  });
  return { clockIn, clockOut };
}

export function useDecideLeave() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: (input: { leaveId: number; decision: 'APPROVED' | 'REJECTED'; note?: string }) =>
      api.post(`/leave/${input.leaveId}/decide`, { decision: input.decision, note: input.note }),
    onSuccess: (_data, input) => {
      notify.done(input.decision === 'APPROVED' ? 'Request approved' : 'Request denied');
      refresh();
    },
    onError: notify.failed,
  });
}

export function useCancelLeave() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: (leaveId: number) => api.post(`/leave/${leaveId}/cancel`),
    onSuccess: () => {
      notify.done('Request cancelled');
      refresh();
    },
    onError: notify.failed,
  });
}
