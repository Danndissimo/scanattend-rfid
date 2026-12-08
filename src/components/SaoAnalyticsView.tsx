import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Clock,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Filter,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { AbsentStudentRecord, AnalyticsResponse, EventRecord, User } from '../types';
import {
  exportAttendeesCsv,
  exportAttendeesExcel,
  formatTimeDisplay,
} from '../utils/exports';
import { AnalyticsCharts } from './AnalyticsCharts';

interface SaoAnalyticsViewProps {
  events: EventRecord[];
  initialEventId: number | null;
  currentUser: User;
  globalSearch?: string;
}

const COURSES = ['ALL', 'BSIT', 'BSCS', 'BSBA', 'BSHM', 'BSA'];

export function SaoAnalyticsView({
  events,
  initialEventId,
  currentUser,
  globalSearch = '',
}: SaoAnalyticsViewProps) {
  const [selectedEventIds, setSelectedEventIds] = useState<number[]>(() => {
    if (initialEventId) return [initialEventId];
    const ongoing = events.find((e) => e.status === 'Ongoing') || events[0];
    return ongoing ? [ongoing.event_id] : [];
  });

  const [course, setCourse] = useState('ALL');
  const [yearLevel, setYearLevel] = useState('ALL');
  const [gender, setGender] = useState('ALL');
  const [search, setSearch] = useState(globalSearch);

  const [excuseTarget, setExcuseTarget] = useState<AbsentStudentRecord | null>(null);
  const [excuseStatus, setExcuseStatus] = useState('Excused');
  const [excuseReason, setExcuseReason] = useState('');
  const [excuseSaving, setExcuseSaving] = useState(false);
  const [excuseError, setExcuseError] = useState('');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (initialEventId) {
      setSelectedEventIds([initialEventId]);
    }
  }, [initialEventId]);

  useEffect(() => {
    if (globalSearch !== undefined) setSearch(globalSearch);
  }, [globalSearch]);

  const loadAnalytics = useCallback(async () => {
    if (selectedEventIds.length === 0) return;
    setLoading(true);
    try {
      const res = await api.getAnalytics({
        eventIds: selectedEventIds,
        course,
        year_level: yearLevel,
        gender,
        search,
      });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [selectedEventIds, course, yearLevel, gender, search]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  function toggleEventSelection(eventId: number) {
    setSelectedEventIds((prev) => {
      if (prev.includes(eventId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== eventId);
      }
      return [...prev, eventId];
    });
  }

  function resetFilters() {
    setCourse('ALL');
    setYearLevel('ALL');
    setGender('ALL');
    setSearch('');
  }

  const activeFilters: string[] = [];
  if (course !== 'ALL') activeFilters.push(`Course: ${course}`);
  if (yearLevel !== 'ALL') activeFilters.push(`Year ${yearLevel}`);
  if (gender !== 'ALL') activeFilters.push(`Gender: ${gender}`);
  if (search.trim()) activeFilters.push(`Search: "${search.trim()}"`);
  const filterDescription = activeFilters.length ? activeFilters.join(' • ') : 'All Categories';

  const summary = data?.summary;
  const selectedEvents = data?.selectedEvents || [];
  const attendees = data?.attendees || [];

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Outlook Insights Command Ribbon */}
      <div className="no-print bg-[#FFFDF8] border-b border-[#E5DAC3] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-3.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF Report
          </button>

          <button
            type="button"
            disabled={!data || !summary}
            onClick={() =>
              summary &&
              exportAttendeesExcel(selectedEvents, summary, attendees, filterDescription)
            }
            className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#F5ECD8] px-3 py-1.5 text-xs font-medium text-[#107C10] cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel (.xlsx)
          </button>

          <button
            type="button"
            disabled={!data}
            onClick={() => exportAttendeesCsv(selectedEvents, attendees, filterDescription)}
            className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#F5ECD8] px-3 py-1.5 text-xs font-medium text-[#2B1D1E] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#6E0D25]" />
            Export CSV
          </button>

          <div className="h-5 w-px bg-[#E5DAC3] mx-1 hidden sm:block" />

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 rounded-[4px] hover:bg-[#F5ECD8] px-2.5 py-1.5 text-xs font-medium text-[#6B5B5E] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>

        <span className="text-xs font-medium text-[#6B5B5E]">
          {selectedEventIds.length} event{selectedEventIds.length > 1 ? 's' : ''} selected
        </span>
      </div>

      {/* Main Analytics Scroll Workspace */}
      <div className="no-print flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto bg-[#FBF7EE]">
        {/* Event Multi-Selector */}
        <div className="rounded-[6px] bg-[#FFFDF8] p-4 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B5B5E]">
              Select Event(s) to Analyze or Compare
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {events.map((ev) => {
              const active = selectedEventIds.includes(ev.event_id);
              return (
                <button
                  key={ev.event_id}
                  type="button"
                  onClick={() => toggleEventSelection(ev.event_id)}
                  className={`rounded-[4px] border px-3 py-1.5 text-xs transition cursor-pointer ${
                    active
                      ? 'border-[#6E0D25] bg-[#FFF9DB] text-[#6E0D25] font-semibold'
                      : 'border-[#E5DAC3] bg-[#FBF7EE] text-[#4A383B] hover:bg-[#F5ECD8] font-medium'
                  }`}
                >
                  <span>{ev.event_name}</span>
                  <span className="ml-2 rounded-[2px] bg-[#FFFDF8] px-1.5 py-0.5 text-[10px] font-mono text-[#6B5B5E] border border-[#E5DAC3]">
                    {ev.attendee_count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Filters & Quick SAO Query Chips */}
        <div className="rounded-[6px] bg-[#FFFDF8] p-4 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-[#6E0D25]" />
              <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
              Category Filters &amp; Quick Queries
              </h3>
            </div>

          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              className="rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] px-3 py-1.5 text-xs font-medium focus:border-[#6E0D25] focus:outline-none"
            >
              {COURSES.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Courses (BSIT, BSCS, BSBA...)' : `Course: ${c}`}
                </option>
              ))}
            </select>

            <select
              value={yearLevel}
              onChange={(e) => setYearLevel(e.target.value)}
              className="rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] px-3 py-1.5 text-xs font-medium focus:border-[#6E0D25] focus:outline-none"
            >
              <option value="ALL">All Year Levels (1st–4th)</option>
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
            </select>

            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] px-3 py-1.5 text-xs font-medium focus:border-[#6E0D25] focus:outline-none"
            >
              <option value="ALL">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>

            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6B5B5E]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by Name or ID..."
                className="w-full rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] pl-8 pr-3 py-1.5 text-xs focus:border-[#6E0D25] focus:bg-[#FFFDF8] focus:outline-none"
              />
            </div>
          </div>

          {summary && (
            <div className="rounded-[4px] bg-[#FFF9DB] border border-[#FEF5C7] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#2B1D1E]">
                Query Result:{' '}
                <strong className="text-[#6E0D25] text-sm">{summary.totalAttendees}</strong>{' '}
                student{summary.totalAttendees === 1 ? '' : 's'} matching{' '}
                <span className="font-semibold">[{filterDescription}]</span>
              </span>
              <span className="text-[#6B5B5E]">
                Baseline Event Total: <strong>{summary.unfilteredAttendees}</strong> check-ins
              </span>
            </div>
          )}
        </div>

        {/* 4 Fluent KPI Cards */}
        {summary && (
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-[6px] bg-[#6E0D25] p-4 text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FEF5C7]">
                  Total Attendees
                </span>
                <Users className="h-4 w-4 text-[#FEF08A]" />
              </div>
              <p className="mt-1.5 font-heading text-3xl font-bold">{summary.totalAttendees}</p>
              <p className="mt-1 text-[11px] text-[#FEF5C7]">
                {selectedEvents.length === 1
                  ? `${summary.turnoutRatePct}% of ${summary.activeStudentsTotal} active students`
                  : `Across ${selectedEvents.length} selected events`}
              </p>
            </div>

            <div className="rounded-[6px] bg-[#FFFDF8] p-4 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5B5E]">
                Gender Breakdown
              </span>
              <div className="mt-1.5 flex items-baseline gap-2.5">
                <span className="font-heading text-lg font-bold text-[#6E0D25]">
                  {summary.genderBreakdown.Male.count}M{' '}
                  <span className="text-xs font-medium text-[#6B5B5E]">
                    ({summary.genderBreakdown.Male.pct}%)
                  </span>
                </span>
                <span className="text-[#E5DAC3]">/</span>
                <span className="font-heading text-lg font-bold text-[#B47B00]">
                  {summary.genderBreakdown.Female.count}F{' '}
                  <span className="text-xs font-medium text-[#6B5B5E]">
                    ({summary.genderBreakdown.Female.pct}%)
                  </span>
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#6B5B5E]">
                Other: {summary.genderBreakdown.Other.count} ({summary.genderBreakdown.Other.pct}%)
              </p>
            </div>

            <div className="rounded-[6px] bg-[#FFFDF8] p-4 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5B5E]">
                  Top Participating Course
                </span>
                <Award className="h-4 w-4 text-[#D99B26]" />
              </div>
              <p className="mt-1.5 font-heading text-2xl font-bold text-[#2B1D1E]">
                {summary.topCourse ? summary.topCourse.course : '—'}
              </p>
              <p className="mt-1 text-[11px] text-[#6B5B5E]">
                {summary.topCourse
                  ? `${summary.topCourse.count} attendees (${summary.topCourse.pct}%)`
                  : 'No data in current filter'}
              </p>
            </div>

            <div className="rounded-[6px] bg-[#FFFDF8] p-4 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5B5E]">
                  Peak Check-In Window
                </span>
                <Clock className="h-4 w-4 text-[#6E0D25]" />
              </div>
              <p className="mt-1.5 font-heading text-2xl font-bold text-[#2B1D1E]">
                {summary.peakInterval ? summary.peakInterval.interval : '—'}
              </p>
              <p className="mt-1 text-[11px] text-[#6B5B5E]">
                {summary.peakInterval
                  ? `${summary.peakInterval.count} check-ins in 15-min window`
                  : 'No timestamps in current filter'}
              </p>
            </div>
          </div>
        )}

        {/* Chart.js Visualizations */}
        {data && (
          <AnalyticsCharts
            byCourseAndYear={data.byCourseAndYear}
            genderBreakdown={data.summary.genderBreakdown}
            timeline15Min={data.timeline15Min}
            eventComparison={data.eventComparison}
          />
        )}

        {/* Attendee Roster Table */}
        <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5DAC3] flex items-center justify-between">
            <div>
              <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
                Filtered Attendance Roster ({attendees.length})
              </h3>
              <p className="text-[11px] text-[#6B5B5E]">Active criteria: {filterDescription}</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FBF7EE] border-b border-[#E5DAC3] text-[11px] font-bold uppercase tracking-wider text-[#6B5B5E]">
                <tr>
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-4 py-2.5">Student</th>
                  <th className="px-4 py-2.5">Student ID</th>
                  <th className="px-4 py-2.5">Course &amp; Year</th>
                  <th className="px-4 py-2.5">Gender</th>
                  {selectedEvents.length > 1 && <th className="px-4 py-2.5">Event</th>}
                  <th className="px-4 py-2.5">Time In</th>
                  <th className="px-4 py-2.5">Verified By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DAC3]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#6B5B5E]">
                      Computing SAO analytics...
                    </td>
                  </tr>
                ) : attendees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#6B5B5E]">
                      No attendees match the selected category filters.
                    </td>
                  </tr>
                ) : (
                  attendees.map((row, idx) => (
                    <tr key={row.log_id} className="hover:bg-[#F5ECD8]/70">
                      <td className="px-4 py-2.5 text-[#6B5B5E] font-mono">{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={row.profile_photo_url}
                            alt={row.full_name}
                            className="h-7 w-7 rounded-full object-cover border border-[#E5DAC3] shrink-0"
                          />
                          <span className="font-semibold text-[#2B1D1E]">{row.full_name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#4A383B]">{row.student_id}</td>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-[#6E0D25]">{row.course}</span> • Yr{' '}
                        {row.year_level}
                      </td>
                      <td className="px-4 py-2.5 text-[#4A383B]">{row.gender}</td>
                      {selectedEvents.length > 1 && (
                        <td className="px-4 py-2.5 text-[#6B5B5E]">{row.event_name}</td>
                      )}
                      <td className="px-4 py-2.5 font-mono text-[#4A383B]">
                        {formatTimeDisplay(row.time_in)}
                      </td>
                      <td className="px-4 py-2.5 text-[#6B5B5E]">
                        {row.verified_by_name || 'SAO Staff'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Absent & Excused Students Table */}
        <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5DAC3] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
                Absent &amp; Excused Students ({data?.absentStudents.length ?? 0})
              </h3>
              <p className="text-[11px] text-[#6B5B5E]">
                Mark absent students as <strong>Excused</strong> when they submit a valid excuse
                letter or official formality.
              </p>
            </div>
            {summary?.excusedCount !== undefined && (
              <span className="rounded-[3px] bg-[#E8F4FD] border border-[#005A9E]/25 px-2.5 py-1 text-[11px] font-bold text-[#005A9E]">
                {summary.excusedCount} Excused
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FBF7EE] border-b border-[#E5DAC3] text-[11px] font-bold uppercase tracking-wider text-[#6B5B5E]">
                <tr>
                  <th className="px-4 py-2.5">Student</th>
                  <th className="px-4 py-2.5">Student ID</th>
                  <th className="px-4 py-2.5">Course &amp; Year</th>
                  {selectedEvents.length > 1 && <th className="px-4 py-2.5">Event</th>}
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Formality / Excuse Note</th>
                  <th className="px-4 py-2.5 text-right">SAO Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DAC3]">
                {!data || data.absentStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#6B5B5E]">
                      No absent students match the selected criteria.
                    </td>
                  </tr>
                ) : (
                  data.absentStudents.map((row) => (
                    <tr key={`${row.event_id}-${row.student_id}`} className="hover:bg-[#F5ECD8]/60">
                      <td className="px-4 py-2.5 font-semibold text-[#2B1D1E]">
                        {row.full_name}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#4A383B]">{row.student_id}</td>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-[#6E0D25]">{row.course}</span> • Yr{' '}
                        {row.year_level}
                      </td>
                      {selectedEvents.length > 1 && (
                        <td className="px-4 py-2.5 text-[#6B5B5E]">{row.event_name}</td>
                      )}
                      <td className="px-4 py-2.5">
                        {row.excuse_status ? (
                          <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#E8F4FD] border border-[#005A9E]/25 px-2 py-0.5 text-[11px] font-bold text-[#005A9E]">
                            <FileCheck2 className="h-3 w-3" />
                            {row.excuse_status}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-[3px] bg-[#FDE7E9] px-2 py-0.5 text-[11px] font-bold text-[#A4262C]">
                            Absent (Unexcused)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[#4A383B] max-w-xs">
                        {row.excuse_reason ? (
                          <div>
                            <p className="truncate" title={row.excuse_reason}>
                              {row.excuse_reason}
                            </p>
                            {row.approved_by_name && (
                              <p className="text-[10px] text-[#6B5B5E]">
                                Noted by {row.approved_by_name}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#6B5B5E]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setExcuseTarget(row);
                            setExcuseStatus(row.excuse_status || 'Excused');
                            setExcuseReason(row.excuse_reason || '');
                            setExcuseError('');
                          }}
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[#D4C3A3] bg-[#FBF7EE] hover:border-[#6E0D25] hover:bg-[#FEF5C7] px-2.5 py-1 text-[11px] font-semibold text-[#6E0D25] cursor-pointer"
                        >
                          <FileCheck2 className="h-3 w-3" />
                          {row.excuse_status ? 'Edit Excuse' : 'Mark Excused'}
                        </button>
                        {row.excuse_status && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.removeExcusedAbsence(row.event_id, row.student_id);
                              await loadAnalytics();
                            }}
                            title="Revert to Unexcused Absent"
                            className="inline-flex items-center rounded-[4px] border border-[#E5DAC3] hover:bg-[#FDE7E9] hover:text-[#A4262C] p-1 text-[#6B5B5E] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Excused Absence Modal */}
      {excuseTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-2xl overflow-hidden">
            <div className="bg-[#6E0D25] text-[#FBF7EE] px-5 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#FEF5C7]">
                  SAO Excused Absence
                </p>
                <h3 className="font-heading text-sm font-bold">{excuseTarget.full_name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setExcuseTarget(null)}
                className="rounded p-1 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!excuseReason.trim()) {
                  setExcuseError('Please enter the excuse letter or formality details.');
                  return;
                }
                setExcuseSaving(true);
                setExcuseError('');
                try {
                  await api.saveExcusedAbsence({
                    event_id: excuseTarget.event_id,
                    student_id: excuseTarget.student_id,
                    status: excuseStatus.trim() || 'Excused',
                    reason: excuseReason.trim(),
                  });
                  setExcuseTarget(null);
                  await loadAnalytics();
                } catch (err) {
                  setExcuseError(
                    err instanceof Error ? err.message : 'Unable to save excused absence.'
                  );
                } finally {
                  setExcuseSaving(false);
                }
              }}
              className="p-5 space-y-4 text-xs"
            >
              <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-3 text-[#4A383B]">
                <p className="font-semibold text-[#2B1D1E]">{excuseTarget.event_name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-[#6B5B5E]">
                  ID: {excuseTarget.student_id} • {excuseTarget.course} Year {excuseTarget.year_level}
                </p>
              </div>

              <div>
                <label className="block font-semibold text-[#2B1D1E] mb-1">
                  Formal Classification
                </label>
                <select
                  value={excuseStatus}
                  onChange={(e) => setExcuseStatus(e.target.value)}
                  className="w-full rounded-[4px] border border-[#D4C3A3] bg-[#FBF7EE] px-3 py-2 text-xs font-medium focus:border-[#6E0D25] focus:outline-none"
                >
                  <option value="Excused">Excused</option>
                  <option value="Excused — Medical">Excused — Medical</option>
                  <option value="Excused — Official Business">Excused — Official Business</option>
                  <option value="Excused — Academic Conflict">Excused — Academic Conflict</option>
                  <option value="Excused — Family Emergency">Excused — Family Emergency</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#2B1D1E] mb-1">
                  Excuse Letter / Formality Details
                </label>
                <textarea
                  rows={3}
                  value={excuseReason}
                  onChange={(e) => setExcuseReason(e.target.value)}
                  placeholder="e.g., Submitted signed excuse letter with medical certificate."
                  className="w-full rounded-[4px] border border-[#D4C3A3] bg-[#FBF7EE] px-3 py-2 text-xs focus:border-[#6E0D25] focus:bg-white focus:outline-none"
                />
              </div>

              {excuseError && (
                <p className="rounded-[4px] bg-[#FDE7E9] border border-[#A4262C]/30 px-3 py-2 text-xs font-semibold text-[#A4262C]">
                  {excuseError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setExcuseTarget(null)}
                  className="rounded-[4px] border border-[#D4C3A3] px-4 py-1.5 font-semibold text-[#4A383B] hover:bg-[#F5ECD8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={excuseSaving}
                  className="rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] disabled:opacity-60 px-4 py-1.5 font-semibold text-white cursor-pointer"
                >
                  {excuseSaving ? 'Saving...' : 'Save Excused Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print-Ready Official PDF Report Layout */}
      <div className="print-only text-[#2B1D1E]">
        <div className="border-b-4 border-[#6E0D25] pb-4 mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#6E0D25]">
              San Sebastian College–Recoletos Manila
            </p>
            <h1 className="font-heading text-2xl font-bold text-[#2B1D1E] mt-0.5">
              Student Affairs Office (SAO) — Official Attendance Report
            </h1>
            <p className="text-xs text-[#6B5B5E] mt-1">
              2114-A Claro M. Recto Ave., Quiapo, Manila • Generated via ScanAttend RFID System
            </p>
          </div>
          <div className="text-right text-xs text-[#6B5B5E]">
            <p>
              <strong>Generated:</strong> {new Date().toLocaleString('en-PH')}
            </p>
            <p>
              <strong>Prepared By:</strong> {currentUser.full_name}
            </p>
          </div>
        </div>

        <div className="rounded border border-[#D4C3A3] p-4 mb-5 text-xs space-y-1.5">
          <p>
            <strong>Event(s):</strong>{' '}
            {selectedEvents
              .map((e) => `${e.event_name} (${e.event_type} • ${e.venue} • ${e.event_date})`)
              .join(' | ')}
          </p>
          <p>
            <strong>Category Filter Applied:</strong> {filterDescription}
          </p>
        </div>

        {summary && (
          <div className="grid grid-cols-4 gap-3 mb-6 text-xs">
            <div className="border border-[#D4C3A3] rounded p-3">
              <p className="text-[#6B5B5E] uppercase font-bold text-[10px]">Total Attendees</p>
              <p className="font-heading text-xl font-bold mt-1">{summary.totalAttendees}</p>
            </div>
            <div className="border border-[#D4C3A3] rounded p-3">
              <p className="text-[#6B5B5E] uppercase font-bold text-[10px]">Male / Female</p>
              <p className="text-sm font-bold mt-1">
                {summary.genderBreakdown.Male.count}M ({summary.genderBreakdown.Male.pct}%) /{' '}
                {summary.genderBreakdown.Female.count}F ({summary.genderBreakdown.Female.pct}%)
              </p>
            </div>
            <div className="border border-[#D4C3A3] rounded p-3">
              <p className="text-[#6B5B5E] uppercase font-bold text-[10px]">Top Course</p>
              <p className="font-heading text-lg font-bold mt-1">
                {summary.topCourse ? `${summary.topCourse.course} (${summary.topCourse.count})` : '—'}
              </p>
            </div>
            <div className="border border-[#D4C3A3] rounded p-3">
              <p className="text-[#6B5B5E] uppercase font-bold text-[10px]">Peak Check-In</p>
              <p className="font-heading text-lg font-bold mt-1">
                {summary.peakInterval ? summary.peakInterval.interval : '—'}
              </p>
            </div>
          </div>
        )}

        <table className="w-full border-collapse text-xs mb-10">
          <thead>
            <tr className="bg-[#FBF7EE] border-y border-[#D4C3A3]">
              <th className="py-2 px-2 text-left">#</th>
              <th className="py-2 px-2 text-left">Student ID</th>
              <th className="py-2 px-2 text-left">Full Name</th>
              <th className="py-2 px-2 text-left">Course</th>
              <th className="py-2 px-2 text-left">Year</th>
              <th className="py-2 px-2 text-left">Gender</th>
              <th className="py-2 px-2 text-left">Time In</th>
            </tr>
          </thead>
          <tbody>
            {attendees.map((row, idx) => (
              <tr key={row.log_id} className="border-b border-[#E5DAC3]">
                <td className="py-1.5 px-2">{idx + 1}</td>
                <td className="py-1.5 px-2 font-mono">{row.student_id}</td>
                <td className="py-1.5 px-2 font-semibold">{row.full_name}</td>
                <td className="py-1.5 px-2">{row.course}</td>
                <td className="py-1.5 px-2">{row.year_level}</td>
                <td className="py-1.5 px-2">{row.gender}</td>
                <td className="py-1.5 px-2 font-mono">{formatTimeDisplay(row.time_in)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-12 pt-8 print-break-inside-avoid text-xs">
          <div>
            <p className="text-[#6B5B5E] mb-8">Prepared &amp; Verified by:</p>
            <div className="border-t border-[#4A383B] pt-1.5 font-bold">
              {currentUser.full_name}
            </div>
            <p className="text-[#6B5B5E]">Student Affairs Office — ScanAttend System</p>
          </div>
          <div>
            <p className="text-[#6B5B5E] mb-8">Noted by:</p>
            <div className="border-t border-[#4A383B] pt-1.5 font-bold">
              Director, Student Affairs Office (SAO)
            </div>
            <p className="text-[#6B5B5E]">San Sebastian College–Recoletos Manila</p>
          </div>
        </div>
      </div>
    </div>
  );
}
