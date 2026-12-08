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

    return res.json({
      selectedEvents,
      summary: {
        totalAttendees,
        unfilteredAttendees: allEventLogs.length,
        activeStudentsTotal,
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
    });
  });

  return router;
}
