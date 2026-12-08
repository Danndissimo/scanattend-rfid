import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../server/db.js';
import { createApp } from '../server/app.js';

let db;
let server;
let baseUrl;

async function apiFetch(path, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, data, setCookie };
}

function extractCookieHeader(setCookie) {
  if (!setCookie) return '';
  return setCookie.split(';')[0];
}

describe('ScanAttend RFID API & RBAC Verification', () => {
  let adminCookie = '';
  let staffCookie = '';
  let studentCookie = '';

  before(async () => {
    db = await createDatabase({ driver: 'sqlite', sqlitePath: ':memory:' });
    const app = createApp(db);
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  });

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const ev = await apiFetch('/api/events');
    assert.equal(ev.status, 401);

    const scan = await apiFetch('/api/kiosk/scan', {
      method: 'POST',
      body: { event_id: 1, rfid_uid: '0482910103' },
    });
    assert.equal(scan.status, 401);

    const analytics = await apiFetch('/api/analytics/events?eventIds=1');
    assert.equal(analytics.status, 401);
  });

  it('authenticates SAO_Admin and Event_Staff and enforces RBAC', async () => {
    const staffLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'event.staff@sscrm.edu.ph', password: 'EventStaff@2026' },
    });
    assert.equal(staffLogin.status, 200);
    assert.equal(staffLogin.data.user.role, 'Event_Staff');
    staffCookie = extractCookieHeader(staffLogin.setCookie);

    const adminLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'sao.admin@sscrm.edu.ph', password: 'SaoAdmin@2026' },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.role, 'SAO_Admin');
    adminCookie = extractCookieHeader(adminLogin.setCookie);

    // Event_Staff cannot create students, create events, or view SAO Analytics
    const staffCreateStudent = await apiFetch('/api/students', {
      method: 'POST',
      cookie: staffCookie,
      body: {
        student_id: '2026-99999',
        rfid_uid: '0482999999',
        full_name: 'Test, User',
        course: 'BSIT',
        year_level: 1,
        gender: 'Male',
      },
    });
    assert.equal(staffCreateStudent.status, 403);

    const staffAnalytics = await apiFetch('/api/analytics/events?eventIds=1', {
      cookie: staffCookie,
    });
    assert.equal(staffAnalytics.status, 403);
  });

  it('lets SAO provision student accounts and restricts students to their own attendance', async () => {
    const account = await apiFetch('/api/students/2023-00103/account', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        email: 'student.demo@sscrm.edu.ph',
        password: 'Student@2026',
      },
    });
    assert.equal(account.status, 200);
    assert.equal(account.data.account.email, 'student.demo@sscrm.edu.ph');

    const audienceUpdate = await apiFetch('/api/events/2', {
      method: 'PUT',
      cookie: adminCookie,
      body: { target_audience: 'BS in Information Technology' },
    });
    assert.equal(audienceUpdate.status, 200);

    const studentLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'student.demo@sscrm.edu.ph', password: 'Student@2026' },
    });
    assert.equal(studentLogin.status, 200);
    assert.equal(studentLogin.data.user.role, 'Student');
    assert.equal(studentLogin.data.user.student_id, '2023-00103');
    studentCookie = extractCookieHeader(studentLogin.setCookie);

    const attendance = await apiFetch(
      '/api/student/attendance?student_id=2023-00101',
      { cookie: studentCookie }
    );
    assert.equal(attendance.status, 200);
    assert.equal(attendance.data.student.student_id, '2023-00103');
    assert.equal(attendance.data.student.rfid_uid, undefined);
    assert.ok(attendance.data.events.some((event) => event.attendance_status === 'In Progress'));
    assert.ok(attendance.data.events.some((event) => event.attendance_status === 'Absent'));
    assert.equal(attendance.data.summary.absences, 1);

    const directory = await apiFetch('/api/students', { cookie: studentCookie });
    assert.equal(directory.status, 403);
    const kiosk = await apiFetch('/api/kiosk/events/1/live', { cookie: studentCookie });
    assert.equal(kiosk.status, 403);
    const saoAnalytics = await apiFetch('/api/analytics/events?eventIds=1', {
      cookie: studentCookie,
    });
    assert.equal(saoAnalytics.status, 403);

    const provisioningByStudent = await apiFetch('/api/students/2023-00103/account', {
      method: 'PUT',
      cookie: studentCookie,
      body: { email: 'other@sscrm.edu.ph', password: 'AnotherPass123' },
    });
    assert.equal(provisioningByStudent.status, 403);
  });

  it('handles unregistered, inactive, valid, and duplicate RFID taps at Kiosk', async () => {
    // 1. Unregistered card -> Red Alert
    const unregistered = await apiFetch('/api/kiosk/scan', {
      method: 'POST',
      cookie: staffCookie,
      body: { event_id: 1, rfid_uid: '9999999999' },
    });
    assert.equal(unregistered.status, 404);
    assert.equal(unregistered.data.outcome, 'UNREGISTERED');
    assert.equal(unregistered.data.alertLevel, 'red');

    // 2. Inactive student -> Red Alert
    const inactive = await apiFetch('/api/kiosk/scan', {
      method: 'POST',
      cookie: staffCookie,
      body: { event_id: 1, rfid_uid: '0482910305' },
    });
    assert.equal(inactive.status, 403);
    assert.equal(inactive.data.outcome, 'INACTIVE');
    assert.equal(inactive.data.alertLevel, 'red');

    // 3. Valid unchecked-in student (Rapay, 4th Year BSIT) -> Green Success
    const validTap = await apiFetch('/api/kiosk/scan', {
      method: 'POST',
      cookie: staffCookie,
      body: { event_id: 1, rfid_uid: '0482910103' },
    });
    assert.equal(validTap.status, 201);
    assert.equal(validTap.data.outcome, 'SUCCESS');
    assert.equal(validTap.data.alertLevel, 'green');
    assert.equal(validTap.data.student.student_id, '2023-00103');
    assert.equal(validTap.data.student.course, 'BSIT');
    assert.equal(validTap.data.student.year_level, 4);
    assert.ok(validTap.data.student.profile_photo_url);

    // 4. Duplicate tap on same event -> Amber Warning
    const dupTap = await apiFetch('/api/kiosk/scan', {
      method: 'POST',
      cookie: staffCookie,
      body: { event_id: 1, rfid_uid: '0482910103' },
    });
    assert.equal(dupTap.status, 409);
    assert.equal(dupTap.data.outcome, 'DUPLICATE');
    assert.equal(dupTap.data.alertLevel, 'amber');
    assert.match(dupTap.data.message, /Duplicate Tap: Already Checked In/i);

    // 5. Completed event blocks check-in
    const closedTap = await apiFetch('/api/kiosk/scan', {
      method: 'POST',
      cookie: staffCookie,
      body: { event_id: 2, rfid_uid: '0482910104' },
    });
    assert.equal(closedTap.status, 409);
    assert.equal(closedTap.data.outcome, 'EVENT_CLOSED');
  });

  it('supports student CRUD, duplicate RFID rejection, and bulk CSV upsert', async () => {
    const dupUid = await apiFetch('/api/students', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        student_id: '2026-00888',
        rfid_uid: '0482910101', // already owned by 2023-00101
        full_name: 'Conflict, Student',
        course: 'BSIT',
        year_level: 1,
        gender: 'Male',
      },
    });
    assert.equal(dupUid.status, 409);

    const bulk = await apiFetch('/api/students/bulk-import', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        records: [
          {
            student_id: '2026-00777',
            rfid_uid: '0482910777',
            full_name: 'Villanueva, Paolo R.',
            course: 'BSCS',
            year_level: 1,
            gender: 'Male',
            status: 'Active',
          },
          {
            student_id: '2023-00104',
            rfid_uid: '0482910104',
            full_name: 'Tulabing, Jhon Raven M.',
            course: 'BSIT',
            year_level: 4,
            gender: 'Male',
            status: 'Active',
          },
        ],
      },
    });
    assert.equal(bulk.status, 200);
    assert.equal(bulk.data.inserted, 1);
    assert.equal(bulk.data.updated, 1);
    assert.equal(bulk.data.skipped, 0);
  });

  it('computes categorized SAO analytics and multi-event comparisons accurately', async () => {
    // 4th Year BSIT attendees in Event 1 (3 seeded + 1 live tap from 2023-00103 = 4)
    const bsit4 = await apiFetch(
      '/api/analytics/events?eventIds=1&course=BSIT&year_level=4',
      { cookie: adminCookie }
    );
    assert.equal(bsit4.status, 200);
    assert.equal(bsit4.data.summary.totalAttendees, 4);
    assert.equal(bsit4.data.attendees.length, 4);
    assert.ok(bsit4.data.attendees.every((a) => a.course === 'BSIT' && a.year_level === 4));

    // Female attendees in Event 1
    const femaleRes = await apiFetch('/api/analytics/events?eventIds=1&gender=Female', {
      cookie: adminCookie,
    });
    assert.equal(femaleRes.status, 200);
    assert.ok(femaleRes.data.summary.totalAttendees > 0);
    assert.equal(femaleRes.data.summary.genderBreakdown.Male.count, 0);

    // Multi-event comparison (Event 1 & Event 2)
    const multi = await apiFetch('/api/analytics/events?eventIds=1,2', {
      cookie: adminCookie,
    });
    assert.equal(multi.status, 200);
    assert.equal(multi.data.eventComparison.length, 2);
    assert.ok(multi.data.timeline15Min.length > 0);
    assert.ok(multi.data.byCourseAndYear.length > 0);
  });

  it('allows SAO to create an event with details and students to self-check-in via /api/public/checkin', async () => {
    const createdEvent = await apiFetch('/api/events', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        event_name: 'Sebastinian DevFest 2026',
        event_type: 'Seminar',
        venue: 'Bulwagang Recoletos',
        event_date: '2026-12-06',
        start_time: '09:00:00',
        end_time: '15:00:00',
        status: 'Ongoing',
        target_audience: 'BSIT & BSCS Students',
        description: 'Hands-on software engineering summit for computing students.',
      },
    });
    assert.equal(createdEvent.status, 201);
    assert.equal(createdEvent.data.event.target_audience, 'BSIT & BSCS Students');
    const newEventId = createdEvent.data.event.event_id;

    // Public student check-in endpoint returns ongoing events without login
    const publicEvents = await apiFetch('/api/public/events');
    assert.equal(publicEvents.status, 200);
    assert.ok(publicEvents.data.events.some((e) => e.event_id === newEventId));

    // Student inputs RFID directly on the standalone check-in station without auth cookie
    const checkin = await apiFetch('/api/public/checkin', {
      method: 'POST',
      body: { event_id: newEventId, rfid_uid: '0482910104' },
    });
    assert.equal(checkin.status, 201);
    assert.equal(checkin.data.outcome, 'SUCCESS');
    assert.equal(checkin.data.student.student_id, '2023-00104');
    assert.equal(checkin.data.student.full_name, 'Tulabing, Jhon Raven M.');
    assert.ok(checkin.data.time_in);

    // Duplicate tap on the standalone station is blocked
    const dupCheckin = await apiFetch('/api/public/checkin', {
      method: 'POST',
      body: { event_id: newEventId, rfid_uid: '0482910104' },
    });
    assert.equal(dupCheckin.status, 409);
    assert.equal(dupCheckin.data.outcome, 'DUPLICATE');

    // Central DB reflects the check-in in SAO Analytics immediately
    const analytics = await apiFetch(`/api/analytics/events?eventIds=${newEventId}`, {
      cookie: adminCookie,
    });
    assert.equal(analytics.status, 200);
    assert.equal(analytics.data.summary.totalAttendees, 1);
    assert.equal(analytics.data.attendees[0].student_id, '2023-00104');
  });
});
