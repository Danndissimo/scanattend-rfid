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
  ShieldAlert,
  Usb,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { AttendanceLog, EventRecord, ScanResult } from '../types';
import { formatTimeDisplay } from '../utils/exports';

interface KioskTerminalViewProps {
  events: EventRecord[];
  selectedEventId: number | null;
  onSelectEvent: (eventId: number) => void;
  onRefreshEvents: () => void;
  globalSearch?: string;
}

const CARD_DISPLAY_MS = 4500;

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
  const [kioskMode, setKioskMode] = useState<'checkin' | 'checkout'>('checkin');
  const [focusLocked, setFocusLocked] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [kioskFullscreen, setKioskFullscreen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serialStatus, setSerialStatus] = useState<string | null>(null);

  const [totalAttendees, setTotalAttendees] = useState(0);
  const [activeStudentsTotal, setActiveStudentsTotal] = useState(0);
  const [recentLogs, setRecentLogs] = useState<AttendanceLog[]>([]);
  const [selectedLogId, setSelectedLogId] = useState<number | null>(null);
  const [lastScan, setLastScan] = useState<ScanResult | null>(null);
  const [progressPct, setProgressPct] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadLiveState = useCallback(async (eventId: number) => {
    try {
      const data = await api.getKioskLive(eventId);
      setTotalAttendees(data.totalAttendees);
      setActiveStudentsTotal(data.activeStudentsTotal);
      setRecentLogs(data.recentLogs);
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

  useEffect(() => {
    if (!lastScan) {
      setProgressPct(0);
      return;
    }
    const startedAt = Date.now();
    setProgressPct(100);
    const tick = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, 100 - (elapsed / CARD_DISPLAY_MS) * 100);
      setProgressPct(remaining);
      if (remaining <= 0) {
        clearInterval(tick);
        setLastScan(null);
      }
    }, 60);
    return () => clearInterval(tick);
  }, [lastScan]);

  const processRfidUid = useCallback(
    async (uidRaw: string) => {
      const uid = uidRaw.trim();
      if (!uid || !activeEvent || submitting) return;
      setSubmitting(true);
      setRfidInput('');
      setSelectedLogId(null);
      try {
        const result =
          kioskMode === 'checkout'
            ? await api.checkoutRfid(activeEvent.event_id, uid)
            : await api.scanRfid(activeEvent.event_id, uid);
        setLastScan(result);
        if (soundEnabled) playBeep(result.alertLevel);
        if (result.totalAttendees !== undefined) {
          setTotalAttendees(result.totalAttendees);
        }
        await loadLiveState(activeEvent.event_id);
        onRefreshEvents();
      } catch {
        setLastScan({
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
    [activeEvent, submitting, kioskMode, soundEnabled, loadLiveState, onRefreshEvents, focusLocked]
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

          <div className="inline-flex rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] p-0.5">
            <button
              type="button"
              onClick={() => setKioskMode('checkin')}
              className={`rounded-[3px] px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                kioskMode === 'checkin'
                  ? 'bg-[#6E0D25] text-white'
                  : 'text-[#4A383B] hover:text-[#6E0D25]'
              }`}
            >
              Check-In
            </button>
            <button
              type="button"
              onClick={() => setKioskMode('checkout')}
              className={`rounded-[3px] px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                kioskMode === 'checkout'
                  ? 'bg-[#6E0D25] text-white'
                  : 'text-[#4A383B] hover:text-[#6E0D25]'
              }`}
            >
              Check-Out
            </button>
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
                      setLastScan(null);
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
                      setLastScan(null);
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
                {submitting
                  ? 'Verifying...'
                  : kioskMode === 'checkout'
                    ? 'Verify Check-Out'
                    : 'Verify Check-In'}
              </button>
            </form>
          </div>

          {/* Reading Pane Result Area */}
          {lastScan ? (
            <div className="relative overflow-hidden rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
              {/* Countdown Strip */}
              <div className="h-1 bg-[#E5DAC3]">
                <div
                  className={`h-full transition-all duration-75 ${
                    lastScan.alertLevel === 'green'
                      ? 'bg-[#107C10]'
                      : lastScan.alertLevel === 'amber'
                        ? 'bg-[#D83B01]'
                        : 'bg-[#A4262C]'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Fluent Status Banner */}
              <div
                className={`px-5 py-3.5 border-b flex items-center gap-3 ${
                  lastScan.alertLevel === 'green'
                    ? 'bg-[#DFF6DD] border-[#107C10]/20 text-[#0B5A0B]'
                    : lastScan.alertLevel === 'amber'
                      ? 'bg-[#FFF4CE] border-[#FFB900]/40 text-[#7A4B00]'
                      : 'bg-[#FDE7E9] border-[#A4262C]/20 text-[#A4262C]'
                }`}
              >
                {lastScan.alertLevel === 'green' && <CheckCircle2 className="h-6 w-6 shrink-0" />}
                {lastScan.alertLevel === 'amber' && <AlertTriangle className="h-6 w-6 shrink-0" />}
                {lastScan.alertLevel === 'red' && <XCircle className="h-6 w-6 shrink-0" />}
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider">
                    {lastScan.outcome === 'SUCCESS'
                      ? 'Check-In Verified'
                      : lastScan.outcome === 'CHECKOUT_SUCCESS'
                        ? 'Check-Out Verified'
                        : lastScan.outcome === 'DUPLICATE'
                          ? 'Duplicate Check-In Blocked'
                          : lastScan.outcome === 'ALREADY_CHECKED_OUT'
                            ? 'Duplicate Check-Out Blocked'
                            : 'Verification Alert'}
                  </p>
                  <h3 className="font-heading text-base sm:text-lg font-bold">{lastScan.message}</h3>
                </div>
              </div>

              {lastScan.student ? (
                <div className="p-6 flex flex-col sm:flex-row items-center sm:items-start gap-6">
                  <img
                    src={lastScan.student.profile_photo_url}
                    alt={lastScan.student.full_name}
                    className="h-32 w-32 rounded-[6px] object-cover border border-[#E5DAC3] shadow-xs shrink-0"
                  />
                  <div className="flex-1 w-full space-y-4 text-center sm:text-left">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5B5E]">
                        Name
                      </p>
                      <h4 className="mt-0.5 font-heading text-xl font-bold text-[#2B1D1E]">
                        {lastScan.student.full_name}
                      </h4>
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border-t border-[#E5DAC3] pt-4 text-left">
                      <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-3">
                        <dt className="text-[#6B5B5E]">ID Number</dt>
                        <dd className="font-mono text-sm font-bold text-[#2B1D1E] mt-0.5">
                          {lastScan.student.student_id}
                        </dd>
                      </div>
                      <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-3">
                        <dt className="text-[#6B5B5E]">Year Level</dt>
                        <dd className="text-sm font-bold text-[#6E0D25] mt-0.5">
                          Year {lastScan.student.year_level}
                        </dd>
                      </div>
                      {(lastScan.time_out || lastScan.time_in) && (
                        <div className="rounded-[4px] bg-[#FFF9DB] border border-[#F2D06B] p-3">
                          <dt className="text-[#6E0D25] font-semibold">
                            {lastScan.time_out ? 'Real Time Checked Out' : 'Real Time Checked In'}
                          </dt>
                          <dd className="font-bold text-[#2B1D1E] mt-0.5">
                            {formatTimeDisplay((lastScan.time_out || lastScan.time_in) || '')}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {lastScan.alertLevel === 'green' && (
                      <div className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#DFF6DD] px-3 py-1.5 text-xs font-semibold text-[#107C10]">
                        <ShieldAlert className="h-4 w-4" />
                        {lastScan.outcome === 'CHECKOUT_SUCCESS'
                          ? 'Check-out time recorded.'
                          : 'Confirm person at terminal matches ID photo.'}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-xs text-[#4A383B]">
                  <p className="text-[#6B5B5E]">
                    This RFID card is not registered in the Student Directory. Direct the student to
                    the IT Department to register their card UID.
                  </p>
                </div>
              )}
            </div>
          ) : selectedLog ? (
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
    </div>
  );
}
