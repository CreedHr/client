import { useEffect, useMemo, useState } from 'react';
import { LogIn, LogOut, MapPin, Timer } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ToneTag } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { useCreateRecord, useRecords, useUpdateRecord } from '@/services/queries';
import { DEMO_USER } from '@/lib/demo';
import { SEED_DB } from '@/mocks/seed';
import { errorMessage, http } from '@/lib/http';
import { useUiStore } from '@/store/ui';
import { API_MODE, useAuthStore } from '@/store/auth';

const pad = (value: number) => String(value).padStart(2, '0');

const hhmm = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

const isoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const minutesBetween = (from: Date, to: Date) => Math.max(0, Math.round((to.getTime() - from.getTime()) / 60000));

const formatDuration = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${pad(rest)}m` : `${rest}m`;
};

const startOf = (time: string, reference: Date) => {
  const [hours, minutes] = time.split(':').map(Number);
  const start = new Date(reference);
  start.setHours(hours || 0, minutes || 0, 0, 0);
  return start;
};

/**
 * Clock in / clock out is self-service. Mock mode: only the Employee demo role.
 * API mode: the server decides from the real employee profile (GET /modules → pages.clock) —
 * not from the role name, so an HR user with a linked profile can punch and an HR user
 * without one is never shown an enabled card.
 */
export const useIsEmployee = (): boolean => {
  const demoRole = useUiStore((state) => state.role);
  const user = useAuthStore((state) => state.user);
  // the server's pages.clock: employees need clock-in-out on their Employee role
  const clock = useAuthStore((state) => state.pages.clock);
  // …and GET /attendance/today → canClock, which is true only when an employee profile exists.
  // Both answers come from the server, so a company admin (or an HR user with no profile) never
  // sees the clock card, whatever the role name says.
  const eligible = API_MODE && Boolean(user) && clock === true;
  const today = useQuery<TodayPayload>({
    queryKey: ['attendance-today'],
    queryFn: () => http.get('/attendance/today'),
    enabled: eligible,
  });
  if (!API_MODE) return demoRole === 'Employee';
  return eligible && today.data?.canClock === true;
};

interface ClockState {
  checkIn: string;
  checkOut: string;
  hours: number;
  shiftLabel: string;
  locationLabel: string;
  /** map link for the point captured at the last punch, when there is one */
  locationHref?: string;
  /** the backend confirmed this account may record attendance (has an employee profile) */
  canClock: boolean;
  clockIn: () => void;
  clockOut: () => void;
  busyIn: boolean;
  busyOut: boolean;
}

interface TodayPayload {
  record: {
    id: string;
    checkIn: string | null;
    checkOut: string | null;
    /** absolute ISO timestamps; checkIn/checkOut are server-clock HH:MM */
    checkInAt?: string | null;
    checkOutAt?: string | null;
    hours: number;
    status: string;
    checkInLocation?: string | null;
    checkOutLocation?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  shift: { name: string; start: string; end: string; grace: number } | null;
  branch: string | null;
  /** server-side eligibility, from the linked employee profile */
  canClock?: boolean;
}

interface Position {
  latitude?: number;
  longitude?: number;
  location?: string;
  /** why there is no point, for the toast */
  problem?: string;
}

const fixed = (value: number) => value.toFixed(5);

/**
 * Browser geolocation, best effort (never blocks the punch). The old version gave up after 4s,
 * which is often before a phone gets a fix, so most punches were saved without a location.
 */
const currentPosition = (): Promise<Position> =>
  new Promise((resolve) => {
    if (!window.isSecureContext || !('geolocation' in navigator)) {
      return resolve({ problem: 'this browser cannot share location' });
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        resolve({
          latitude,
          longitude,
          location: `${fixed(latitude)}, ${fixed(longitude)} (±${Math.round(accuracy)} m)`,
        });
      },
      (error) =>
        resolve({
          problem:
            error.code === error.PERMISSION_DENIED
              ? 'location permission is blocked. Allow it in the browser to record where you punch'
              : 'your location could not be found',
        }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  });

/** HH:MM in the viewer's own timezone, from the server's absolute timestamp. */
const localTime = (iso: string | null | undefined, fallback: string | null | undefined): string => {
  if (iso) {
    const date = new Date(iso);
    if (!Number.isNaN(date.getTime())) return hhmm(date);
  }
  return fallback ?? '';
};

const mapLink = (latitude: number, longitude: number) =>
  `https://www.google.com/maps?q=${fixed(latitude)},${fixed(longitude)}`;

function useApiClock(): ClockState {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const today = useQuery<TodayPayload>({ queryKey: ['attendance-today'], queryFn: () => http.get('/attendance/today') });

  const punchOptions = (kind: 'in' | 'out') => ({
      mutationFn: async () => {
        const { problem, ...position } = await currentPosition();
        const data = await http.post<{ record: TodayPayload['record'] }>(`/attendance/clock-${kind}`, position);
        return { ...data, problem };
      },
      onSuccess: (data: { record: TodayPayload['record']; problem?: string }) => {
        queryClient.setQueryData<TodayPayload>(['attendance-today'], (prev) => ({
          shift: prev?.shift ?? null,
          branch: prev?.branch ?? null,
          canClock: prev?.canClock,
          record: data.record,
        }));
        void queryClient.invalidateQueries({ queryKey: ['records', 'attendance'] });
        const at = kind === 'in'
          ? localTime(data.record?.checkInAt, data.record?.checkIn)
          : localTime(data.record?.checkOutAt, data.record?.checkOut);
        push(
          kind === 'in'
            ? `Clocked in at ${at}${data.problem ? '' : ' · location captured'}`
            : `Clocked out at ${at} · ${data.record?.hours ?? 0}h recorded${data.problem ? '' : ' · location captured'}`,
        );
        if (data.problem) push(`Punch saved without a location: ${data.problem}.`, 'error');
      },
      onError: (error: unknown) => push(errorMessage(error, `Could not clock ${kind}`), 'error'),
  });
  const clockIn = useMutation(punchOptions('in'));
  const clockOut = useMutation(punchOptions('out'));

  const shift = today.data?.shift;
  const record = today.data?.record;
  const hasPoint = record?.latitude != null && record?.longitude != null;
  const where = record?.checkOutLocation || record?.checkInLocation
    || (hasPoint ? `${fixed(record!.latitude!)}, ${fixed(record!.longitude!)}` : '');
  // the employee's assigned office (employees.branch_id), not where they are right now
  const office = today.data?.branch ? `Office: ${today.data.branch} · ` : '';
  return {
    // shown in the viewer's timezone (the server clock may be UTC)
    checkIn: localTime(record?.checkInAt, record?.checkIn),
    checkOut: localTime(record?.checkOutAt, record?.checkOut),
    hours: record?.hours ?? 0,
    shiftLabel: shift ? `${shift.name} · ${shift.start}–${shift.end}` : 'No shift assigned',
    locationLabel: !record?.checkIn
      ? `${office}your location is recorded when you clock in`
      : where
        ? `${office}punched from ${where}`
        : `${office}no location recorded for this punch`,
    locationHref: hasPoint ? mapLink(record!.latitude!, record!.longitude!) : undefined,
    // only the backend can enable the buttons; while it answers (or if it fails) they stay off
    canClock: today.data?.canClock === true,
    clockIn: () => clockIn.mutate(),
    clockOut: () => clockOut.mutate(),
    busyIn: clockIn.isPending,
    busyOut: clockOut.isPending,
  };
}

function useMockClock(): ClockState {
  const { push } = useToast();
  const { data } = useRecords('attendance', { pageSize: 200 });
  const create = useCreateRecord('attendance');
  const update = useUpdateRecord('attendance');
  const today = isoDate(new Date());
  const record = (data?.items ?? []).find((row) => row.employee === DEMO_USER && String(row.date) === today);
  const checkIn = record && record.checkIn !== '—' ? String(record.checkIn ?? '') : '';
  const checkOut = record && record.checkOut !== '—' ? String(record.checkOut ?? '') : '';

  const shift = useMemo(() => {
    const rows = SEED_DB.shifts ?? [];
    return rows.find((row) => row.team === 'Engineering') ?? rows[0];
  }, []);

  return {
    checkIn,
    checkOut,
    hours: Number(record?.hours ?? 0),
    shiftLabel: shift ? `${String(shift.shift)} · ${String(shift.hours)}` : 'General shift · 09:00–18:00',
    locationLabel: 'Bengaluru HQ · GPS captured on punch',
    canClock: true,
    busyIn: create.isPending,
    busyOut: update.isPending,
    clockIn: () => {
      if (checkIn) {
        push('You are already clocked in today', 'error');
        return;
      }
      const time = hhmm(new Date());
      create.mutate(
        { employee: DEMO_USER, department: 'Engineering', date: today, checkIn: time, checkOut: '—', hours: 0, status: time > '09:15' ? 'Late' : 'Present' },
        {
          onSuccess: () => push(`Clocked in at ${time} · location captured`),
          onError: () => push('Could not clock in. Please try again.', 'error'),
        },
      );
    },
    clockOut: () => {
      if (!record || !checkIn) {
        push('Clock in first', 'error');
        return;
      }
      if (checkOut) {
        push('You have already clocked out today', 'error');
        return;
      }
      const time = hhmm(new Date());
      const hours = Math.max(0.1, Math.round((minutesBetween(startOf(checkIn, new Date()), new Date()) / 60) * 10) / 10);
      update.mutate(
        { id: record.id, patch: { checkOut: time, hours } },
        {
          onSuccess: () => push(`Clocked out at ${time} · ${hours}h recorded`),
          onError: () => push('Could not clock out. Please try again.', 'error'),
        },
      );
    },
  };
}

const useClock: () => ClockState = API_MODE ? useApiClock : useMockClock;

export function ClockPanel({ compact = false }: { compact?: boolean }) {
  const isEmployee = useIsEmployee();
  if (!isEmployee) return null;
  return <ClockPanelInner compact={compact} />;
}

function ClockPanelInner({ compact = false }: { compact?: boolean }) {
  const clock = useClock();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const checkIn = clock.checkIn;
  const clockedIn = checkIn !== '';
  const clockedOut = clockedIn && clock.checkOut !== '';
  const checkOut = clockedOut ? clock.checkOut : '';
  const busy = clock.busyIn || clock.busyOut;
  const record = { hours: clock.hours };
  const clockInNow = clock.clockIn;
  const clockOutNow = clock.clockOut;
  const create = { isPending: clock.busyIn };
  const update = { isPending: clock.busyOut };

  const elapsed = useMemo(() => {
    if (!clockedIn || clockedOut) return 0;
    return minutesBetween(startOf(checkIn, now), now);
  }, [clockedIn, clockedOut, checkIn, now]);

  const status = clockedOut ? (
    <ToneTag tone="t0">Day complete · {String(record?.hours ?? 0)}h</ToneTag>
  ) : clockedIn ? (
    <ToneTag tone="t1">Clocked in · {formatDuration(elapsed)} so far</ToneTag>
  ) : (
    <ToneTag tone="t3">Not clocked in</ToneTag>
  );

  const timeBox = (label: string, value: string, tone: string) => (
    <div
      style={{
        minWidth: 104,
        padding: '8px 12px',
        borderRadius: 10,
        border: '1px solid var(--bd)',
        background: 'color-mix(in srgb, var(--bg) 45%, var(--card))',
      }}
    >
      <small style={{ display: 'block', fontSize: 10.5, color: 'var(--mut)', textTransform: 'uppercase', letterSpacing: '.05em' }}>
        {label}
      </small>
      <b className="mono" style={{ fontSize: compact ? 15 : 17, color: tone }}>
        {value || '--:--'}
      </b>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: compact ? 12 : 20 }}>
      <div style={{ minWidth: 128 }}>
        <small style={{ fontSize: 11, color: 'var(--mut)', display: 'block' }}>
          {now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })} · local time
        </small>
        <b className="mono" style={{ fontSize: compact ? 24 : 32, lineHeight: 1.15, display: 'block' }}>
          {hhmm(now)}
        </b>
        {status}
      </div>

      <div style={{ minWidth: 170, flex: 1 }}>
        <small style={{ fontSize: 11, color: 'var(--mut)', display: 'block' }}>
          {clock.shiftLabel}
        </small>
        <small style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5, color: 'var(--mut)', marginTop: 4 }}>
          <MapPin size={12} /> {clock.locationLabel}
          {clock.locationHref ? (
            <a href={clock.locationHref} target="_blank" rel="noreferrer" style={{ color: 'var(--ac)' }}>
              View on map
            </a>
          ) : null}
        </small>
        <small style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5, color: 'var(--mut)', marginTop: 2 }}>
          <Timer size={12} /> One session per day · hours calculated on clock out
        </small>
      </div>

      <div style={{ display: 'flex', gap: 6 }}>
        {timeBox('Clock in', checkIn === '—' ? '' : checkIn, 'var(--g)')}
        {timeBox('Clock out', checkOut, 'var(--dg)')}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Button icon={<LogIn size={14} />} onClick={clockInNow} disabled={!clock.canClock || clockedIn || busy}>
          {create.isPending ? 'Clocking in…' : 'Clock in'}
        </Button>
        <Button
          variant={clockedIn && !clockedOut ? 'primary' : 'ghost'}
          icon={<LogOut size={14} />}
          onClick={clockOutNow}
          disabled={!clock.canClock || !clockedIn || clockedOut || busy}
        >
          {update.isPending ? 'Clocking out…' : 'Clock out'}
        </Button>
        {!clock.canClock ? (
          <small style={{ fontSize: 11, color: 'var(--mut)' }}>
            Attendance is only recorded for accounts with an employee profile.
          </small>
        ) : null}
      </div>
    </div>
  );
}

export function ClockCard() {
  const isEmployee = useIsEmployee();
  if (!isEmployee) return null;
  return (
    <Card title="Attendance · clock in / clock out" style={{ marginBottom: 18 }}>
      <ClockPanelInner />
    </Card>
  );
}
