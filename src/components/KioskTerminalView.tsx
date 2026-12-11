import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  FolderOpen,
  Keyboard,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  Radio,
  RefreshCw,
  Usb,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { AttendanceLog, EventRecord, ScanMode, ScanOverrideMode, ScanResult } from '../types';
import { formatTimeDisplay } from '../utils/exports';

interface KioskTerminalViewProps {
  events: EventRecord[];
  selectedEventId: number | null;
  onSelectEvent: (eventId: number) => void;
  onRefreshEvents: () => void;
  globalSearch?: string;
}

interface ScanCardItem {
  id: string;
  scan: ScanResult;
  fading?: boolean;
}

const FADE_START_MS = 4000;
const FADE_REMOVE_MS = 5500;

function playBeep(type: 'green' | 'amber' | 'red') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'green') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } else if (type === 'amber') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    }
  } catch {
    // Audio playback may be blocked prior to user gesture
  }
}

export function KioskTerminalView({
  events,
  selectedEventId,
  onSelectEvent,
  onRefreshEvents,
  globalSearch = '',
}: KioskTerminalViewProps) {
  const activeEvent =
    events.find((e) => e.event_id === selectedEventId) ||
    events.find((e) => e.status === 'Ongoing') ||
    events[0] ||
    null;

  const [rfidInput, setRfidInput] = useState('');
  const [overrideMode, setOverrideMode] = useState<ScanOverrideMode>('auto');
  const [serverAutoMode, setServerAutoMode] = useState<ScanMode>('checkin');
  const [checkoutWindowStart, setCheckoutWindowStart] = useState<string | null>(null);
  const [focusLocked, setFocusLocked] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [kioskFullscreen, setKioskFullscreen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serialStatus, setSerialStatus] = useState<string | null>(null);

  const [totalAttendees, setTotalAttendees] = useState(0);
  const [activeStudentsTotal, setActiveStudentsTotal] = useState(0);
  const [recentLogs, setRecentLogs] = useState<AttendanceLog[]>([]);
  const [selectedLogId, setSelectedLogId] = useState<number | null>(null);
  const [scanStack, setScanStack] = useState<ScanCardItem[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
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

  const loadLiveState = useCallback(async (eventId: number) => {
    try {
      const data = await api.getKioskLive(eventId);
      setTotalAttendees(data.totalAttendees);
      setActiveStudentsTotal(data.activeStudentsTotal);
      setRecentLogs(data.recentLogs);
      if (data.autoScanMode) setServerAutoMode(data.autoScanMode);
      setCheckoutWindowStart(data.checkoutWindowStart ?? null);
    } catch {
      // Ignore transient refresh failure
    }
  }, []);

  useEffect(() => {
    if (!activeEvent) return;
    loadLiveState(activeEvent.event_id);
    const timer = setInterval(() => loadLiveState(activeEvent.event_id), 6000);
    return () => clearInterval(timer);
  }, [activeEvent?.event_id, loadLiveState]);

  useEffect(() => {
    if (!focusLocked) return;
    const focusInput = () => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'SELECT' && activeTag !== 'INPUT') {
        inputRef.current?.focus();
      }
    };
    focusInput();
    const interval = setInterval(focusInput, 900);
    return () => clearInterval(interval);
  }, [focusLocked, activeEvent?.event_id]);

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

  const activeScanMode: ScanMode = overrideMode === 'auto' ? serverAutoMode : overrideMode;

  const processRfidUid = useCallback(
    async (uidRaw: string) => {
      const uid = uidRaw.trim();
      if (!uid || !activeEvent || submitting) return;
      setSubmitting(true);
      setRfidInput('');
      setSelectedLogId(null);
      try {
        const result = await api.scanRfid(activeEvent.event_id, uid, overrideMode);
        pushScanToStack(result);
        if (soundEnabled) playBeep(result.alertLevel);
        if (result.totalAttendees !== undefined) {
          setTotalAttendees(result.totalAttendees);
        }
        await loadLiveState(activeEvent.event_id);
        onRefreshEvents();
      } catch {
        pushScanToStack({
          outcome: 'INVALID_REQUEST',
          alertLevel: 'red',
          message: 'Network or server error while verifying RFID card.',
        });
      } finally {
        setSubmitting(false);
        if (focusLocked) {
          setTimeout(() => inputRef.current?.focus(), 40);
        }
      }
    },
    [
      activeEvent,
      submitting,
      overrideMode,
      soundEnabled,
      loadLiveState,
      onRefreshEvents,
      focusLocked,
      pushScanToStack,
    ]
  );

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    processRfidUid(rfidInput);
  }

  async function handleConnectSerialReader() {
    const nav = navigator as Navigator & {
      serial?: {
        requestPort: () => Promise<{
          open: (opts: { baudRate: number }) => Promise<void>;
          readable: ReadableStream<Uint8Array>;
        }>;
      };
    };

    if (!nav.serial) {
      setSerialStatus(
        'Web Serial API is unavailable in this browser. Standard USB keyboard-wedge RFID input is active.'
      );
      return;
    }

    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate: 9600 });
      setSerialStatus('Serial RFID reader connected (9600 baud). Waiting for card taps...');
      const decoder = new TextDecoderStream();
      port.readable.pipeTo(decoder.writable as unknown as WritableStream<Uint8Array>);
      const reader = decoder.readable.getReader();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split(/[\r\n]+/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (line.trim()) {
            await processRfidUid(line.trim());
          }
        }
      }
    } catch (err) {
      setSerialStatus(err instanceof Error ? err.message : 'Serial port connection cancelled.');
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setKioskFullscreen(true);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      setKioskFullscreen(false);
    }
  }

  const filteredLogs = globalSearch.trim()
    ? recentLogs.filter((l) =>
        `${l.full_name} ${l.student_id} ${l.rfid_uid} ${l.course}`
          .toLowerCase()
          .includes(globalSearch.trim().toLowerCase())
      )
    : recentLogs;

  const selectedLog = filteredLogs.find((l) => l.log_id === selectedLogId) || null;

  return (
    <div
      ref={containerRef}
      className={`flex-1 flex flex-col min-h-0 ${kioskFullscreen ? 'bg-[#FBF7EE]' : ''}`}
    >
      {/* Outlook Command Ribbon */}
      <div className="bg-[#FFFDF8] border-b border-[#E5DAC3] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.focus()}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
          >
            <Radio className="h-3.5 w-3.5" />
            Ready Scanner
          </button>

          <div className="h-5 w-px bg-[#E5DAC3] mx-1 hidden sm:block" />

          <button
            type="button"
            onClick={() => activeEvent && loadLiveState(activeEvent.event_id)}
            className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#F5ECD8] px-2.5 py-1.5 text-xs font-medium text-[#4A383B] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#6E0D25]" />
            Sync Feed
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#F5ECD8] px-2.5 py-1.5 text-xs font-medium text-[#4A383B] cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-[#107C10]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#6B5B5E]" />
            )}
            {soundEnabled ? 'Audio On' : 'Muted'}
          </button>

          <button
            type="button"
            onClick={handleConnectSerialReader}
            className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#F5ECD8] px-2.5 py-1.5 text-xs font-medium text-[#4A383B] cursor-pointer"
          >
            <Usb className="h-3.5 w-3.5 text-[#6E0D25]" />
            Serial Reader
          </button>

          <div
            className="inline-flex rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] p-0.5"
            role="group"
            aria-label="Scan mode selector"
          >
            {(
              [
                { label: 'Auto (Schedule)', value: 'auto' },
                { label: 'Check-In', value: 'checkin' },
                { label: 'Check-Out', value: 'checkout' },
              ] as Array<{ label: string; value: ScanOverrideMode }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setOverrideMode(opt.value);
                  setTimeout(() => inputRef.current?.focus(), 40);
                }}
                className={`rounded-[3px] px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  overrideMode === opt.value
                    ? 'bg-[#6E0D25] text-white'
                    : 'text-[#4A383B] hover:text-[#6E0D25]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#F5ECD8] px-2.5 py-1.5 text-xs font-medium text-[#4A383B] cursor-pointer"
          >
            {kioskFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            {kioskFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#FFF9DB] px-2.5 py-1 font-semibold text-[#6E0D25]">
            <Users className="h-3.5 w-3.5" />
            {totalAttendees} / {activeStudentsTotal} Checked In
          </span>
        </div>
      </div>

      {serialStatus && (
        <div className="bg-[#FFF9DB] border-b border-[#FEF5C7] px-4 py-2 text-xs text-[#6E0D25] font-medium">
          {serialStatus}
        </div>
      )}

      {/* Outlook 3-Pane Split Body */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Pane 1: Outlook Folder Pane (Event Folders & Quick Simulation) */}
        <aside className="lg:col-span-3 xl:col-span-2 bg-[#FBF7EE] border-b lg:border-b-0 lg:border-r border-[#E5DAC3] p-3 space-y-5 overflow-y-auto">
          <div>
            <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#6B5B5E] mb-1.5">
              Event Check-In Folders
            </p>
            <div className="space-y-0.5">
              {events.map((ev) => {
                const selected = activeEvent?.event_id === ev.event_id;
                return (
                  <button
                    key={ev.event_id}
                    type="button"
                    onClick={() => {
                      setSelectedLogId(null);
                      onSelectEvent(ev.event_id);
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-[4px] px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                      selected
                        ? 'bg-[#FEF5C7] text-[#2B1D1E] font-semibold'
                        : 'text-[#4A383B] hover:bg-[#E5DAC3]/70 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderOpen
                        className={`h-3.5 w-3.5 shrink-0 ${
                          ev.status === 'Ongoing'
                            ? 'text-[#107C10]'
                            : ev.status === 'Upcoming'
                              ? 'text-[#6E0D25]'
                              : 'text-[#6B5B5E]'
                        }`}
                      />
                      <span className="truncate">{ev.event_name}</span>
                    </div>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        selected ? 'text-[#6E0D25]' : 'text-[#6B5B5E]'
                      }`}
                    >
                      {ev.attendee_count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#E5DAC3] pt-4">
            <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#6B5B5E] mb-2">
              Simulate RFID Taps
            </p>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => processRfidUid('0482910103')}
                className="w-full text-left rounded-[4px] border border-[#E5DAC3] bg-[#FFFDF8] hover:border-[#107C10] px-2.5 py-1.5 text-[11px] font-medium text-[#2B1D1E] cursor-pointer"
              >
                <span className="block font-semibold text-[#107C10]">Valid Tap (BSIT 4)</span>
                <span className="font-mono text-[#6B5B5E]">0482910103 • Rapay</span>
              </button>
              <button
                type="button"
                onClick={() => processRfidUid('0482910104')}
                className="w-full text-left rounded-[4px] border border-[#E5DAC3] bg-[#FFFDF8] hover:border-[#107C10] px-2.5 py-1.5 text-[11px] font-medium text-[#2B1D1E] cursor-pointer"
              >
                <span className="block font-semibold text-[#107C10]">Valid Tap (BSIT 4)</span>
                <span className="font-mono text-[#6B5B5E]">0482910104 • Tulabing</span>
              </button>
              <button
                type="button"
                onClick={() => processRfidUid('0482910101')}
                className="w-full text-left rounded-[4px] border border-[#E5DAC3] bg-[#FFFDF8] hover:border-[#D83B01] px-2.5 py-1.5 text-[11px] font-medium text-[#2B1D1E] cursor-pointer"
              >
                <span className="block font-semibold text-[#C15800]">Duplicate Tap Test</span>
                <span className="font-mono text-[#6B5B5E]">0482910101 • Espiritu</span>
              </button>
              <button
                type="button"
                onClick={() => processRfidUid('9999999999')}
                className="w-full text-left rounded-[4px] border border-[#E5DAC3] bg-[#FFFDF8] hover:border-[#A4262C] px-2.5 py-1.5 text-[11px] font-medium text-[#2B1D1E] cursor-pointer"
              >
                <span className="block font-semibold text-[#A4262C]">Unregistered Card</span>
                <span className="font-mono text-[#6B5B5E]">9999999999 • Unknown</span>
              </button>
              <button
                type="button"
                onClick={() => processRfidUid('0482910305')}
                className="w-full text-left rounded-[4px] border border-[#E5DAC3] bg-[#FFFDF8] hover:border-[#A4262C] px-2.5 py-1.5 text-[11px] font-medium text-[#2B1D1E] cursor-pointer"
              >
                <span className="block font-semibold text-[#A4262C]">Inactive Record</span>
                <span className="font-mono text-[#6B5B5E]">0482910305 • Dizon</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Pane 2: Outlook Message-List Style Recent Check-Ins */}
        <section className="lg:col-span-4 xl:col-span-4 bg-[#FFFDF8] border-b lg:border-b-0 lg:border-r border-[#E5DAC3] flex flex-col min-h-[320px] max-h-[calc(100vh-105px)]">
          <div className="px-4 py-3 border-b border-[#E5DAC3] flex items-center justify-between">
            <div>
              <h2 className="font-heading text-sm font-bold text-[#2B1D1E]">
                Check-In Inbox
              </h2>
              <p className="text-[11px] text-[#6B5B5E] truncate max-w-[230px]">
                {activeEvent ? activeEvent.event_name : 'No event selected'}
              </p>
            </div>
            <span className="rounded-full bg-[#FFF9DB] px-2 py-0.5 text-[11px] font-bold text-[#6E0D25]">
              {filteredLogs.length} Recent
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E5DAC3]">
            {filteredLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B5B5E]">
                No RFID check-ins recorded yet for this event.
              </div>
            ) : (
              filteredLogs.map((log) => {
                const isSelected = selectedLogId === log.log_id;
                return (
                  <button
                    key={log.log_id}
                    type="button"
                    onClick={() => {
                      setSelectedLogId(log.log_id);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition cursor-pointer relative ${
                      isSelected ? 'bg-[#FEF5C7]/65' : 'hover:bg-[#F5ECD8]'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#6E0D25]" />
                    )}
                    <img
                      src={log.profile_photo_url}
                      alt={log.full_name}
                      className="h-9 w-9 rounded-full object-cover border border-[#E5DAC3] shrink-0 mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[13px] font-semibold text-[#2B1D1E] truncate">
                          {log.full_name}
                        </p>
                      </div>
                      <p className="text-xs text-[#4A383B] truncate">
                        {log.course} • Year {log.year_level} • ID: {log.student_id}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#DFF6DD] border border-[#107C10]/30 px-2 py-0.5 text-[11px] font-bold text-[#0B5A0B]">
                          <LogIn className="h-3 w-3" />
                          In: {formatTimeDisplay(log.time_in).split(',').pop()?.trim()}
                        </span>
                        {log.time_out ? (
                          <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#FEF5C7] border border-[#6E0D25]/30 px-2 py-0.5 text-[11px] font-bold text-[#6E0D25]">
                            <LogOut className="h-3 w-3" />
                            Out: {formatTimeDisplay(log.time_out).split(',').pop()?.trim()}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#F5ECD8] px-2 py-0.5 text-[10px] font-semibold text-[#6B5B5E]">
                            Out: —
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Pane 3: Outlook Reading Pane — RFID Receiver & Anti-Proxy Verification */}
        <section className="lg:col-span-5 xl:col-span-6 bg-[#FBF7EE] p-4 sm:p-6 overflow-y-auto space-y-4">
          {/* Active Event Header & RFID Input Card */}
          <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-[0_1px_4px_rgba(0,0,0,0.04)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-[3px] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      activeEvent?.status === 'Ongoing'
                        ? 'bg-[#DFF6DD] text-[#107C10]'
                        : activeEvent?.status === 'Upcoming'
                          ? 'bg-[#FFF4CE] text-[#8A6D3B]'
                          : 'bg-[#F5ECD8] text-[#6B5B5E]'
                    }`}
                  >
                    {activeEvent?.status || 'N/A'}
                  </span>
                  <span className="text-xs text-[#6B5B5E]">
                    {activeEvent?.venue} • {activeEvent?.event_date}
                  </span>
                </div>
                <h2 className="mt-1 font-heading text-base font-bold text-[#2B1D1E]">
                  {activeEvent?.event_name || 'Select an Event'}
                </h2>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4A383B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={focusLocked}
                  onChange={(e) => setFocusLocked(e.target.checked)}
                  className="rounded border-[#D4C3A3] text-[#6E0D25] focus:ring-[#6E0D25]"
                />
                Auto-Lock Scanner Focus
              </label>
            </div>

            <div
              className={`mb-3 rounded-[4px] border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
                activeScanMode === 'checkout'
                  ? 'bg-[#EFF6FF] border-[#3B82F6]/40 text-[#1E3A8A]'
                  : 'bg-[#DFF6DD] border-[#107C10]/30 text-[#0B5A0B]'
              }`}
            >
              <span>
                {overrideMode === 'auto'
                  ? activeScanMode === 'checkout'
                    ? `AUTO: CHECK-OUT MODE${
                        checkoutWindowStart
                          ? ` — Checkout window opened at ${checkoutWindowStart}`
                          : ''
                      }`
                    : `AUTO: CHECK-IN MODE${
                        checkoutWindowStart ? ` — Checkout opens at ${checkoutWindowStart}` : ''
                      }`
                  : activeScanMode === 'checkout'
                    ? 'MANUAL OVERRIDE: CHECK-OUT MODE'
                    : 'MANUAL OVERRIDE: CHECK-IN MODE'}
              </span>
              {activeEvent && (
                <span className="text-[11px] font-semibold opacity-80">
                  {activeEvent.start_time.slice(0, 5)} – {activeEvent.end_time.slice(0, 5)}
                </span>
              )}
            </div>

            <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Keyboard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E0D25]" />
                <input
                  ref={inputRef}
                  type="text"
                  value={rfidInput}
                  onChange={(e) => setRfidInput(e.target.value)}
                  placeholder="Tap RFID Student ID or enter UID + Enter..."
                  className="w-full rounded-[4px] border border-[#D4C3A3] focus:border-[#6E0D25] bg-[#FFFDF8] pl-9 pr-3 py-2.5 font-mono text-sm font-semibold text-[#2B1D1E] focus:outline-none focus:ring-1 focus:ring-[#6E0D25]"
                  autoComplete="off"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || !rfidInput.trim() || !activeEvent}
                className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] disabled:opacity-50 px-5 py-2.5 text-xs font-semibold text-white transition cursor-pointer"
              >
                <CreditCard className="h-4 w-4" />
                {submitting ? 'Verifying...' : 'Smart Tap Verify'}
              </button>
            </form>
          </div>

          {/* Reading Pane Result Area */}
          {selectedLog ? (
            /* Viewing a Selected Check-In Record from Inbox */
            <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-[0_1px_4px_rgba(0,0,0,0.04)] p-6">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E0D25]">
                Verified Check-In Record
              </p>
              <div className="mt-4 flex flex-col sm:flex-row items-center sm:items-start gap-5">
                <img
                  src={selectedLog.profile_photo_url}
                  alt={selectedLog.full_name}
                  className="h-28 w-28 rounded-[6px] object-cover border border-[#E5DAC3]"
                />
                <div className="flex-1 space-y-3 text-center sm:text-left">
                  <div>
                    <h3 className="font-heading text-lg font-bold text-[#2B1D1E]">
                      {selectedLog.full_name}
                    </h3>
                    <p className="text-xs text-[#4A383B] mt-0.5">
                      {selectedLog.course} • Year {selectedLog.year_level} • {selectedLog.gender} •{' '}
                      <span className="font-mono font-semibold">ID: {selectedLog.student_id}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="rounded-[5px] bg-[#DFF6DD] border border-[#107C10]/30 p-3 flex items-center gap-3 text-left">
                      <div className="h-9 w-9 rounded-full bg-[#107C10] text-white flex items-center justify-center shrink-0">
                        <LogIn className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B5A0B]">
                          Time In
                        </p>
                        <p className="font-heading text-sm font-bold text-[#0B5A0B]">
                          {formatTimeDisplay(selectedLog.time_in)}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`rounded-[5px] border p-3 flex items-center gap-3 text-left ${
                        selectedLog.time_out
                          ? 'bg-[#FEF5C7] border-[#6E0D25]/30'
                          : 'bg-[#F5ECD8]/60 border-[#E5DAC3]'
                      }`}
                    >
                      <div
                        className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                          selectedLog.time_out
                            ? 'bg-[#6E0D25] text-[#FEF5C7]'
                            : 'bg-[#E5DAC3] text-[#6B5B5E]'
                        }`}
                      >
                        {selectedLog.time_out ? (
                          <LogOut className="h-4 w-4" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            selectedLog.time_out ? 'text-[#6E0D25]' : 'text-[#6B5B5E]'
                          }`}
                        >
                          Time Out
                        </p>
                        <p
                          className={`font-heading text-sm font-bold ${
                            selectedLog.time_out ? 'text-[#6E0D25]' : 'text-[#6B5B5E]'
                          }`}
                        >
                          {selectedLog.time_out
                            ? formatTimeDisplay(selectedLog.time_out)
                            : 'Not checked out yet'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] p-12 text-center">
              <div className="mx-auto h-14 w-14 rounded-full bg-[#FFF9DB] text-[#6E0D25] flex items-center justify-center mb-3 rfid-pulse">
                <Radio className="h-7 w-7" />
              </div>
              <h3 className="font-heading text-base font-bold text-[#2B1D1E]">
                Waiting for Student ID Tap
              </h3>
              <p className="mt-1.5 text-xs text-[#6B5B5E] max-w-md mx-auto leading-relaxed">
                Tap an RFID-enabled Student ID card on the reader, or select a check-in from the
                Inbox list on the left to inspect its verification details.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Side-Docked Continuous Student ID Scan Stack */}
      {scanStack.length > 0 && (
        <div
          className="fixed bottom-5 right-5 z-40 w-[370px] sm:w-[440px] pointer-events-none"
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
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#FEF5C7]/90 truncate">
                          SSC-R Manila • Student ID
                        </p>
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
                            }}
                            title="Dismiss"
                            className="rounded-[4px] p-0.5 text-[#FEF5C7]/85 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Student Details */}
                    {scan.student ? (
                      <div className="p-4 sm:p-5 bg-gradient-to-br from-[#FFFDF8] via-[#FFFDF8] to-[#F9F2E1]">
                        <div className="flex items-stretch gap-4">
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

                          <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B5B5E]">
                                Student Name
                              </p>
                              <h4 className="font-heading text-lg font-extrabold text-[#2B1D1E] leading-snug line-clamp-2">
                                {scan.student.full_name}
                              </h4>

                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center rounded-[4px] bg-[#6E0D25] px-2.5 py-1 text-xs font-bold tracking-wide text-[#FEF5C7] shadow-xs">
                                  {scan.student.course || 'SSCR'}
                                </span>
                                <span className="inline-flex items-center rounded-[4px] bg-[#F5ECD8] border border-[#D4C3A3] px-2 py-1 text-[11px] font-bold text-[#2B1D1E]">
                                  Year {scan.student.year_level}
                                </span>
                              </div>
                            </div>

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
                                <Clock
                                  className={`h-4 w-4 shrink-0 ${
                                    isTimeOutAction ? 'text-[#1E3A8A]' : 'text-[#6E0D25]'
                                  }`}
                                />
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
                            Unregistered RFID card. Direct student to SAO Department.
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
