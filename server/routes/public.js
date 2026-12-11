import { Router } from 'express';
import {
  getEventScheduleInfo,
  processRfidCheckout,
  processRfidScan,
  processScheduledScan,
} from '../services/scanService.js';

export function createPublicRouter(db, studentAdapter) {
  const router = Router();

  // Lists active Ongoing events for the standalone Student RFID Check-In station
  router.get('/events', async (_req, res) => {
    const events = await db.query(
      `SELECT
         e.event_id,
         e.event_name,
         e.event_type,
         e.venue,
         e.event_date,
         e.start_time,
         e.end_time,
         e.status,
         e.target_audience,
         e.description,
         COUNT(a.log_id) AS attendee_count
       FROM events e
       LEFT JOIN attendance_logs a ON a.event_id = e.event_id
       WHERE e.status = 'Ongoing'
       GROUP BY e.event_id
       ORDER BY e.event_date DESC, e.event_id DESC`
    );

    const enrichedEvents = events.map((ev) => {
      const schedule = getEventScheduleInfo(ev);
      return {
        ...ev,
        autoScanMode: schedule.autoScanMode,
        checkoutWindowStart: schedule.checkoutWindowStart,
      };
    });

    return res.json({ events: enrichedEvents });
  });

  // Schedule-aware unified scan endpoint (resolves auto check-in/out or honors overrideMode)
  router.post('/scan', async (req, res) => {
    const { status, payload } = await processScheduledScan({
      db,
      studentAdapter,
      eventId: req.body?.eventId ?? req.body?.event_id,
      rfidUid: req.body?.rfidUid ?? req.body?.rfid_uid,
      verifiedBy: req.user?.user_id ?? null,
      overrideMode: req.body?.overrideMode ?? req.body?.override_mode ?? 'auto',
    });
    return res.status(status).json(payload);
  });

  // Direct student RFID self-check-in endpoint writing directly to attendance_logs
  router.post('/checkin', async (req, res) => {
    const { status, payload } = await processRfidScan({
      db,
      studentAdapter,
      eventId: req.body?.event_id,
      rfidUid: req.body?.rfid_uid,
      verifierUserId: req.user?.user_id ?? null,
    });
    return res.status(status).json(payload);
  });

  // Direct student RFID self-check-out endpoint updating time_out in attendance_logs
  router.post('/checkout', async (req, res) => {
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
