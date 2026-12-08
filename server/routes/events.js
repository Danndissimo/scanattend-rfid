import { Router } from 'express';
import { requireRole } from '../middleware.js';

const VALID_TYPES = ['Seminar', 'Orientation', 'Cultural', 'Leadership', 'Assembly'];
const VALID_STATUSES = ['Upcoming', 'Ongoing', 'Completed'];

export function createEventsRouter(db) {
  const router = Router();

  router.get('/', requireRole('SAO_Admin', 'Event_Staff'), async (_req, res) => {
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
         e.created_by,
         e.created_at,
         u.full_name AS created_by_name,
         COUNT(a.log_id) AS attendee_count
       FROM events e
       LEFT JOIN users u ON u.user_id = e.created_by
       LEFT JOIN attendance_logs a ON a.event_id = e.event_id
       GROUP BY e.event_id
       ORDER BY
         CASE e.status WHEN 'Ongoing' THEN 0 WHEN 'Upcoming' THEN 1 ELSE 2 END,
         e.event_date DESC,
         e.event_id DESC`
    );

    return res.json({ events });
  });

  router.post('/', requireRole('SAO_Admin'), async (req, res) => {
    const {
      event_name,
      event_type,
      venue,
      event_date,
      start_time,
      end_time,
      status,
      target_audience,
      description,
    } = req.body || {};

    if (!event_name?.trim() || !venue?.trim() || !event_date || !start_time || !end_time) {
      return res.status(400).json({
        error: 'event_name, venue, event_date, start_time, and end_time are required.',
      });
    }

    if (!VALID_TYPES.includes(event_type)) {
      return res.status(400).json({ error: `Invalid event_type. Use: ${VALID_TYPES.join(', ')}` });
    }

    const nextStatus = VALID_STATUSES.includes(status) ? status : 'Upcoming';

    const result = await db.execute(
      `INSERT INTO events (event_name, event_type, venue, event_date, start_time, end_time, status, target_audience, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        event_name.trim(),
        event_type,
        venue.trim(),
        event_date,
        start_time,
        end_time,
        nextStatus,
        target_audience?.trim() || 'All College Students',
        description?.trim() || '',
        req.user.user_id,
      ]
    );

    const created = await db.queryOne('SELECT * FROM events WHERE event_id = ?', [result.insertId]);
    return res.status(201).json({ event: { ...created, attendee_count: 0 } });
  });

  router.put('/:eventId', requireRole('SAO_Admin'), async (req, res) => {
    const eventId = Number(req.params.eventId);
    const existing = await db.queryOne('SELECT * FROM events WHERE event_id = ?', [eventId]);
    if (!existing) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const patch = req.body || {};
    const nextType = patch.event_type ?? existing.event_type;
    const nextStatus = patch.status ?? existing.status;

    if (!VALID_TYPES.includes(nextType)) {
      return res.status(400).json({ error: 'Invalid event_type.' });
    }
    if (!VALID_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }

    await db.execute(
      `UPDATE events
       SET event_name = ?, event_type = ?, venue = ?, event_date = ?, start_time = ?, end_time = ?, status = ?, target_audience = ?, description = ?
       WHERE event_id = ?`,
      [
        patch.event_name?.trim() || existing.event_name,
        nextType,
        patch.venue?.trim() || existing.venue,
        patch.event_date || existing.event_date,
        patch.start_time || existing.start_time,
        patch.end_time || existing.end_time,
        nextStatus,
        patch.target_audience !== undefined ? String(patch.target_audience).trim() : existing.target_audience,
        patch.description !== undefined ? String(patch.description).trim() : existing.description,
        eventId,
      ]
    );

    const updated = await db.queryOne(
      `SELECT e.*, COUNT(a.log_id) AS attendee_count
       FROM events e
       LEFT JOIN attendance_logs a ON a.event_id = e.event_id
       WHERE e.event_id = ?
       GROUP BY e.event_id`,
      [eventId]
    );
    return res.json({ event: updated });
  });

  router.delete('/:eventId', requireRole('SAO_Admin'), async (req, res) => {
    const eventId = Number(req.params.eventId);
    const result = await db.execute('DELETE FROM events WHERE event_id = ?', [eventId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    return res.json({ ok: true });
  });

  return router;
}
