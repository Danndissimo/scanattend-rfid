import { Router } from 'express';
import { requireRole } from '../middleware.js';

const COURSE_AUDIENCE_NAMES = {
  BSIT: ['bs in information technology'],
  BSCS: ['bs in computer science'],
  BSA: ['bs in accountancy'],
  BSHM: ['bs in hospitality management'],
};

function isEligibleForEvent(targetAudience, course) {
  const audience = String(targetAudience || '').trim().toLowerCase();
  if (!audience) return true;
  if (
    audience.includes('all college') ||
    audience.includes('all student') ||
    audience.includes('all sebastinian') ||
    audience.includes('all interested')
  ) {
    return true;
  }

  const normalizedCourse = String(course || '').trim().toUpperCase();
  if (normalizedCourse && audience.includes(normalizedCourse.toLowerCase())) return true;

  if (normalizedCourse === 'BSHM' && /track\s*[12]/i.test(audience)) return false;
  if (normalizedCourse === 'BSBA' && audience.includes('major in')) return false;

  return (COURSE_AUDIENCE_NAMES[normalizedCourse] || []).some((name) =>
    audience.includes(name)
  );
}

export function createStudentPortalRouter(db, studentAdapter) {
  const router = Router();

  router.get('/attendance', requireRole('Student'), async (req, res) => {
    const student = await studentAdapter.findByStudentId(req.user.student_id);
    if (!student || student.status !== 'Active') {
      return res.status(404).json({ error: 'Student record not found or inactive.' });
    }

    const eventRows = await db.query(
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
         a.time_in,
         ex.status AS excuse_status,
         ex.reason AS excuse_reason
       FROM events e
       LEFT JOIN attendance_logs a
         ON a.event_id = e.event_id AND a.student_id = ?
       LEFT JOIN excused_absences ex
         ON ex.event_id = e.event_id AND ex.student_id = ?
       ORDER BY e.event_date DESC, e.event_id DESC`,
      [student.student_id, student.student_id]
    );

    const events = eventRows.map((event) => {
      const eligible = isEligibleForEvent(event.target_audience, student.course);
      let attendance_status = 'Not Applicable';
      if (event.time_in) {
        attendance_status = 'Present';
      } else if (eligible && event.excuse_status) {
        attendance_status = 'Excused';
      } else if (eligible && event.status === 'Completed') {
        attendance_status = 'Absent';
      } else if (eligible && event.status === 'Ongoing') {
        attendance_status = 'In Progress';
      } else if (eligible && event.status === 'Upcoming') {
        attendance_status = 'Upcoming';
      }

      return { ...event, eligible, attendance_status };
    });

    const completedEligibleEvents = events.filter(
      (event) => event.eligible && event.status === 'Completed'
    ).length;
    const attendedEvents = events.filter(
      (event) => event.eligible && event.status === 'Completed' && event.time_in
    ).length;
    const excusedEvents = events.filter(
      (event) =>
        event.eligible && event.status === 'Completed' && !event.time_in && Boolean(event.excuse_status)
    ).length;
    const absences = completedEligibleEvents - attendedEvents - excusedEvents;

    return res.json({
      student: {
        student_id: student.student_id,
        full_name: student.full_name,
        course: student.course,
        year_level: student.year_level,
        profile_photo_url: student.profile_photo_url,
      },
      events,
      summary: {
        completedEligibleEvents,
        attendedEvents,
        absences,
        attendanceRatePct:
          completedEligibleEvents > 0
            ? Math.round((attendedEvents / completedEligibleEvents) * 1000) / 10
            : 0,
      },
    });
  });

  return router;
}
