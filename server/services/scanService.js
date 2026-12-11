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

function parseManilaTimestampMs(timestampStr) {
  if (!timestampStr) return Number.NaN;
  const raw = String(timestampStr).trim();
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(raw)) {
    return new Date(raw).getTime();
  }
  return new Date(`${raw.replace(' ', 'T')}+08:00`).getTime();
}

function parseEventEndTimestampMs(event) {
  const datePart = String(event?.event_date || '').slice(0, 10);
  const timeRaw = String(event?.end_time || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart) || !timeRaw) return Number.NaN;
  const timePart = /^\d{2}:\d{2}$/.test(timeRaw) ? `${timeRaw}:00` : timeRaw;
  return new Date(`${datePart}T${timePart}+08:00`).getTime();
}

export function resolveEventScanMode(
  event,
  { checkoutLeadMinutes = 30, overrideMode = 'auto', now = new Date() } = {}
) {
  if (overrideMode === 'checkin' || overrideMode === 'checkout') {
    return overrideMode;
  }

  const endMs = parseEventEndTimestampMs(event);
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const lead = Number.isFinite(Number(checkoutLeadMinutes))
    ? Math.max(0, Number(checkoutLeadMinutes))
    : 30;
  const checkoutStartMs = endMs - lead * 60 * 1000;

  if (Number.isFinite(endMs) && Number.isFinite(nowMs) && nowMs >= checkoutStartMs) {
    return 'checkout';
  }
  return 'checkin';
}

export function getEventScheduleInfo(
  event,
  { checkoutLeadMinutes = 30, overrideMode = 'auto', now = new Date() } = {}
) {
  const autoScanMode = resolveEventScanMode(event, {
    checkoutLeadMinutes,
    overrideMode: 'auto',
    now,
  });
  const resolvedMode = resolveEventScanMode(event, {
    checkoutLeadMinutes,
    overrideMode,
    now,
  });

  const endMs = parseEventEndTimestampMs(event);
  const lead = Number.isFinite(Number(checkoutLeadMinutes))
    ? Math.max(0, Number(checkoutLeadMinutes))
    : 30;
  let checkoutWindowStart = null;
  if (Number.isFinite(endMs)) {
    const windowDate = new Date(endMs - lead * 60 * 1000);
    checkoutWindowStart = windowDate.toLocaleTimeString('en-PH', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }

  return {
    autoScanMode,
    resolvedMode,
    checkoutWindowStart,
  };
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
     ORDER BY CASE role WHEN 'SAO_Admin' THEN 0 ELSE 1 END, user_id ASC
     LIMIT 1`
  );
  return fallback?.user_id || 1;
}

function formatTapStudent(student) {
  if (!student) return undefined;
  return {
    student_id: student.student_id,
    full_name: student.full_name,
    course: student.course,
    year_level: student.year_level,
    profile_photo_url: student.profile_photo_url || `/api/avatars/${student.student_id}`,
  };
}

async function validateScanPrerequisites({ db, studentAdapter, eventId, rfidUid, closedMessage }) {
  const cleanEventId = Number(eventId);
  const cleanUid = String(rfidUid || '').trim();

  if (!cleanEventId || !cleanUid) {
    return {
      errorResponse: {
        status: 400,
        payload: {
          outcome: 'INVALID_REQUEST',
          alertLevel: 'red',
          message: 'Both event_id and rfid_uid are required.',
        },
      },
    };
  }

  const event = await db.queryOne('SELECT * FROM events WHERE event_id = ?', [cleanEventId]);
  if (!event) {
    return {
      errorResponse: {
        status: 404,
        payload: {
          outcome: 'EVENT_NOT_FOUND',
          alertLevel: 'red',
          message: 'Selected event does not exist.',
        },
      },
    };
  }

  if (event.status === 'Completed') {
    return {
      errorResponse: {
        status: 409,
        payload: {
          outcome: 'EVENT_CLOSED',
          alertLevel: 'red',
          message: closedMessage,
        },
      },
    };
  }

  if (event.status === 'Upcoming') {
    return {
      errorResponse: {
        status: 409,
        payload: {
          outcome: 'EVENT_NOT_STARTED',
          alertLevel: 'amber',
          message: 'Event is still Upcoming. Set status to Ongoing to begin RFID scanning.',
        },
      },
    };
  }

  const student = await studentAdapter.findByRfidUid(cleanUid);
  if (!student) {
    return {
      errorResponse: {
        status: 404,
        payload: {
          outcome: 'UNREGISTERED',
          alertLevel: 'red',
          message: 'Unregistered RFID Card',
        },
      },
    };
  }

  if (student.status !== 'Active') {
    return {
      errorResponse: {
        status: 403,
        payload: {
          outcome: 'INACTIVE',
          alertLevel: 'red',
          message: 'Student Record Inactive — Refer to SAO / IT Department',
          student: formatTapStudent(student),
        },
      },
    };
  }

  return { cleanEventId, cleanUid, event, student };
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
  const check = await validateScanPrerequisites({
    db,
    studentAdapter,
    eventId,
    rfidUid,
    closedMessage: 'Check-in closed: This event is already marked Completed.',
  });
  if (check.errorResponse) return check.errorResponse;

  const { cleanEventId, cleanUid, event, student } = check;
  const tapStudent = formatTapStudent(student);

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
        student: tapStudent,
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
        student: tapStudent,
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
          student: tapStudent,
        },
      };
    }
    throw err;
  }
}

/**
 * Shared RFID check-out verification and logging service used by both the
 * authenticated SAO Kiosk and the standalone Student RFID Check-Out station.
 */
export async function processRfidCheckout({
  db,
  studentAdapter,
  eventId,
  rfidUid,
}) {
  const check = await validateScanPrerequisites({
    db,
    studentAdapter,
    eventId,
    rfidUid,
    closedMessage: 'Check-out closed: This event is already marked Completed.',
  });
  if (check.errorResponse) return check.errorResponse;

  const { cleanEventId, event, student } = check;
  const tapStudent = formatTapStudent(student);

  const existing = await db.queryOne(
    'SELECT log_id, time_in, time_out FROM attendance_logs WHERE event_id = ? AND student_id = ?',
    [cleanEventId, student.student_id]
  );

  if (!existing) {
    return {
      status: 404,
      payload: {
        outcome: 'NOT_CHECKED_IN',
        alertLevel: 'red',
        message: 'No Check-In Record Found — Student must check in first.',
        event_name: event.event_name,
        student: tapStudent,
      },
    };
  }

  if (existing.time_out) {
    return {
      status: 409,
      payload: {
        outcome: 'ALREADY_CHECKED_OUT',
        alertLevel: 'amber',
        message: `Duplicate Tap: Already Checked Out at ${formatReadableTime(existing.time_out)}`,
        time_in: existing.time_in,
        time_out: existing.time_out,
        event_name: event.event_name,
        student: tapStudent,
      },
    };
  }

  const timeOut = getManilaTimestamp();
  await db.execute('UPDATE attendance_logs SET time_out = ? WHERE log_id = ?', [
    timeOut,
    existing.log_id,
  ]);

  const countRow = await db.queryOne(
    'SELECT COUNT(*) AS cnt FROM attendance_logs WHERE event_id = ? AND time_out IS NOT NULL',
    [cleanEventId]
  );

  return {
    status: 200,
    payload: {
      action: 'CHECKED_OUT',
      outcome: 'CHECKOUT_SUCCESS',
      alertLevel: 'green',
      message: 'Check-Out Verified & Recorded',
      log_id: existing.log_id,
      time_in: existing.time_in,
      time_out: timeOut,
      event_name: event.event_name,
      totalCheckedOut: Number(countRow?.cnt ?? 0),
      student: tapStudent,
    },
  };
}

/**
 * Unified Smart Tap state machine for /station, /api/public/scan, and /api/kiosk/scan.
 * - No log -> records time_in and returns action 'CHECKED_IN'
 * - Has time_in & no time_out:
 *     - elapsed < cooldownMinutes -> 409 DUPLICATE
 *     - elapsed >= cooldownMinutes -> records time_out and returns action 'CHECKED_OUT'
 * - Has both time_in & time_out -> 409 ALREADY_COMPLETED
 */
export async function processSmartScan({
  db,
  studentAdapter,
  eventId,
  rfidUid,
  verifiedBy = null,
  cooldownMinutes = 10,
}) {
  const check = await validateScanPrerequisites({
    db,
    studentAdapter,
    eventId,
    rfidUid,
    closedMessage: 'Attendance scanning closed: This event is already marked Completed.',
  });
  if (check.errorResponse) return check.errorResponse;

  const { cleanEventId, cleanUid, event, student } = check;
  const tapStudent = formatTapStudent(student);
  const parsedCooldown = Number(cooldownMinutes);
  const safeCooldown = Number.isFinite(parsedCooldown) ? Math.max(0, parsedCooldown) : 10;

  const existing = await db.queryOne(
    'SELECT log_id, time_in, time_out FROM attendance_logs WHERE event_id = ? AND student_id = ?',
    [cleanEventId, student.student_id]
  );

  // State 1: No log for this event -> Time In
  if (!existing) {
    const timeIn = getManilaTimestamp();
    const resolvedVerifierId =
      verifiedBy ?? (await resolveDefaultVerifierId(db, event.created_by));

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
          action: 'CHECKED_IN',
          outcome: 'SUCCESS',
          alertLevel: 'green',
          message: 'Time In Verified & Recorded',
          log_id: insertRes.insertId,
          time_in: timeIn,
          event_name: event.event_name,
          totalAttendees: Number(countRow?.cnt ?? 0),
          student: tapStudent,
        },
      };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return {
          status: 409,
          payload: {
            outcome: 'DUPLICATE',
            alertLevel: 'amber',
            message: 'Already checked in. Please wait before checking out.',
            event_name: event.event_name,
            student: tapStudent,
          },
        };
      }
      throw err;
    }
  }

  // State 3: Already has both time_in and time_out -> Completed
  if (existing.time_out) {
    return {
      status: 409,
      payload: {
        outcome: 'ALREADY_COMPLETED',
        alertLevel: 'amber',
        message: 'Attendance already completed for this event.',
        time_in: existing.time_in,
        time_out: existing.time_out,
        event_name: event.event_name,
        student: tapStudent,
      },
    };
  }

  // State 2: Has time_in and no time_out -> Check cooldown
  const nowStr = getManilaTimestamp();
  const nowMs = parseManilaTimestampMs(nowStr);
  const timeInMs = parseManilaTimestampMs(existing.time_in);
  const elapsedMs = Number.isFinite(nowMs) && Number.isFinite(timeInMs) ? nowMs - timeInMs : 0;
  const cooldownMs = safeCooldown * 60 * 1000;

  if (safeCooldown > 0 && elapsedMs < cooldownMs) {
    return {
      status: 409,
      payload: {
        outcome: 'DUPLICATE',
        alertLevel: 'amber',
        message: 'Already checked in. Please wait before checking out.',
        time_in: existing.time_in,
        remainingSeconds: Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000)),
        event_name: event.event_name,
        student: tapStudent,
      },
    };
  }

  await db.execute('UPDATE attendance_logs SET time_out = ? WHERE log_id = ?', [
    nowStr,
    existing.log_id,
  ]);

  const [totalRow, outRow] = await Promise.all([
    db.queryOne('SELECT COUNT(*) AS cnt FROM attendance_logs WHERE event_id = ?', [cleanEventId]),
    db.queryOne(
      'SELECT COUNT(*) AS cnt FROM attendance_logs WHERE event_id = ? AND time_out IS NOT NULL',
      [cleanEventId]
    ),
  ]);

  return {
    status: 200,
    payload: {
      action: 'CHECKED_OUT',
      outcome: 'CHECKOUT_SUCCESS',
      alertLevel: 'green',
      message: 'Time Out Verified & Recorded',
      log_id: existing.log_id,
      time_in: existing.time_in,
      time_out: nowStr,
      event_name: event.event_name,
      totalAttendees: Number(totalRow?.cnt ?? 0),
      totalCheckedOut: Number(outRow?.cnt ?? 0),
      student: tapStudent,
    },
  };
}

/**
 * Schedule-aware unified RFID scan handler.
 * Resolves 'checkin' vs 'checkout' from the event schedule (or manual overrideMode)
 * and delegates to processRfidScan or processRfidCheckout.
 */
export async function processScheduledScan({
  db,
  studentAdapter,
  eventId,
  rfidUid,
  verifiedBy = null,
  overrideMode = 'auto',
  checkoutLeadMinutes = 30,
  now = new Date(),
}) {
  const cleanEventId = Number(eventId);
  const cleanUid = String(rfidUid || '').trim();
  const normalizedOverride =
    overrideMode === 'checkin' || overrideMode === 'checkout' ? overrideMode : 'auto';

  if (!cleanEventId || !cleanUid) {
    return {
      status: 400,
      payload: {
        outcome: 'INVALID_REQUEST',
        alertLevel: 'red',
        resolvedMode: normalizedOverride === 'checkout' ? 'checkout' : 'checkin',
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
        resolvedMode: normalizedOverride === 'checkout' ? 'checkout' : 'checkin',
        message: 'Selected event does not exist.',
      },
    };
  }

  const resolvedMode = resolveEventScanMode(event, {
    checkoutLeadMinutes,
    overrideMode: normalizedOverride,
    now,
  });

  const delegated =
    resolvedMode === 'checkout'
      ? await processRfidCheckout({
          db,
          studentAdapter,
          eventId: cleanEventId,
          rfidUid: cleanUid,
        })
      : await processRfidScan({
          db,
          studentAdapter,
          eventId: cleanEventId,
          rfidUid: cleanUid,
          verifierUserId: verifiedBy,
        });

  const payload = { ...delegated.payload, resolvedMode };
  if (payload.outcome === 'SUCCESS') {
    payload.action = 'CHECKED_IN';
  } else if (payload.outcome === 'CHECKOUT_SUCCESS') {
    payload.action = 'CHECKED_OUT';
  }
  if (payload.log_id !== undefined || payload.time_in !== undefined || payload.time_out !== undefined) {
    payload.record = {
      log_id: payload.log_id ?? null,
      time_in: payload.time_in ?? null,
      time_out: payload.time_out ?? null,
    };
  }

  return {
    status: delegated.status,
    payload,
  };
}
