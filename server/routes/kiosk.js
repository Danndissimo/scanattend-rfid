import { Router } from 'express';
import { requireRole } from '../middleware.js';
import {
  getEventScheduleInfo,
  processRfidCheckout,
  processScheduledScan,
} from '../services/scanService.js';

export function createKioskRouter(db, studentAdapter) {
  const router = Router();

  async function buildLiveStatePayload(eventId) {
    const event = await db.queryOne('SELECT * FROM events WHERE event_id = ?', [eventId]);
    if (!event) return null;

    const schedule = getEventScheduleInfo(event);
    const [countRow, activeStudentsRow, recentLogs] = await Promise.all([
      db.queryOne('SELECT COUNT(*) AS cnt FROM attendance_logs WHERE event_id = ?', [eventId]),
      db.queryOne("SELECT COUNT(*) AS cnt FROM students WHERE status = 'Active'"),
      db.query(
        `SELECT
           a.log_id,
           a.event_id,
           a.student_id,
           a.rfid_uid,
           a.time_in,
           a.time_out,
           s.full_name,
           s.course,
           s.year_level,
           s.gender,
           s.profile_photo_url,
           u.full_name AS verified_by_name
         FROM attendance_logs a
         JOIN students s ON s.student_id = a.student_id
         LEFT JOIN users u ON u.user_id = a.verified_by
         WHERE a.event_id = ?
         ORDER BY COALESCE(a.time_out, a.time_in) DESC, a.log_id DESC
         LIMIT 30`,
        [eventId]
      ),
    ]);

    return {
      event: {
        ...event,
        autoScanMode: schedule.autoScanMode,
        checkoutWindowStart: schedule.checkoutWindowStart,
      },
      autoScanMode: schedule.autoScanMode,
      checkoutWindowStart: schedule.checkoutWindowStart,
      totalAttendees: Number(countRow?.cnt ?? 0),
      activeStudentsTotal: Number(activeStudentsRow?.cnt ?? 0),
      recentLogs,
    };
  }

  router.get('/state', requireRole('SAO_Admin'), async (req, res) => {
    const ongoingRows = await db.query(
      `SELECT
         e.*,
         COUNT(a.log_id) AS attendee_count
       FROM events e
       LEFT JOIN attendance_logs a ON a.event_id = e.event_id
       WHERE e.status = 'Ongoing'
       GROUP BY e.event_id
       ORDER BY e.event_date DESC, e.event_id DESC`
    );

    const events = ongoingRows.map((ev) => {
      const schedule = getEventScheduleInfo(ev);
      return {
        ...ev,
        autoScanMode: schedule.autoScanMode,
        checkoutWindowStart: schedule.checkoutWindowStart,
      };
    });

    const requestedEventId = Number(req.query?.eventId || 0);
    const targetEventId = requestedEventId || events[0]?.event_id || null;
    const live = targetEventId ? await buildLiveStatePayload(targetEventId) : null;

    return res.json({
      events,
      ...(live || {
        event: null,
        autoScanMode: 'checkin',
        checkoutWindowStart: null,
        totalAttendees: 0,
        activeStudentsTotal: 0,
        recentLogs: [],
      }),
    });
  });

  router.get('/events/:eventId/live', requireRole('SAO_Admin'), async (req, res) => {
    const eventId = Number(req.params.eventId);
    const live = await buildLiveStatePayload(eventId);
    if (!live) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    return res.json(live);
  });

  router.post('/scan', requireRole('SAO_Admin'), async (req, res) => {
    const { status, payload } = await processScheduledScan({
      db,
      studentAdapter,
      eventId: req.body?.eventId ?? req.body?.event_id,
      rfidUid: req.body?.rfidUid ?? req.body?.rfid_uid,
      verifiedBy: req.user.user_id,
      overrideMode: req.body?.overrideMode ?? req.body?.override_mode ?? 'auto',
    });
    return res.status(status).json(payload);
  });

  router.post('/checkout', requireRole('SAO_Admin'), async (req, res) => {
    const { status, payload } = await processRfidCheckout({
      db,
      studentAdapter,
      eventId: req.body?.event_id,
      rfidUid: req.body?.rfid_uid,
    });
    return res.status(status).json(payload);
  });

  return router;
}
