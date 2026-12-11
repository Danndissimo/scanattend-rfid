import { useState, type FormEvent } from 'react';
import {
  BarChart3,
  Calendar,
  CalendarDays,
  ExternalLink,
  MapPin,
  Plus,
  Radio,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { EventRecord, EventStatus, EventType } from '../types';

interface EventsManagerViewProps {
  events: EventRecord[];
  onRefresh: () => void;
  onLaunchKiosk: (eventId: number) => void;
  onOpenAnalytics: (eventId: number) => void;
  onOpenStudentStation?: () => void;
  globalSearch?: string;
}

const EVENT_TYPES: EventType[] = ['Seminar', 'Orientation', 'Cultural', 'Leadership', 'Assembly'];
const EVENT_STATUSES: EventStatus[] = ['Upcoming', 'Ongoing', 'Completed'];
const VENUES = [
  'Bulwagang Recoletos',
  'Bulwagang Diego Ciera',
  'Little Theatre',
  'Seminar Room',
  'Quadrangle',
  'St. Augustine Gymnasium',
  'Audio-Visual Room 1',
];
const TARGET_AUDIENCES = [
  'BS in Hospitality Management',
  'All College Students',
  'BS in Tourism Management',
  'BS in Supply Chain Management',
  'BS in Business Administration Major in Business Analytics',
  'BS in Business Administration Major in Management',
  'BS in Business Administration Major in Financial Management',
  'BS in Business Administration Major in Human Resource Development Management',
  'BS in Business Administration Major in Legal Management',
  'BS in Business Administration Major in Marketing Management',
  'BS in Criminology',
  'BS in Nursing',
  'BS in Exercise and Sports Sciences Major in Fitness and Sports Management',
  'BA in Broadcasting',
  'BA in Communication',
  'BA in Journalism',
  'BA in Political Science',
  'BS in Accountancy',
  'BS in Computer Science',
  'BS in Entertainment and Multimedia Computing',
  'BS in Information Technology',
  'BS in Psychology',
];

export function EventsManagerView({
  events,
  onRefresh,
  onLaunchKiosk,
  onOpenAnalytics,
  onOpenStudentStation,
  globalSearch = '',
}: EventsManagerViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | EventStatus>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<EventRecord | null>(null);

  const [eventName, setEventName] = useState('');
  const [eventType, setEventType] = useState<EventType>('Seminar');
  const [venue, setVenue] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-03');
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('12:00');
  const [status, setStatus] = useState<EventStatus>('Ongoing');
  const [targetAudience, setTargetAudience] = useState('All College Students');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function openCreate() {
    setEditing(null);
    setEventName('');
    setEventType('Seminar');
    setVenue('Bulwagang Recoletos');
    setEventDate(new Date().toISOString().slice(0, 10));
    setStartTime('09:00');
    setEndTime('12:00');
    setStatus('Ongoing');
    setTargetAudience('All College Students');
    setDescription('');
    setError('');
    setShowModal(true);
  }

  function openEdit(ev: EventRecord) {
    setEditing(ev);
    setEventName(ev.event_name);
    setEventType(ev.event_type);
    setVenue(ev.venue);
    setEventDate(ev.event_date.slice(0, 10));
    setStartTime(ev.start_time.slice(0, 5));
    setEndTime(ev.end_time.slice(0, 5));
    setStatus(ev.status);
    setTargetAudience(ev.target_audience || 'All College Students');
    setDescription(ev.description || '');
    setError('');
    setShowModal(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        event_name: eventName,
        event_type: eventType,
        venue,
        event_date: eventDate,
        start_time: startTime.length === 5 ? `${startTime}:00` : startTime,
        end_time: endTime.length === 5 ? `${endTime}:00` : endTime,
        status,
        target_audience: targetAudience,
        description,
      };
      if (editing) {
        await api.updateEvent(editing.event_id, payload);
      } else {
        await api.createEvent(payload);
      }
      setShowModal(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save event.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(ev: EventRecord, nextStatus: EventStatus) {
    await api.updateEvent(ev.event_id, { status: nextStatus });
    onRefresh();
  }

  async function handleDelete(ev: EventRecord) {
    if (!window.confirm(`Delete event "${ev.event_name}" and its attendance logs?`)) return;
    await api.deleteEvent(ev.event_id);
    onRefresh();
  }

  const filteredEvents = events.filter((ev) => {
    if (statusFilter !== 'ALL' && ev.status !== statusFilter) return false;
    if (globalSearch.trim()) {
      const hay = `${ev.event_name} ${ev.venue} ${ev.event_type}`.toLowerCase();
      if (!hay.includes(globalSearch.trim().toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Outlook Calendar Command Ribbon */}
      <div className="bg-[#FFFDF8] border-b border-[#E5DAC3] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-3.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Event
          </button>

          <div className="h-5 w-px bg-[#E5DAC3] mx-1 hidden sm:block" />

          {(['ALL', ...EVENT_STATUSES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-[4px] px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#FEF5C7] text-[#6E0D25] font-semibold'
                  : 'text-[#4A383B] hover:bg-[#F5ECD8]'
              }`}
            >
              {st === 'ALL' ? 'All Events' : st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {onOpenStudentStation && (
            <button
              type="button"
              onClick={onOpenStudentStation}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#6E0D25] bg-[#FFF9DB] hover:bg-[#FEF5C7] px-3 py-1 text-xs font-semibold text-[#6E0D25] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Smart Tap Station (/station)
            </button>
          )}
          <span className="text-xs font-medium text-[#6B5B5E]">
            {filteredEvents.length} scheduled event{filteredEvents.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Outlook Calendar Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left Calendar Summary Sidebar */}
        <aside className="lg:col-span-3 xl:col-span-2 bg-[#FBF7EE] border-b lg:border-b-0 lg:border-r border-[#E5DAC3] p-3 space-y-4">
          <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#6E0D25]">
              <CalendarDays className="h-4 w-4" />
              <span>SAO Event Calendars</span>
            </div>
            <p className="mt-1 text-[11px] text-[#6B5B5E]">
              San Sebastian College–Recoletos Manila Official Activities
            </p>
          </div>

          <div className="space-y-1">
            {(['ALL', ...EVENT_STATUSES] as const).map((st) => {
              const count =
                st === 'ALL' ? events.length : events.filter((e) => e.status === st).length;
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`w-full flex items-center justify-between rounded-[4px] px-2.5 py-1.5 text-xs cursor-pointer ${
                    active
                      ? 'bg-[#FEF5C7] text-[#2B1D1E] font-semibold'
                      : 'text-[#4A383B] hover:bg-[#E5DAC3]/70'
                  }`}
                >
                  <span>{st === 'ALL' ? 'All Calendars' : `${st} Events`}</span>
                  <span className="font-bold text-[#6E0D25]">{count}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Calendar Cards Grid */}
        <section className="lg:col-span-9 xl:col-span-10 p-5 overflow-y-auto bg-[#FBF7EE]">
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredEvents.map((ev) => (
              <div
                key={ev.event_id}
                className="relative rounded-[6px] bg-[#FFFDF8] p-5 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:border-[#6E0D25]/50 transition flex flex-col justify-between overflow-hidden"
              >
                {/* Outlook Calendar Left Accent Bar */}
                <span
                  className={`absolute left-0 top-0 bottom-0 w-1 ${
                    ev.status === 'Ongoing'
                      ? 'bg-[#107C10]'
                      : ev.status === 'Upcoming'
                        ? 'bg-[#6E0D25]'
                        : 'bg-[#D4C3A3]'
                  }`}
                />

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-[3px] bg-[#FFF9DB] px-2 py-0.5 text-[11px] font-semibold text-[#6E0D25]">
                      {ev.event_type}
                    </span>
                    <select
                      value={ev.status}
                      onChange={(e) => handleStatusChange(ev, e.target.value as EventStatus)}
                      className={`rounded-[3px] px-2 py-0.5 text-[11px] font-bold border-0 cursor-pointer ${
                        ev.status === 'Ongoing'
                          ? 'bg-[#DFF6DD] text-[#107C10]'
                          : ev.status === 'Upcoming'
                            ? 'bg-[#FFF4CE] text-[#8A6D3B]'
                            : 'bg-[#F5ECD8] text-[#6B5B5E]'
                      }`}
                    >
                      {EVENT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <h3 className="mt-2.5 font-heading text-sm font-bold text-[#2B1D1E] leading-snug">
                    {ev.event_name}
                  </h3>
                  {ev.description && (
                    <p className="mt-1 text-[11px] text-[#6B5B5E] line-clamp-2">
                      {ev.description}
                    </p>
                  )}

                  <div className="mt-3 space-y-1.5 text-xs text-[#6B5B5E]">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-[#6E0D25]" />
                      <span>{ev.venue}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-[#6E0D25]" />
                      <span>
                        {ev.event_date} • {ev.start_time.slice(0, 5)} – {ev.end_time.slice(0, 5)}
                      </span>
                    </div>
                    {ev.target_audience && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-semibold text-[#4A383B]">Audience:</span>
                        <span className="truncate">{ev.target_audience}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-[#107C10]" />
                      <span className="font-semibold text-[#2B1D1E]">
                        {ev.attendee_count} checked-in attendees
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#E5DAC3] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLaunchKiosk(ev.event_id)}
                      className="inline-flex items-center gap-1 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Radio className="h-3 w-3" />
                      Kiosk
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAnalytics(ev.event_id)}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5DAC3] bg-[#FFFDF8] hover:bg-[#F5ECD8] px-2.5 py-1 text-xs font-semibold text-[#2B1D1E] cursor-pointer"
                    >
                      <BarChart3 className="h-3 w-3 text-[#6E0D25]" />
                      Report
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(ev)}
                      className="rounded-[4px] px-2 py-1 text-xs font-medium text-[#4A383B] hover:bg-[#F5ECD8] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ev)}
                      className="rounded-[4px] p-1 text-[#6B5B5E] hover:bg-[#FDE7E9] hover:text-[#A4262C] cursor-pointer"
                      title="Delete event"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-[6px] bg-[#FFFDF8] shadow-2xl border border-[#E5DAC3] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5DAC3] bg-[#FBF7EE]">
              <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
                {editing ? 'Edit Event' : 'Create Official College Event'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-[4px] p-1 text-[#6B5B5E] hover:bg-[#E5DAC3] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Event Name
                </label>
                <input
                  type="text"
                  required
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="Sebastinian Leadership Colloquium 2026"
                  className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                    Event Type
                  </label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as EventType)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-2.5 py-1.5 text-sm"
                  >
                    {EVENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EventStatus)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-2.5 py-1.5 text-sm"
                  >
                    {EVENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">Venue</label>
                <select
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm"
                >
                  {venue && !VENUES.includes(venue) && (
                    <option value={venue}>{venue}</option>
                  )}
                  {VENUES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Target Audience
                </label>
                <select
                  required
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm"
                >
                  {targetAudience && !TARGET_AUDIENCES.includes(targetAudience) && (
                    <option value={targetAudience}>{targetAudience}</option>
                  )}
                  {TARGET_AUDIENCES.map((audience) => (
                    <option key={audience} value={audience}>
                      {audience}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Event Description / Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief agenda, speaker details, or attendance requirements..."
                  className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm"
                />
              </div>

              {error && (
                <div className="rounded-[4px] bg-[#FDE7E9] border border-[#A4262C]/30 px-3 py-2 text-xs font-semibold text-[#A4262C]">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-[4px] border border-[#D4C3A3] px-4 py-1.5 text-xs font-semibold text-[#2B1D1E] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
