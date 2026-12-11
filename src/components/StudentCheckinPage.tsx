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
import type { EventRecord, ScanOverrideMode, ScanResult } from '../types';
import { formatTimeDisplay } from '../utils/exports';
import { BrandCrest } from './BrandCrest';

interface StudentCheckinPageProps {
  onNavigateSao: () => void;
}

interface ScanCardItem {
  id: string;
  scan: ScanResult;
  fading?: boolean;
}

const FADE_START_MS = 4000;
const FADE_REMOVE_MS = 5500;

const MODE_OPTIONS: Array<{ label: string; value: ScanOverrideMode }> = [
  { label: 'Auto (Schedule)', value: 'auto' },
  { label: 'Check-In', value: 'checkin' },
  { label: 'Check-Out', value: 'checkout' },
];

export function StudentCheckinPage({ onNavigateSao }: StudentCheckinPageProps) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [rfidInput, setRfidInput] = useState('');
  const [focusLocked, setFocusLocked] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [overrideMode, setOverrideMode] = useState<ScanOverrideMode>('auto');

  const [scanStack, setScanStack] = useState<ScanCardItem[]>([]);
  const [nowTime, setNowTime] = useState(() =>
    new Date().toLocaleTimeString('en-PH', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const cardTimersRef = useRef<Map<string, { fadeTimer: number; removeTimer: number }>>(new Map());

  const clearCardTimers = useCallback((id?: string) => {
    if (id) {
      const entry = cardTimersRef.current.get(id);
      if (entry) {
        window.clearTimeout(entry.fadeTimer);
        window.clearTimeout(entry.removeTimer);
        cardTimersRef.current.delete(id);
      }
      return;
    }
    cardTimersRef.current.forEach(({ fadeTimer, removeTimer }) => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(removeTimer);
    });
    cardTimersRef.current.clear();
  }, []);

  useEffect(() => {
    return () => clearCardTimers();
  }, [clearCardTimers]);

  const scheduleCardFade = useCallback(
    (id: string) => {
      clearCardTimers(id);
      const fadeTimer = window.setTimeout(() => {
        setScanStack((prev) =>
          prev.map((item) => (item.id === id ? { ...item, fading: true } : item))
        );
      }, FADE_START_MS);
      const removeTimer = window.setTimeout(() => {
        cardTimersRef.current.delete(id);
        setScanStack((prev) => prev.filter((item) => item.id !== id));
      }, FADE_REMOVE_MS);
      cardTimersRef.current.set(id, { fadeTimer, removeTimer });
    },
    [clearCardTimers]
  );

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
    if (!focusLocked) return;
    const focusTimer = setInterval(() => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'SELECT' && activeTag !== 'INPUT') {
        inputRef.current?.focus();
      }
    }, 800);
    inputRef.current?.focus();
    return () => clearInterval(focusTimer);
  }, [focusLocked, selectedEventId]);

  const activeEvent = events.find((e) => e.event_id === selectedEventId) || events[0] || null;
  const activeScanMode =
    overrideMode === 'auto' ? activeEvent?.autoScanMode || 'checkin' : overrideMode;

  const pushScanToStack = useCallback(
    (result: ScanResult) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setScanStack((prev) => {
        const next = [{ id, scan: result, fading: false }, ...prev];
        if (next.length > 3) {
          next.slice(3).forEach((dropped) => clearCardTimers(dropped.id));
        }
        return next.slice(0, 3);
      });
      scheduleCardFade(id);
    },
    [clearCardTimers, scheduleCardFade]
  );

  const submitRfid = useCallback(
    async (uidRaw: string) => {
      const uid = uidRaw.trim();
      if (!uid || !activeEvent || submitting) return;
      setSubmitting(true);
      setRfidInput('');
      try {
        const res = await api.publicSmartScan(activeEvent.event_id, uid, overrideMode);
        pushScanToStack(res);
        await loadOngoingEvents();
      } catch {
        pushScanToStack({
          outcome: 'INVALID_REQUEST',
          alertLevel: 'red',
          message: 'Unable to reach central attendance database. Please try again.',
        });
      } finally {
        setSubmitting(false);
        if (focusLocked) {
          setTimeout(() => inputRef.current?.focus(), 40);
        }
      }
    },
    [activeEvent, submitting, overrideMode, loadOngoingEvents, pushScanToStack, focusLocked]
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
              Smart Tap Station
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-[#FEF5C7]">
            <Clock className="h-3.5 w-3.5" />
            {nowTime}
          </span>
          <div className="inline-flex rounded-[4px] bg-white/10 border border-white/20 p-0.5">
            {MODE_OPTIONS.map((opt) => {
              const selected = overrideMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setOverrideMode(opt.value);
                    setTimeout(() => inputRef.current?.focus(), 40);
                  }}
                  className={`rounded-[3px] px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    selected
                      ? 'bg-[#FEF5C7] text-[#6E0D25]'
                      : 'text-[#FEF5C7]/85 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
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
              Event Attendance Smart Tap
            </h1>
            <p className="text-xs sm:text-sm text-[#6B5B5E]">
              Tap your RFID ID card below to log Time In or Time Out automatically in the central
              database.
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
                No Ongoing Event Open for Attendance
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
              {/* Active Schedule Mode Status Banner */}
              <div
                className={`rounded-[6px] border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
                  activeScanMode === 'checkout'
                    ? 'bg-[#EFF6FF] border-[#3B82F6]/40 text-[#1E3A8A]'
                    : 'bg-[#DFF6DD] border-[#107C10]/30 text-[#0B5A0B]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      activeScanMode === 'checkout' ? 'bg-[#2563EB]' : 'bg-[#107C10]'
                    }`}
                  />
                  <span>
                    {overrideMode === 'auto'
                      ? activeScanMode === 'checkout'
                        ? `AUTO: CHECK-OUT MODE${
                            activeEvent.checkoutWindowStart
                              ? ` — Checkout window opened at ${activeEvent.checkoutWindowStart}`
                              : ''
                          }`
                        : `AUTO: CHECK-IN MODE${
                            activeEvent.checkoutWindowStart
                              ? ` — Checkout opens at ${activeEvent.checkoutWindowStart}`
                              : ''
                          }`
                      : activeScanMode === 'checkout'
                        ? 'MANUAL OVERRIDE: CHECK-OUT MODE'
                        : 'MANUAL OVERRIDE: CHECK-IN MODE'}
                  </span>
                </div>
                <span className="text-[11px] font-semibold opacity-80">
                  {activeEvent.start_time.slice(0, 5)} – {activeEvent.end_time.slice(0, 5)}
                </span>
              </div>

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
                    {submitting ? 'Logging...' : 'Tap In / Out'}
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

      {/* Side-Docked Continuous Student ID Scan Stack */}
      {scanStack.length > 0 && (
        <div
          className="fixed bottom-5 right-5 z-50 w-[370px] sm:w-[440px] pointer-events-none"
          aria-live="polite"
        >
          <div className="relative h-[265px] sm:h-[275px]">
            {scanStack.map((item, index) => {
              const { id, scan, fading } = item;
              const isFront = index === 0;
              const translateX = index * -82;
              const scale = 1 - index * 0.04;
              const baseOpacity = isFront ? 1 : Math.max(0.75, 1 - index * 0.14);
              const opacity = fading ? 0 : baseOpacity;
              const zIndex = 40 - index * 10;

              const isTimeOutAction =
                scan.action === 'CHECKED_OUT' || scan.outcome === 'CHECKOUT_SUCCESS';
              const isTimeInAction =
                scan.action === 'CHECKED_IN' || scan.outcome === 'SUCCESS';

              const statusBadgeClass = isTimeOutAction
                ? 'bg-[#DBEAFE] text-[#1E3A8A] border-[#3B82F6]/40'
                : isTimeInAction
                  ? 'bg-[#DFF6DD] text-[#0B5A0B] border-[#107C10]/30'
                  : scan.alertLevel === 'amber'
                    ? 'bg-[#FFF4CE] text-[#7A4B00] border-[#FFB900]/50'
                    : 'bg-[#FDE7E9] text-[#A4262C] border-[#A4262C]/30';

              const statusLabel = isTimeInAction
                ? 'Time In'
                : isTimeOutAction
                  ? 'Time Out'
                  : scan.outcome === 'DUPLICATE'
                    ? 'Cooldown Active'
                    : scan.outcome === 'ALREADY_COMPLETED'
                      ? 'Completed'
                      : scan.outcome === 'ALREADY_CHECKED_OUT'
                        ? 'Already Out'
                        : 'Alert';

              const displayTime = isTimeOutAction ? scan.time_out : scan.time_in;

              return (
                <div
                  key={id}
                  style={{
                    transform: `translateX(${translateX}px) scale(${scale})`,
                    opacity,
                    zIndex,
                    transformOrigin: 'bottom right',
                    transition: 'transform 300ms ease-out, opacity 1500ms ease-out',
                  }}
                  className={`pointer-events-auto absolute bottom-0 right-0 w-full ${
                    !isFront ? 'cursor-pointer hover:brightness-98' : ''
                  }`}
                  onClick={() => {
                    if (!isFront) {
                      scheduleCardFade(id);
                      setScanStack((prev) => {
                        const target = prev.find((s) => s.id === id);
                        if (!target) return prev;
                        return [{ ...target, fading: false }, ...prev.filter((s) => s.id !== id)];
                      });
                    }
                  }}
                >
                  <div
                    className={`overflow-hidden rounded-[10px] bg-[#FFFDF8] border border-[#D9CCA9] shadow-[0_14px_34px_rgba(43,29,30,0.22)] ${
                      isFront ? 'scan-card-slide-up' : ''
                    }`}
                  >
                    {/* Student ID Header Band */}
                    <div className="bg-[#6E0D25] border-b-2 border-[#D4AF37] px-4 py-2.5 flex items-center justify-between gap-2 text-[#FEF5C7]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#D4AF37] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-[#FEF5C7]/90 truncate">
                            SSC-R Manila • Student ID
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusBadgeClass}`}
                        >
                          {scan.alertLevel === 'green' && (
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                          )}
                          {scan.alertLevel === 'amber' && (
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                          )}
                          {scan.alertLevel === 'red' && <XCircle className="h-3 w-3 shrink-0" />}
                          {statusLabel}
                        </span>

                        {isFront && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              clearCardTimers();
                              setScanStack([]);
                              setTimeout(() => inputRef.current?.focus(), 40);
                            }}
                            className="rounded-[4px] p-0.5 text-[#FEF5C7]/85 hover:text-white hover:bg-white/15 cursor-pointer"
                            aria-label="Close pop-up"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Student ID Card Body */}
                    {scan.student ? (
                      <div className="p-4 sm:p-5 bg-gradient-to-br from-[#FFFDF8] via-[#FFFDF8] to-[#F9F2E1]">
                        <div className="flex items-stretch gap-4">
                          {/* Left ID Portrait Column (stays visible when slid sideways) */}
                          <div className="flex flex-col items-center shrink-0">
                            <img
                              src={scan.student.profile_photo_url}
                              alt={scan.student.full_name}
                              className="h-28 w-24 rounded-[6px] object-cover border-2 border-[#D4AF37] bg-[#F5ECD8] shadow-sm"
                            />
                            <span className="mt-1.5 rounded-[3px] bg-[#6E0D25]/8 border border-[#6E0D25]/20 px-2 py-0.5 font-mono text-[11px] font-bold text-[#6E0D25]">
                              {scan.student.student_id}
                            </span>
                          </div>

                          {/* Right ID Details Column */}
                          <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B5B5E]">
                                Student Name
                              </p>
                              <h4 className="font-heading text-lg font-extrabold text-[#2B1D1E] leading-snug line-clamp-2">
                                {scan.student.full_name}
                              </h4>

                              {/* Highlighted Program & Year Badge */}
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center rounded-[4px] bg-[#6E0D25] px-2.5 py-1 text-xs font-bold tracking-wide text-[#FEF5C7] shadow-xs">
                                  {scan.student.course || 'SSCR'}
                                </span>
                                <span className="inline-flex items-center rounded-[4px] bg-[#F5ECD8] border border-[#D4C3A3] px-2 py-1 text-[11px] font-bold text-[#2B1D1E]">
                                  Year {scan.student.year_level}
                                </span>
                              </div>
                            </div>

                            {/* Highlighted Real-Time In / Out Stamp or Alert */}
                            {scan.alertLevel === 'green' && displayTime ? (
                              <div
                                className={`rounded-[6px] border-2 px-3 py-2 flex items-center justify-between gap-2 shadow-xs ${
                                  isTimeOutAction
                                    ? 'bg-[#EFF6FF] border-[#3B82F6]/50'
                                    : 'bg-[#FFF9DB] border-[#D4AF37]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p
                                    className={`text-[9px] font-bold uppercase tracking-widest ${
                                      isTimeOutAction ? 'text-[#1E3A8A]' : 'text-[#6E0D25]'
                                    }`}
                                  >
                                    {isTimeOutAction ? 'Time Out' : 'Time In'}
                                  </p>
                                  <p className="font-heading text-sm sm:text-base font-extrabold text-[#2B1D1E] truncate">
                                    {formatTimeDisplay(displayTime)}
                                  </p>
                                  {isTimeOutAction && scan.time_in && (
                                    <p className="text-[10px] font-medium text-[#4A383B] truncate">
                                      In: {formatTimeDisplay(scan.time_in)}
                                    </p>
                                  )}
                                </div>
                                <div className="flex flex-col items-end shrink-0">
                                  <Clock
                                    className={`h-4 w-4 ${
                                      isTimeOutAction ? 'text-[#1E3A8A]' : 'text-[#6E0D25]'
                                    }`}
                                  />
                                  <span
                                    className={`inline-flex items-center gap-0.5 text-[9px] font-bold mt-0.5 ${
                                      isTimeOutAction ? 'text-[#1E3A8A]' : 'text-[#107C10]'
                                    }`}
                                  >
                                    <Database className="h-2.5 w-2.5" />
                                    Saved
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="rounded-[6px] bg-[#FFF4CE] border border-[#FFB900]/50 px-3 py-2 text-[11px] font-semibold text-[#7A4B00]">
                                <p>{scan.message}</p>
                                {scan.time_in && (
                                  <p className="text-[10px] font-medium text-[#6B5B5E] mt-0.5">
                                    In: {formatTimeDisplay(scan.time_in)}
                                    {scan.time_out ? ` • Out: ${formatTimeDisplay(scan.time_out)}` : ''}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-5 flex items-start gap-3.5 bg-[#FFFDF8]">
                        <div className="h-12 w-12 rounded-[6px] bg-[#FDE7E9] border border-[#A4262C]/30 flex items-center justify-center shrink-0">
                          <XCircle className="h-6 w-6 text-[#A4262C]" />
                        </div>
                        <div className="text-xs text-[#4A383B]">
                          <p className="font-heading text-sm font-bold text-[#2B1D1E]">
                            {scan.message}
                          </p>
                          <p className="text-[11px] text-[#6B5B5E] mt-1.5 leading-relaxed">
                            Unregistered RFID card. Please visit the Student Affairs Office (SAO)
                            desk for RFID UID assignment.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
