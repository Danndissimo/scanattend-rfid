import { Router } from 'express';
import { requireRole } from '../middleware.js';
import { processRfidCheckout, processRfidScan } from '../services/scanService.js';

export function createKioskRouter(db, studentAdapter) {
  const router = Router();

  router.get('/events/:eventId/live', requireRole('SAO_Admin'), async (req, res) => {
    const eventId = Number(req.params.eventId);
    const event = await db.queryOne('SELECT * FROM events WHERE event_id = ?', [eventId]);
    if (!event) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const countRow = await db.queryOne(
      'SELECT COUNT(*) AS cnt FROM attendance_logs WHERE event_id = ?',
      [eventId]
    );
    const activeStudentsRow = await db.queryOne(
      "SELECT COUNT(*) AS cnt FROM students WHERE status = 'Active'"
    );

    const recentLogs = await db.query(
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
       ORDER BY a.time_in DESC, a.log_id DESC
       LIMIT 30`,
      [eventId]
    );

    return res.json({
      event,
      totalAttendees: Number(countRow?.cnt ?? 0),
      activeStudentsTotal: Number(activeStudentsRow?.cnt ?? 0),
      recentLogs,
    });
  });

  router.post('/scan', requireRole('SAO_Admin'), async (req, res) => {
    const { status, payload } = await processRfidScan({
      db,
      studentAdapter,
      eventId: req.body?.event_id,
      rfidUid: req.body?.rfid_uid,
      verifierUserId: req.user.user_id,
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
