import { Router } from 'express';
import { requireRole } from '../middleware.js';

function floorTo15MinLabel(timeInStr) {
  const raw = String(timeInStr || '').replace('T', ' ');
  const timePart = raw.split(' ')[1] || raw;
  const [hhStr = '00', mmStr = '00'] = timePart.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return '00:00';
  const bucketMin = Math.floor(mm / 15) * 15;
  return `${String(hh).padStart(2, '0')}:${String(bucketMin).padStart(2, '0')}`;
}

export function createAnalyticsRouter(db) {
  const router = Router();

  router.get('/events', requireRole('SAO_Admin'), async (req, res) => {
    const rawIds = String(req.query.eventIds || req.query.eventId || '').trim();
    let selectedEventIds = rawIds
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);

    const allEvents = await db.query(
      'SELECT * FROM events ORDER BY event_date DESC, event_id DESC'
    );

    if (selectedEventIds.length === 0 && allEvents.length > 0) {
      const ongoing = allEvents.find((e) => e.status === 'Ongoing') || allEvents[0];
      selectedEventIds = [ongoing.event_id];
    }

    if (selectedEventIds.length === 0) {
      return res.json({
        selectedEvents: [],
        summary: {
          totalAttendees: 0,
          unfilteredAttendees: 0,
          activeStudentsTotal: 0,
          turnoutRatePct: 0,
          genderBreakdown: {
            Male: { count: 0, pct: 0 },
            Female: { count: 0, pct: 0 },
            Other: { count: 0, pct: 0 },
          },
          topCourse: null,
          peakInterval: null,
        },
        byCourseAndYear: [],
        timeline15Min: [],
        eventComparison: [],
        attendees: [],
        absentStudents: [],
      });
    }

    const placeholders = selectedEventIds.map(() => '?').join(', ');
    const selectedEvents = await db.query(
      `SELECT * FROM events WHERE event_id IN (${placeholders}) ORDER BY event_date DESC, event_id DESC`,
      selectedEventIds
    );

    const activeRow = await db.queryOne(
      "SELECT COUNT(*) AS cnt FROM students WHERE status = 'Active'"
    );
    const activeStudentsTotal = Number(activeRow?.cnt ?? 0);

    // Fetch all logs for selected events so we can report both baseline and filtered counts
    const allEventLogs = await db.query(
      `SELECT
         a.log_id,
         a.event_id,
         e.event_name,
         e.event_type,
         e.venue,
         e.event_date,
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
       JOIN events e ON e.event_id = a.event_id
       JOIN students s ON s.student_id = a.student_id
       LEFT JOIN users u ON u.user_id = a.verified_by
       WHERE a.event_id IN (${placeholders})
       ORDER BY a.time_in ASC, a.log_id ASC`,
      selectedEventIds
    );

    const filterCourse = String(req.query.course || 'ALL').trim().toUpperCase();
    const filterYear = String(req.query.year_level || 'ALL').trim();
    const filterGender = String(req.query.gender || 'ALL').trim();
    const filterSearch = String(req.query.search || '').trim().toLowerCase();

    const filteredLogs = allEventLogs.filter((row) => {
      if (filterCourse !== 'ALL' && row.course.toUpperCase() !== filterCourse) return false;
      if (filterYear !== 'ALL' && Number(row.year_level) !== Number(filterYear)) return false;
      if (filterGender !== 'ALL' && row.gender !== filterGender) return false;
      if (filterSearch) {
        const hay = `${row.full_name} ${row.student_id} ${row.rfid_uid} ${row.course}`.toLowerCase();
        if (!hay.includes(filterSearch)) return false;
      }
      return true;
    });

    const totalAttendees = filteredLogs.length;

    // Gender breakdown
    const genderCounts = { Male: 0, Female: 0, Other: 0 };
    const courseCounts = new Map();
    const courseYearMap = new Map();
    const timelineMap = new Map();

    for (const row of filteredLogs) {
      if (genderCounts[row.gender] !== undefined) {
        genderCounts[row.gender] += 1;
      } else {
        genderCounts.Other += 1;
      }

      courseCounts.set(row.course, (courseCounts.get(row.course) || 0) + 1);

      if (!courseYearMap.has(row.course)) {
        courseYearMap.set(row.course, { course: row.course, y1: 0, y2: 0, y3: 0, y4: 0, total: 0 });
      }
      const cy = courseYearMap.get(row.course);
      const yKey = `y${row.year_level}`;
      if (cy[yKey] !== undefined) cy[yKey] += 1;
      cy.total += 1;

      const bucket = floorTo15MinLabel(row.time_in);
      timelineMap.set(bucket, (timelineMap.get(bucket) || 0) + 1);
    }

    const pct = (count) =>
      totalAttendees > 0 ? Math.round((count / totalAttendees) * 1000) / 10 : 0;

    const genderBreakdown = {
      Male: { count: genderCounts.Male, pct: pct(genderCounts.Male) },
      Female: { count: genderCounts.Female, pct: pct(genderCounts.Female) },
      Other: { count: genderCounts.Other, pct: pct(genderCounts.Other) },
    };

    let topCourse = null;
    for (const [course, count] of courseCounts.entries()) {
      if (!topCourse || count > topCourse.count) {
        topCourse = { course, count, pct: pct(count) };
      }
    }

    const timeline15Min = Array.from(timelineMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([interval, count]) => ({ interval, count }));

    let peakInterval = null;
    for (const item of timeline15Min) {
      if (!peakInterval || item.count > peakInterval.count) {
        peakInterval = item;
      }
    }

    const byCourseAndYear = Array.from(courseYearMap.values()).sort(
      (a, b) => b.total - a.total || a.course.localeCompare(b.course)
    );

    const eventComparison = selectedEvents.map((ev) => {
      const evLogs = filteredLogs.filter((l) => l.event_id === ev.event_id);
      return {
        event_id: ev.event_id,
        event_name: ev.event_name,
        event_type: ev.event_type,
        event_date: ev.event_date,
        total: evLogs.length,
        male: evLogs.filter((l) => l.gender === 'Male').length,
        female: evLogs.filter((l) => l.gender === 'Female').length,
        other: evLogs.filter((l) => l.gender === 'Other').length,
      };
    });

    const absentRows = await db.query(
      `SELECT
         e.event_id,
         e.event_name,
         e.event_date,
         s.student_id,
         s.full_name,
         s.course,
         s.year_level,
         s.gender,
         s.profile_photo_url,
         ex.excuse_id,
         ex.status AS excuse_status,
         ex.reason AS excuse_reason,
         u.full_name AS approved_by_name
       FROM events e
       JOIN students s ON s.status = 'Active'
       LEFT JOIN attendance_logs a
         ON a.event_id = e.event_id AND a.student_id = s.student_id
       LEFT JOIN excused_absences ex
         ON ex.event_id = e.event_id AND ex.student_id = s.student_id
       LEFT JOIN users u
         ON u.user_id = ex.approved_by
       WHERE e.event_id IN (${placeholders})
         AND a.log_id IS NULL
       ORDER BY e.event_date DESC, s.course ASC, s.year_level DESC, s.full_name ASC`,
      selectedEventIds
    );

    const absentStudents = absentRows.filter((row) => {
      if (filterCourse !== 'ALL' && row.course.toUpperCase() !== filterCourse) return false;
      if (filterYear !== 'ALL' && Number(row.year_level) !== Number(filterYear)) return false;
      if (filterGender !== 'ALL' && row.gender !== filterGender) return false;
      if (filterSearch) {
        const hay = `${row.full_name} ${row.student_id} ${row.course}`.toLowerCase();
        if (!hay.includes(filterSearch)) return false;
      }
      return true;
    });

    const excusedCount = absentStudents.filter((s) => Boolean(s.excuse_status)).length;

    return res.json({
      selectedEvents,
      summary: {
        totalAttendees,
        unfilteredAttendees: allEventLogs.length,
        activeStudentsTotal,
        excusedCount,
        turnoutRatePct:
          activeStudentsTotal > 0 && selectedEvents.length === 1
            ? Math.round((allEventLogs.length / activeStudentsTotal) * 1000) / 10
            : 0,
        genderBreakdown,
        topCourse,
        peakInterval,
      },
      byCourseAndYear,
      timeline15Min,
      eventComparison,
      attendees: filteredLogs,
      absentStudents,
    });
  });

  // Mark or update an absent student as Excused (with formal status & excuse letter reason)
  router.put('/excuses', requireRole('SAO_Admin'), async (req, res) => {
    const eventId = Number(req.body?.event_id);
    const studentId = String(req.body?.student_id || '').trim();
    const status = String(req.body?.status || 'Excused').trim() || 'Excused';
    const reason = String(req.body?.reason || '').trim();

    if (!eventId || !studentId || !reason) {
      return res.status(400).json({
        error: 'event_id, student_id, and an excuse reason/formality are required.',
      });
    }
    if (status.length > 60 || reason.length > 255) {
      return res.status(400).json({ error: 'Status or reason exceeds maximum length.' });
    }

    const event = await db.queryOne('SELECT event_id FROM events WHERE event_id = ?', [eventId]);
    if (!event) return res.status(404).json({ error: 'Event not found.' });

    const student = await db.queryOne('SELECT student_id FROM students WHERE student_id = ?', [
      studentId,
    ]);
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const existingTap = await db.queryOne(
      'SELECT log_id FROM attendance_logs WHERE event_id = ? AND student_id = ?',
      [eventId, studentId]
    );
    if (existingTap) {
      return res.status(409).json({
        error: 'Student already checked in to this event and cannot be marked excused.',
      });
    }

    const existingExcuse = await db.queryOne(
      'SELECT excuse_id FROM excused_absences WHERE event_id = ? AND student_id = ?',
      [eventId, studentId]
    );

    if (existingExcuse) {
      await db.execute(
        `UPDATE excused_absences
         SET status = ?, reason = ?, approved_by = ?, updated_at = CURRENT_TIMESTAMP
         WHERE excuse_id = ?`,
        [status, reason, req.user.user_id, existingExcuse.excuse_id]
      );
    } else {
      await db.execute(
        `INSERT INTO excused_absences (event_id, student_id, status, reason, approved_by)
         VALUES (?, ?, ?, ?, ?)`,
        [eventId, studentId, status, reason, req.user.user_id]
      );
    }

    const saved = await db.queryOne(
      `SELECT ex.*, u.full_name AS approved_by_name
       FROM excused_absences ex
       LEFT JOIN users u ON u.user_id = ex.approved_by
       WHERE ex.event_id = ? AND ex.student_id = ?`,
      [eventId, studentId]
    );

    return res.json({ excuse: saved });
  });

  router.delete('/excuses/:eventId/:studentId', requireRole('SAO_Admin'), async (req, res) => {
    const eventId = Number(req.params.eventId);
    const studentId = decodeURIComponent(req.params.studentId);
    const result = await db.execute(
      'DELETE FROM excused_absences WHERE event_id = ? AND student_id = ?',
      [eventId, studentId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Excused absence record not found.' });
    }
    return res.json({ ok: true });
  });

  return router;
}
