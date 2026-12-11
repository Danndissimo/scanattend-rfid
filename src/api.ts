import type {
  AdapterInfo,
  AnalyticsResponse,
  AttendanceLog,
  EventRecord,
  ScanMode,
  ScanOverrideMode,
  ScanResult,
  Student,
  StudentAttendanceResponse,
  User,
} from './types';

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.message || `Request failed (${res.status})`) as Error & {
      status?: number;
      payload?: unknown;
    };
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export const api = {
  getSession() {
    return request<{ user: User; system: AdapterInfo }>('/api/auth/me');
  },

  getPublicOngoingEvents() {
    return request<{ events: EventRecord[] }>('/api/public/events');
  },

  async publicSmartScan(
    eventId: number,
    rfidUid: string,
    overrideMode: ScanOverrideMode = 'auto'
  ): Promise<ScanResult> {
    const res = await fetch('/api/public/scan', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId,
        rfidUid,
        overrideMode,
      }),
    });
    const data = await res.json();
    return data as ScanResult;
  },

  async publicStudentCheckin(eventId: number, rfidUid: string): Promise<ScanResult> {
    const res = await fetch('/api/public/checkin', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_id: eventId, rfid_uid: rfidUid }),
    });
    const data = await res.json();
    return data as ScanResult;
  },

  async publicStudentCheckout(eventId: number, rfidUid: string): Promise<ScanResult> {
    const res = await fetch('/api/public/checkout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_id: eventId, rfid_uid: rfidUid }),
    });
    const data = await res.json();
    return data as ScanResult;
  },

  login(username: string, password: string) {
    return request<{ user: User; system: AdapterInfo }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  getStudentAttendance() {
    return request<StudentAttendanceResponse>('/api/student/attendance');
  },

  logout() {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  listEvents() {
    return request<{ events: EventRecord[] }>('/api/events');
  },

  createEvent(payload: Partial<EventRecord>) {
    return request<{ event: EventRecord }>('/api/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateEvent(eventId: number, payload: Partial<EventRecord>) {
    return request<{ event: EventRecord }>(`/api/events/${eventId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteEvent(eventId: number) {
    return request<{ ok: boolean }>(`/api/events/${eventId}`, { method: 'DELETE' });
  },

  getKioskState(eventId?: number) {
    const qs = eventId ? `?eventId=${eventId}` : '';
    return request<{
      events: EventRecord[];
      event: EventRecord | null;
      autoScanMode: ScanMode;
      checkoutWindowStart: string | null;
      totalAttendees: number;
      activeStudentsTotal: number;
      recentLogs: AttendanceLog[];
    }>(`/api/kiosk/state${qs}`);
  },

  getKioskLive(eventId: number) {
    return request<{
      event: EventRecord;
      autoScanMode?: ScanMode;
      checkoutWindowStart?: string | null;
      totalAttendees: number;
      activeStudentsTotal: number;
      recentLogs: AttendanceLog[];
    }>(`/api/kiosk/events/${eventId}/live`);
  },

  async scanRfid(
    eventId: number,
    rfidUid: string,
    overrideMode: ScanOverrideMode = 'auto'
  ): Promise<ScanResult> {
    const res = await fetch('/api/kiosk/scan', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId,
        rfidUid,
        overrideMode,
      }),
    });
    const data = await res.json();
    return data as ScanResult;
  },

  async checkoutRfid(eventId: number, rfidUid: string): Promise<ScanResult> {
    const res = await fetch('/api/kiosk/checkout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_id: eventId, rfid_uid: rfidUid }),
    });
    const data = await res.json();
    return data as ScanResult;
  },

  listStudents(params: {
    course?: string;
    year_level?: string;
    gender?: string;
    status?: string;
    search?: string;
  } = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v && v !== 'ALL') qs.set(k, v);
    });
    const query = qs.toString();
    return request<{ students: Student[]; adapter: AdapterInfo }>(
      `/api/students${query ? `?${query}` : ''}`
    );
  },

  getStudentAccount(studentId: string) {
    return request<{ account: { email: string } | null }>(
      `/api/students/${encodeURIComponent(studentId)}/account`
    );
  },

  provisionStudentAccount(studentId: string, username: string, password: string) {
    return request<{ account: { email: string } }>(
      `/api/students/${encodeURIComponent(studentId)}/account`,
      {
        method: 'PUT',
        body: JSON.stringify({ username, email: username, password }),
      }
    );
  },

  createStudent(student: Partial<Student>) {
    return request<{ student: Student }>('/api/students', {
      method: 'POST',
      body: JSON.stringify(student),
    });
  },

  updateStudent(studentId: string, patch: Partial<Student>) {
    return request<{ student: Student }>(`/api/students/${encodeURIComponent(studentId)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  deleteStudent(studentId: string) {
    return request<{ ok: boolean }>(`/api/students/${encodeURIComponent(studentId)}`, {
      method: 'DELETE',
    });
  },

  bulkImportStudents(records: Array<Record<string, unknown>>) {
    return request<{
      inserted: number;
      updated: number;
      skipped: number;
      errors: Array<{ row: number; student_id: string; reason: string }>;
    }>('/api/students/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ records }),
    });
  },

  getAnalytics(params: {
    eventIds: number[];
    course?: string;
    year_level?: string;
    gender?: string;
    search?: string;
  }) {
    const qs = new URLSearchParams();
    if (params.eventIds.length > 0) qs.set('eventIds', params.eventIds.join(','));
    if (params.course && params.course !== 'ALL') qs.set('course', params.course);
    if (params.year_level && params.year_level !== 'ALL') qs.set('year_level', params.year_level);
    if (params.gender && params.gender !== 'ALL') qs.set('gender', params.gender);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    return request<AnalyticsResponse>(`/api/analytics/events?${qs.toString()}`);
  },

  saveExcusedAbsence(payload: {
    event_id: number;
    student_id: string;
    status: string;
    reason: string;
  }) {
    return request<{ excuse: { excuse_id: number; status: string; reason: string } }>(
      '/api/analytics/excuses',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },

  removeExcusedAbsence(eventId: number, studentId: string) {
    return request<{ ok: boolean }>(
      `/api/analytics/excuses/${eventId}/${encodeURIComponent(studentId)}`,
      { method: 'DELETE' }
    );
  },
};
