import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  Keyboard,
  MapPin,
  Radio,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { EventRecord, ScanResult } from '../types';
import { formatTimeDisplay } from '../utils/exports';
import { BrandCrest } from './BrandCrest';

interface StudentCheckinPageProps {
  mode?: 'checkin' | 'checkout';
  onSwitchMode?: (mode: 'checkin' | 'checkout') => void;
  onNavigateSao: () => void;
}

const POPUP_DURATION_MS = 5500;

export function StudentCheckinPage({
  mode = 'checkin',
  onSwitchMode,
  onNavigateSao,
}: StudentCheckinPageProps) {
  const isCheckout = mode === 'checkout';
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [rfidInput, setRfidInput] = useState('');
  const [focusLocked, setFocusLocked] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [popupResult, setPopupResult] = useState<ScanResult | null>(null);
  const [popupProgress, setPopupProgress] = useState(0);
  const [nowTime, setNowTime] = useState(() =>
    new Date().toLocaleTimeString('en-PH', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
  );

  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadOngoingEvents = useCallback(async () => {
    try {
      const res = await api.getPublicOngoingEvents();
      setEvents(res.events);
      setSelectedEventId((prev) => {
        if (prev && res.events.some((e) => e.event_id === prev)) return prev;
        return res.events[0]?.event_id ?? null;
      });
    } finally {
      setLoadingEvents(false);
    }
  }, []);

  useEffect(() => {
    loadOngoingEvents();
    const poll = setInterval(loadOngoingEvents, 8000);
    return () => clearInterval(poll);
  }, [loadOngoingEvents]);

  useEffect(() => {
    const clock = setInterval(() => {
      setNowTime(
        new Date().toLocaleTimeString('en-PH', {
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    }, 1000);
    return () => clearInterval(clock);
  }, []);

  useEffect(() => {
    if (!focusLocked || popupResult) return;
    const focusTimer = setInterval(() => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'SELECT' && activeTag !== 'INPUT') {
        inputRef.current?.focus();
      }
    }, 800);
    inputRef.current?.focus();
    return () => clearInterval(focusTimer);
  }, [focusLocked, popupResult, selectedEventId]);

  useEffect(() => {
    if (!popupResult) {
      setPopupProgress(0);
      return;
    }
    const start = Date.now();
    setPopupProgress(100);
    const tick = setInterval(() => {
      const pct = Math.max(0, 100 - ((Date.now() - start) / POPUP_DURATION_MS) * 100);
      setPopupProgress(pct);
      if (pct <= 0) {
        clearInterval(tick);
        setPopupResult(null);
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    }, 60);
    return () => clearInterval(tick);
  }, [popupResult]);

  const activeEvent = events.find((e) => e.event_id === selectedEventId) || events[0] || null;

  const submitRfid = useCallback(
    async (uidRaw: string) => {
      const uid = uidRaw.trim();
      if (!uid || !activeEvent || submitting) return;
      setSubmitting(true);
      setRfidInput('');
      try {
        const res = isCheckout
          ? await api.publicStudentCheckout(activeEvent.event_id, uid)
          : await api.publicStudentCheckin(activeEvent.event_id, uid);
        setPopupResult(res);
        await loadOngoingEvents();
      } catch {
        setPopupResult({
          outcome: 'INVALID_REQUEST',
          alertLevel: 'red',
          message: 'Unable to reach central attendance database. Please try again.',
        });
      } finally {
        setSubmitting(false);
      }
    },
    [activeEvent, submitting, isCheckout, loadOngoingEvents]
  );

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    submitRfid(rfidInput);
  }

  return (
    <div className="min-h-screen flex flex-col sscr-campus-bg text-[#2B1D1E]">
      {/* Outlook Maroon Header Bar */}
      <header className="h-12 bg-[#6E0D25] text-[#FBF7EE] px-4 sm:px-6 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2.5">
          <BrandCrest size="sm" />
          <div className="flex items-center gap-2">
            <span className="font-heading text-[15px] font-bold tracking-tight">
              ScanAttend
            </span>
            <span className="rounded-[3px] bg-white/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#FEF5C7]">
              {isCheckout ? 'RFID Check-Out Station' : 'RFID Check-In Station'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-[#FEF5C7]">
            <Clock className="h-3.5 w-3.5" />
            {nowTime}
          </span>
          {onSwitchMode && (
            <button
              type="button"
              onClick={() => {
                setPopupResult(null);
                onSwitchMode(isCheckout ? 'checkin' : 'checkout');
              }}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold text-[#FEF5C7] transition cursor-pointer"
            >
              {isCheckout ? 'Switch to Check-In' : 'Switch to Check-Out'}
            </button>
          )}
          <button
            type="button"
            onClick={onNavigateSao}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#FEF5C7] hover:bg-[#FDE68A] px-3 py-1.5 text-xs font-bold text-[#6E0D25] transition cursor-pointer"
          >
            SAO Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Centered Student Self-Check-In Workspace */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-2xl space-y-5">
          {/* Institutional Header Card */}
          <div className="text-center space-y-1">
            <p
              className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#6E0D25]"
              style={{ fontFamily: "'Times New Roman', Times, serif" }}
            >
              San Sebastian College–Recoletos Manila • Student Affairs Office
            </p>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#2B1D1E]">
              {isCheckout ? 'Event Attendance Check-Out' : 'Event Attendance Check-In'}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B5B5E]">
              {isCheckout
                ? 'Tap your RFID ID card below to log your departure time in the central database.'
                : 'Tap your RFID ID card below to log your attendance directly to the central database.'}
            </p>
          </div>

          {/* Active Ongoing Event Card */}
          {loadingEvents ? (
            <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] p-8 text-center text-xs text-[#6B5B5E]">
              Loading active college events...
            </div>
          ) : !activeEvent ? (
            <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] p-8 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-full bg-[#F5ECD8] text-[#6E0D25] flex items-center justify-center">
                <Calendar className="h-6 w-6" />
              </div>
              <h2 className="font-heading text-base font-bold text-[#2B1D1E]">
                {isCheckout
                  ? 'No Ongoing Event Open for Check-Out'
                  : 'No Ongoing Event Open for Check-In'}
              </h2>
              <p className="text-xs text-[#6B5B5E] max-w-md mx-auto">
                The Student Affairs Office has not started an event yet. Ask an SAO Administrator to
                create an event or set its status to <strong>Ongoing</strong> in the SAO Dashboard.
              </p>
              <button
                type="button"
                onClick={onNavigateSao}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Go to SAO Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-[0_2px_8px_rgba(110,13,37,0.05)] overflow-hidden">
                <div className="bg-[#F5ECD8] border-b border-[#E5DAC3] px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#DFF6DD] px-2 py-0.5 text-[10px] font-bold uppercase text-[#107C10]">
                      <Radio className="h-3 w-3" />
                      Ongoing Event
                    </span>
                    <span className="rounded-[3px] bg-[#FEF5C7] px-2 py-0.5 text-[10px] font-bold text-[#6E0D25] border border-[#F2D06B]/60">
                      {activeEvent.event_type}
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6E0D25]">
                    <Users className="h-3.5 w-3.5" />
                    {activeEvent.attendee_count} Checked In
                  </span>
                </div>

                <div className="p-5 space-y-3">
                  {events.length > 1 && (
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B5B5E] mb-1">
                        Select Event
                      </label>
                      <select
                        value={activeEvent.event_id}
                        onChange={(e) => setSelectedEventId(Number(e.target.value))}
                        className="w-full rounded-[4px] border border-[#D4C3A3] bg-[#FBF7EE] px-3 py-2 text-xs font-semibold text-[#2B1D1E] focus:border-[#6E0D25] focus:outline-none"
                      >
                        {events.map((ev) => (
                          <option key={ev.event_id} value={ev.event_id}>
                            {ev.event_name} — {ev.venue}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <h2 className="font-heading text-lg font-bold text-[#2B1D1E]">
                      {activeEvent.event_name}
                    </h2>
                    {activeEvent.description && (
                      <p className="mt-1 text-xs text-[#6B5B5E]">{activeEvent.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[#4A383B] pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#6E0D25]" />
                      {activeEvent.venue}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#6E0D25]" />
                      {activeEvent.event_date} • {activeEvent.start_time.slice(0, 5)} –{' '}
                      {activeEvent.end_time.slice(0, 5)}
                    </span>
                    {activeEvent.target_audience && (
                      <span className="inline-flex items-center gap-1.5 text-[#6B5B5E]">
                        <Users className="h-3.5 w-3.5 text-[#6E0D25]" />
                        {activeEvent.target_audience}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* RFID Input Box */}
              <div className="rounded-[6px] bg-[#FFFDF8] border-2 border-[#6E0D25]/30 shadow-[0_4px_16px_rgba(110,13,37,0.08)] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-[#FEF5C7] text-[#6E0D25] flex items-center justify-center rfid-pulse">
                      <Keyboard className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#2B1D1E]">
                        RFID Card / UID Input
                      </p>
                      <p className="text-[11px] text-[#6B5B5E]">
                        Tap your ID card or type your RFID number and press Enter
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A383B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={focusLocked}
                      onChange={(e) => setFocusLocked(e.target.checked)}
                      className="rounded border-[#D4C3A3] text-[#6E0D25]"
                    />
                    Auto-Focus
                  </label>
                </div>

                <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <CreditCard className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[#6E0D25]" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={rfidInput}
                      onChange={(e) => setRfidInput(e.target.value)}
                      placeholder="Tap RFID Card or Enter UID (e.g., 0482910103)"
                      className="w-full rounded-[4px] border border-[#D4C3A3] focus:border-[#6E0D25] bg-[#FBF7EE] focus:bg-white pl-11 pr-4 py-3 font-mono text-base font-semibold text-[#2B1D1E] focus:outline-none focus:ring-2 focus:ring-[#6E0D25]/20"
                      autoComplete="off"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !rfidInput.trim()}
                    className="rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] disabled:opacity-50 px-6 py-3 text-sm font-semibold text-white transition cursor-pointer"
                  >
                    {submitting ? 'Logging...' : isCheckout ? 'Check Out' : 'Check In'}
                  </button>
                </form>

                {/* Quick Sample RFID Chips for Demoing */}
                <div className="pt-2 border-t border-[#E5DAC3] flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#6B5B5E] mr-1">
                    Sample Student RFIDs:
                  </span>
                  <button
                    type="button"
                    onClick={() => submitRfid('0482910103')}
                    className="rounded-[4px] bg-[#FEF5C7] hover:bg-[#FDE68A] px-2.5 py-1 text-[11px] font-mono font-semibold text-[#6E0D25] cursor-pointer"
                  >
                    0482910103 (Rapay)
                  </button>
                  <button
                    type="button"
                    onClick={() => submitRfid('0482910104')}
                    className="rounded-[4px] bg-[#FEF5C7] hover:bg-[#FDE68A] px-2.5 py-1 text-[11px] font-mono font-semibold text-[#6E0D25] cursor-pointer"
                  >
                    0482910104 (Tulabing)
                  </button>
                  <button
                    type="button"
                    onClick={() => submitRfid('0482910101')}
                    className="rounded-[4px] bg-[#F5ECD8] hover:bg-[#EADBBF] px-2.5 py-1 text-[11px] font-mono font-semibold text-[#7A4B00] cursor-pointer"
                  >
                    0482910101 (Duplicate)
                  </button>
                  <button
                    type="button"
                    onClick={() => submitRfid('9999999999')}
                    className="rounded-[4px] bg-[#FDE7E9] hover:bg-[#FAD2D5] px-2.5 py-1 text-[11px] font-mono font-semibold text-[#A4262C] cursor-pointer"
                  >
                    9999999999 (Unregistered)
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Pop-Up Student Details & Time Attended Modal */}
      {popupResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-[6px] bg-[#FFFDF8] shadow-2xl border border-[#E5DAC3] overflow-hidden">
            {/* Auto-Dismiss Countdown Bar */}
            <div className="h-1.5 bg-[#E5DAC3]">
              <div
                className={`h-full transition-all duration-75 ${
                  popupResult.alertLevel === 'green'
                    ? 'bg-[#107C10]'
                    : popupResult.alertLevel === 'amber'
                      ? 'bg-[#D83B01]'
                      : 'bg-[#A4262C]'
                }`}
                style={{ width: `${popupProgress}%` }}
              />
            </div>

            {/* Banner Header */}
            <div
              className={`px-5 py-4 flex items-center justify-between gap-3 border-b ${
                popupResult.alertLevel === 'green'
                  ? 'bg-[#DFF6DD] border-[#107C10]/20 text-[#0B5A0B]'
                  : popupResult.alertLevel === 'amber'
                    ? 'bg-[#FFF4CE] border-[#FFB900]/40 text-[#7A4B00]'
                    : 'bg-[#FDE7E9] border-[#A4262C]/20 text-[#A4262C]'
              }`}
            >
              <div className="flex items-center gap-3">
                {popupResult.alertLevel === 'green' && (
                  <CheckCircle2 className="h-7 w-7 shrink-0" />
                )}
                {popupResult.alertLevel === 'amber' && (
                  <AlertTriangle className="h-7 w-7 shrink-0" />
                )}
                {popupResult.alertLevel === 'red' && <XCircle className="h-7 w-7 shrink-0" />}
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider">
                    {popupResult.outcome === 'SUCCESS'
                      ? 'Attendance Recorded in Central Database'
                      : popupResult.outcome === 'CHECKOUT_SUCCESS'
                        ? 'Check-Out Recorded in Central Database'
                        : popupResult.outcome === 'DUPLICATE'
                          ? 'Already Checked In'
                          : popupResult.outcome === 'ALREADY_CHECKED_OUT'
                            ? 'Already Checked Out'
                            : 'RFID Verification Alert'}
                  </p>
                  <h3 className="font-heading text-base font-bold">{popupResult.message}</h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPopupResult(null);
                  setTimeout(() => inputRef.current?.focus(), 40);
                }}
                className="rounded-[4px] p-1 hover:bg-black/10 cursor-pointer"
                aria-label="Close pop-up"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Tap Details Body (Profile Photo, Name, ID Number, Year Level, and Real-Time Check-In/Out) */}
            <div className="p-6 space-y-5">
              {popupResult.student ? (
                <>
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                    <img
                      src={popupResult.student.profile_photo_url}
                      alt={popupResult.student.full_name}
                      className="h-28 w-28 rounded-[6px] object-cover border border-[#E5DAC3] shadow-xs shrink-0"
                    />
                    <div className="flex-1 w-full space-y-3 text-center sm:text-left">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5B5E]">
                          Name
                        </p>
                        <h4 className="mt-0.5 font-heading text-2xl font-bold text-[#2B1D1E]">
                          {popupResult.student.full_name}
                        </h4>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs text-left">
                        <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-3">
                          <span className="text-[#6B5B5E] block">ID Number</span>
                          <span className="font-mono text-sm font-bold text-[#2B1D1E]">
                            {popupResult.student.student_id}
                          </span>
                        </div>
                        <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-3">
                          <span className="text-[#6B5B5E] block">Year Level</span>
                          <span className="text-sm font-bold text-[#6E0D25]">
                            Year {popupResult.student.year_level}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Highlighted Real-Time Check-In / Check-Out Box */}
                  {(isCheckout ? popupResult.time_out : popupResult.time_in) && (
                    <div className="rounded-[4px] bg-[#FFF9DB] border border-[#F2D06B] p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-[#6E0D25] text-[#FEF5C7] flex items-center justify-center shrink-0">
                          <Clock className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E0D25]">
                            {isCheckout ? 'Real Time Checked Out' : 'Real Time Checked In'}
                          </p>
                          <p className="font-heading text-sm font-bold text-[#2B1D1E]">
                            {formatTimeDisplay(
                              (isCheckout ? popupResult.time_out : popupResult.time_in) || ''
                            )}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#107C10]">
                        <Database className="h-3.5 w-3.5" />
                        Saved to DB
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-4 text-xs text-[#4A383B]">
                  <p className="text-[#6B5B5E]">
                    This RFID card is not linked to any registered profile. Please visit the IT
                    Department desk to register your RFID ID card.
                  </p>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setPopupResult(null);
                    setTimeout(() => inputRef.current?.focus(), 40);
                  }}
                  className="rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Done — Next Tap
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
