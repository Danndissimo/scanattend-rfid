import { useCallback, useEffect, useState } from 'react';
import { BookOpen, CalendarDays, CheckCircle2, Clock3, LogOut, RefreshCw, XCircle } from 'lucide-react';
import { api } from '../api';
import type { StudentAttendanceResponse, User } from '../types';
import { BrandCrest } from './BrandCrest';
import { StudentAttendanceCharts } from './StudentAttendanceCharts';

interface StudentAttendanceViewProps {
  user: User;
  onLogout: () => void;
}

function formatEventDate(date: string): string {
  return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function statusStyle(status: string): string {
  if (status === 'Present') return 'bg-[#DFF6DD] text-[#107C10]';
  if (status === 'Excused') return 'bg-[#E8F4FD] text-[#005A9E]';
  if (status === 'Absent') return 'bg-[#FDE7E9] text-[#A4262C]';
  if (status === 'In Progress') return 'bg-[#FFF4CE] text-[#7A4B00]';
  return 'bg-[#F5ECD8] text-[#6B5B5E]';
}

export function StudentAttendanceView({ user, onLogout }: StudentAttendanceViewProps) {
  const [data, setData] = useState<StudentAttendanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.getStudentAttendance());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load attendance.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  return (
    <div className="min-h-screen flex flex-col sscr-campus-bg text-[#2B1D1E]">
      <header className="sticky top-0 z-30 h-12 bg-[#6E0D25] text-[#FBF7EE] flex items-center justify-between px-4 sm:px-6 shadow-xs">
        <div className="flex items-center gap-2.5">
          <BrandCrest size="sm" />
          <span className="font-heading text-[15px] font-bold tracking-tight">ScanAttend</span>
          <span className="hidden sm:inline-block rounded-[3px] bg-white/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#FEF5C7]">
            Student Portal
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:block text-xs font-medium">{user.full_name}</span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-white/15 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="rounded-[5px] bg-[#FEF5C7] p-2.5 text-[#6E0D25]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6E0D25]">
                Student Attendance
              </p>
              <h1 className="font-heading text-xl sm:text-2xl font-bold">{user.full_name}</h1>
              {data && (
                <p className="text-xs text-[#6B5B5E] mt-0.5">
                  {data.student.student_id} • {data.student.course} • Year {data.student.year_level}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={loadAttendance}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-[#D4C3A3] bg-[#FFFDF8] hover:bg-[#F5ECD8] disabled:opacity-60 px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-[4px] border border-[#A4262C]/30 bg-[#FDF3F4] px-4 py-3 text-xs font-medium text-[#A4262C]">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] p-10 text-center text-sm text-[#6B5B5E]">
            Loading your attendance...
          </div>
        ) : data ? (
          <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <SummaryCard
                label="Attendance Rate"
                value={`${data.summary.attendanceRatePct}%`}
                detail={`${data.summary.completedEligibleEvents} completed eligible events`}
                icon={CalendarDays}
              />
              <SummaryCard
                label="Attended"
                value={data.summary.attendedEvents}
                detail="Completed events attended"
                icon={CheckCircle2}
              />
              <SummaryCard
                label="Absences"
                value={data.summary.absences}
                detail="Eligible completed events missed"
                icon={XCircle}
              />
              <SummaryCard
                label="Open Events"
                value={data.events.filter((event) => event.eligible && event.status !== 'Completed').length}
                detail="Upcoming or currently ongoing"
                icon={Clock3}
              />
            </div>

            <StudentAttendanceCharts events={data.events} />

            <section className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E5DAC3]">
                <h2 className="font-heading text-sm font-bold">Event Attendance History</h2>
                <p className="text-[11px] text-[#6B5B5E] mt-0.5">
                  Absences are counted only for completed events that include your program or all students.
                </p>
              </div>
              {data.events.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#6B5B5E]">No events are available yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FBF7EE] border-b border-[#E5DAC3] text-[10px] font-bold uppercase tracking-wider text-[#6B5B5E]">
                      <tr>
                        <th className="px-4 py-2.5">Event</th>
                        <th className="px-4 py-2.5">Date &amp; Venue</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Check-In Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DAC3]">
                      {data.events.map((event) => (
                        <tr key={event.event_id} className="hover:bg-[#F5ECD8]/60">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#2B1D1E]">{event.event_name}</p>
                            <p className="text-[11px] text-[#6B5B5E]">{event.event_type}</p>
                          </td>
                          <td className="px-4 py-3 text-[#4A383B]">
                            <p>{formatEventDate(event.event_date)}</p>
                            <p className="text-[11px] text-[#6B5B5E]">{event.venue}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-[3px] px-2 py-1 text-[10px] font-bold ${statusStyle(event.attendance_status)}`}>
                              {event.excuse_status || event.attendance_status}
                            </span>
                            {event.excuse_reason && (
                              <p className="mt-1 text-[11px] text-[#005A9E]">{event.excuse_reason}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[#4A383B]">
                            {event.time_in
                              ? new Date(event.time_in.replace(' ', 'T')).toLocaleTimeString('en-PH', {
                                  hour: 'numeric',
                                  minute: '2-digit',
                                })
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>
      <footer className="px-4 py-3 text-center text-[10px] text-[#6B5B5E]">
        ScanAttend Student Portal • San Sebastian College–Recoletos Manila
      </footer>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: typeof CalendarDays;
}) {
  return (
    <div className="rounded-[6px] bg-[#FFFDF8] p-4 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B5B5E]">{label}</span>
        <Icon className="h-4 w-4 text-[#6E0D25]" />
      </div>
      <p className="mt-1.5 font-heading text-2xl font-bold text-[#2B1D1E]">{value}</p>
      <p className="mt-1 text-[10px] text-[#6B5B5E]">{detail}</p>
    </div>
  );
}
