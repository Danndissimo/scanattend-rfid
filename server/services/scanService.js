import { isUniqueConstraintError } from '../db.js';

export function getManilaTimestamp() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
}

export function formatReadableTime(timestampStr) {
  if (!timestampStr) return '';
  const isoCandidate = String(timestampStr).replace(' ', 'T');
  const d = new Date(isoCandidate);
  if (Number.isNaN(d.getTime())) return String(timestampStr);
  return d.toLocaleTimeString('en-PH', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

async function resolveDefaultVerifierId(db, eventCreatedBy) {
  if (eventCreatedBy) return eventCreatedBy;
  const fallback = await db.queryOne(
    `SELECT user_id FROM users
     ORDER BY CASE role WHEN 'Event_Staff' THEN 0 ELSE 1 END, user_id ASC
     LIMIT 1`
  );
  return fallback?.user_id || 1;
}

/**
 * Shared RFID check-in verification and logging service used by both the
 * authenticated SAO Kiosk and the standalone Student RFID Check-In station.
 */
export async function processRfidScan({
  db,
  studentAdapter,
  eventId,
  rfidUid,
  verifierUserId = null,
}) {
  const cleanEventId = Number(eventId);
  const cleanUid = String(rfidUid || '').trim();

  if (!cleanEventId || !cleanUid) {
    return {
      status: 400,
      payload: {
        outcome: 'INVALID_REQUEST',
        alertLevel: 'red',
        message: 'Both event_id and rfid_uid are required.',
      },
    };
  }

  const event = await db.queryOne('SELECT * FROM events WHERE event_id = ?', [cleanEventId]);
  if (!event) {
    return {
      status: 404,
      payload: {
        outcome: 'EVENT_NOT_FOUND',
        alertLevel: 'red',
        message: 'Selected event does not exist.',
      },
    };
  }

  if (event.status === 'Completed') {
    return {
      status: 409,
      payload: {
        outcome: 'EVENT_CLOSED',
        alertLevel: 'red',
        message: 'Check-in closed: This event is already marked Completed.',
      },
    };
  }

  if (event.status === 'Upcoming') {
    return {
      status: 409,
      payload: {
        outcome: 'EVENT_NOT_STARTED',
        alertLevel: 'amber',
        message: 'Event is still Upcoming. Set status to Ongoing to begin RFID check-ins.',
      },
    };
  }

  const student = await studentAdapter.findByRfidUid(cleanUid);
  if (!student) {
    return {
      status: 404,
      payload: {
        outcome: 'UNREGISTERED',
        alertLevel: 'red',
        message: 'Unregistered RFID Card',
        rfid_uid: cleanUid,
      },
    };
  }

  if (student.status !== 'Active') {
    return {
      status: 403,
      payload: {
        outcome: 'INACTIVE',
        alertLevel: 'red',
        message: 'Student Record Inactive — Refer to SAO / Registrar',
        student,
      },
    };
  }

  const existing = await db.queryOne(
    'SELECT log_id, time_in FROM attendance_logs WHERE event_id = ? AND student_id = ?',
    [cleanEventId, student.student_id]
  );

  if (existing) {
    return {
      status: 409,
      payload: {
        outcome: 'DUPLICATE',
        alertLevel: 'amber',
        message: `Duplicate Tap: Already Checked In at ${formatReadableTime(existing.time_in)}`,
        time_in: existing.time_in,
        event_name: event.event_name,
        student,
      },
    };
  }

  const timeIn = getManilaTimestamp();
  const resolvedVerifierId =
    verifierUserId ?? (await resolveDefaultVerifierId(db, event.created_by));

  try {
    const insertRes = await db.execute(
      `INSERT INTO attendance_logs (event_id, student_id, rfid_uid, time_in, verified_by)
       VALUES (?, ?, ?, ?, ?)`,
      [cleanEventId, student.student_id, cleanUid, timeIn, resolvedVerifierId]
    );

    const countRow = await db.queryOne(
      'SELECT COUNT(*) AS cnt FROM attendance_logs WHERE event_id = ?',
      [cleanEventId]
    );

    return {
      status: 201,
      payload: {
        outcome: 'SUCCESS',
        alertLevel: 'green',
        message: 'Check-in Verified & Recorded',
        log_id: insertRes.insertId,
        time_in: timeIn,
        event_name: event.event_name,
        totalAttendees: Number(countRow?.cnt ?? 0),
        student,
      },
    };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      const dup = await db.queryOne(
        'SELECT time_in FROM attendance_logs WHERE event_id = ? AND student_id = ?',
        [cleanEventId, student.student_id]
      );
      return {
        status: 409,
        payload: {
          outcome: 'DUPLICATE',
          alertLevel: 'amber',
          message: `Duplicate Tap: Already Checked In at ${formatReadableTime(dup?.time_in)}`,
          time_in: dup?.time_in || null,
          event_name: event.event_name,
          student,
        },
      };
    }
    throw err;
  }
}
