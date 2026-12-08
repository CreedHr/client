import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';

interface Summary {
  date: string;
  headcount: number;
  present: number;
  halfDay: number;
  absent: number;
  onLeave: number;
  onDuty: number;
  late: number;
  missPunch: number;
  wfh: number;
  outsideGeofence: number;
  notMarked: number;
  locked: boolean;
}

/** Attendance page: today's dashboard, CSV import and (re)processing. */
export function AttendanceToolbar() {
  const { role } = usePermissions();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const summary = useQuery<Summary>({ queryKey: ['attendance-summary', date], queryFn: () => http.get(`/attendance/summary?date=${date}`) });
  const isAdmin = role !== 'Employee';
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['attendance-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['records', 'attendance'] });
  };
  const s = summary.data;

  const reprocess = async () => {
    setBusy(true);
    try {
      const result = await http.post<{ totals: Record<string, number> }>('/attendance/process', { from: date, to: date });
      push(`Processed ${date}: ${Object.entries(result.totals).map(([k, v]) => `${v} ${k.replace('_', ' ')}`).join(', ') || 'nothing to do'}`);
      refresh();
    } catch (error) {
      push(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async (file: File) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const result = await http.upload<{ imported: number; rejected: number; errors: string[] }>('/attendance/import', form);
      push(`${result.imported} row(s) imported${result.rejected ? ` · ${result.rejected} rejected: ${result.errors[0] ?? ''}` : ''}`, result.rejected ? 'error' : undefined);
      refresh();
    } catch (error) {
      push(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const tiles: [string, number | string][] = s
    ? [
        ['Present', s.present],
        ['Half day', s.halfDay],
        ['Absent', s.absent],
        ['On leave', s.onLeave],
        ['On duty', s.onDuty],
        ['WFH', s.wfh],
        ['Late', s.late],
        ['Miss punch', s.missPunch],
        ['Outside geofence', s.outsideGeofence],
        ['Not marked', s.notMarked],
      ]
    : [];

  return (
    <>
      <div className="toolbar" style={{ paddingLeft: 0 }}>
        <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} aria-label="Summary date" />
        {s?.locked ? <span className="mut">This month is locked</span> : null}
        <div className="spacer" />
        {isAdmin ? (
          <>
            <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} disabled={busy || s?.locked} onClick={() => void reprocess()}>
              Process day
            </Button>
            <Button size="sm" variant="ghost" icon={<Upload size={13} />} disabled={busy} onClick={() => fileRef.current?.click()}>
              Import CSV
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importCsv(file);
                e.target.value = '';
              }}
            />
          </>
        ) : null}
      </div>
      {s ? (
        <div className="stats-strip">
          {tiles.map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <b>{value}</b>
            </div>
          ))}
        </div>
      ) : null}
      {isAdmin ? (
        <p className="mut" style={{ fontSize: 12, marginTop: -8 }}>
          CSV columns: employee_code, date, in, out. Biometric devices push punches automatically (Attendance Devices). Days are processed every night; use “Process day” after corrections.
        </p>
      ) : null}
    </>
  );
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Weekday header plus empty cells so day 1 sits under its weekday. */
function LeadingBlanks({ first }: { first?: string }) {
  if (!first) return null;
  const offset = new Date(`${first}T00:00:00`).getDay();
  return (
    <>
      {WEEKDAYS.map((d) => (
        <small key={d} className="mut" style={{ textAlign: 'center' }}>
          {d}
        </small>
      ))}
      {Array.from({ length: offset }, (_, i) => (
        <span key={`b${i}`} />
      ))}
    </>
  );
}

interface TeamDay {
  date: string;
  holiday: string | null;
  away: { name: string; kind: string; status: string; half: boolean }[];
  awayCount: number;
}

/** Leave page: who is away when (team availability) for a month. */
export function TeamLeaveCalendar() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const query = useQuery<{ team: number; days: TeamDay[] }>({ queryKey: ['team-calendar', month], queryFn: () => http.get(`/attendance/team-calendar?month=${month}`) });
  const busiest = Math.max(1, ...(query.data?.days ?? []).map((d) => d.awayCount));
  return (
    <Card
      title="Team availability"
      action={<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />}
    >
      {query.error ? <p className="mut">{errorMessage(query.error)}</p> : null}
      <div className="team-cal">
        <LeadingBlanks first={query.data?.days[0]?.date} />
        {(query.data?.days ?? []).map((day) => {
          const d = new Date(`${day.date}T00:00:00`);
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          return (
            <div
              key={day.date}
              className={`team-cal-day${weekend ? ' weekend' : ''}${day.holiday ? ' holiday' : ''}`}
              title={[day.holiday, ...day.away.map((a) => `${a.name} — ${a.kind}${a.half ? ' (half)' : ''} · ${a.status}`)].filter(Boolean).join('\n')}
            >
              <span className="mut">{d.getDate()}</span>
              {day.holiday ? <small className="mut">{day.holiday}</small> : null}
              {day.awayCount ? (
                <div className="meter" style={{ margin: '4px 0 0' }}>
                  <i style={{ width: `${(100 * day.awayCount) / busiest}%` }} />
                </div>
              ) : null}
              {day.away.slice(0, 2).map((a) => (
                <small key={a.name + a.kind}>{a.name.split(' ')[0]}</small>
              ))}
              {day.away.length > 2 ? <small className="mut">+{day.away.length - 2}</small> : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

interface CalendarDay {
  date: string;
  status: string | null;
  in: string | null;
  out: string | null;
  hours: number | null;
  late: boolean;
  missPunch: boolean;
}

/** Employee drawer: the month's attendance at a glance. */
export function EmployeeAttendanceCalendar({ userId }: { userId: string }) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const query = useQuery<{ days: CalendarDay[]; totals: Record<string, number> }>({
    queryKey: ['attendance-calendar', userId, month],
    queryFn: () => http.get(`/attendance/calendar?month=${month}&employeeUserId=${userId}`),
  });
  const t = query.data?.totals;
  return (
    <div>
      <div className="toolbar" style={{ paddingLeft: 0 }}>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
        {t ? (
          <span className="mut" style={{ fontSize: 12.5 }}>
            {t.present} present · {t.half_day} half · {t.absent} absent · {t.on_leave} leave · {t.late} late · {t.miss_punch} miss punch · {t.hours} h · OT {t.overtime} h
          </span>
        ) : null}
      </div>
      {query.error ? <p className="mut">{errorMessage(query.error)}</p> : null}
      <div className="team-cal">
        <LeadingBlanks first={query.data?.days[0]?.date} />
        {(query.data?.days ?? []).map((day) => (
          <div key={day.date} className={`team-cal-day status-${day.status ?? 'none'}`} title={`${day.date} · ${day.status ?? 'no record'}${day.in ? ` · ${day.in}–${day.out ?? '?'}` : ''}`}>
            <span className="mut">{new Date(`${day.date}T00:00:00`).getDate()}</span>
            <small>{day.status ? day.status.replace('_', ' ') : '—'}</small>
            {day.in ? <small className="mut">{day.in}–{day.out ?? '?'}</small> : null}
            {day.late ? <small className="err">late</small> : null}
            {day.missPunch ? <small className="err">miss punch</small> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
