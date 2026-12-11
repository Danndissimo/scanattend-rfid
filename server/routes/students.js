import { Router } from 'express';
import { requireRole } from '../middleware.js';
import { isUniqueConstraintError } from '../db.js';
import { hashPassword } from '../security.js';

export function createStudentsRouter(studentAdapter, db) {
  const router = Router();

  router.get('/adapter-status', requireRole('IT_Department'), (_req, res) => {
    return res.json(studentAdapter.getAdapterInfo());
  });

  router.get('/', requireRole('SAO_Admin', 'IT_Department'), async (req, res) => {
    const students = await studentAdapter.listStudents({
      course: req.query.course,
      year_level: req.query.year_level,
      gender: req.query.gender,
      status: req.query.status,
      search: req.query.search,
    });
    return res.json({
      students,
      adapter: studentAdapter.getAdapterInfo(),
    });
  });

  router.get('/:studentId/account', requireRole('IT_Department'), async (req, res) => {
    const studentId = decodeURIComponent(req.params.studentId);
    const student = await studentAdapter.findByStudentId(studentId);
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const account = await db.queryOne(
      'SELECT email FROM student_accounts WHERE student_id = ?',
      [studentId]
    );
    return res.json({ account });
  });

  router.put('/:studentId/account', requireRole('IT_Department'), async (req, res) => {
    const studentId = decodeURIComponent(req.params.studentId);
    const student = await studentAdapter.findByStudentId(studentId);
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const email = String(req.body?.username ?? req.body?.email ?? '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');
    if (
      !/^[a-z0-9._-]+(@[a-z0-9.-]+\.[a-z]{2,})?$/.test(email) ||
      email.length < 3 ||
      email.length > 150
    ) {
      return res.status(400).json({ error: 'Provide a valid student username.' });
    }
    if (password.length < 10) {
      return res.status(400).json({ error: 'Temporary password must be at least 10 characters.' });
    }

    const staffUsers = await db.query('SELECT user_id, email FROM users');
    const identifierPrefix = email.split('@')[0];
    const existingUser = staffUsers.find((u) => {
      const uEmail = String(u.email || '').toLowerCase();
      return uEmail === email || uEmail.split('@')[0] === identifierPrefix;
    });
    const existingAccount = await db.queryOne(
      'SELECT student_id FROM student_accounts WHERE LOWER(email) = ?',
      [email]
    );
    if (existingUser || (existingAccount && existingAccount.student_id !== studentId)) {
      return res.status(409).json({ error: 'That username is already assigned to an account.' });
    }

    const currentAccount = await db.queryOne(
      'SELECT student_id FROM student_accounts WHERE student_id = ?',
      [studentId]
    );

    try {
      if (currentAccount) {
        await db.execute(
          'UPDATE student_accounts SET email = ?, password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE student_id = ?',
          [email, hashPassword(password), studentId]
        );
      } else {
        await db.execute(
          'INSERT INTO student_accounts (student_id, email, password_hash) VALUES (?, ?, ?)',
          [studentId, email, hashPassword(password)]
        );
      }
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return res.status(409).json({ error: 'That email address is already assigned to an account.' });
      }
      throw err;
    }

    return res.json({ account: { email } });
  });

  router.post('/', requireRole('SAO_Admin', 'IT_Department'), async (req, res) => {
    const {
      student_id,
      rfid_uid,
      full_name,
      course,
      year_level,
      gender,
      profile_photo_url,
      status,
    } = req.body || {};

    const cleanId = String(student_id || '').trim();
    const cleanUid = String(rfid_uid || '').trim();
    const cleanName = String(full_name || '').trim();
    const cleanCourse = String(course || '').trim().toUpperCase();
    const parsedYear = Number(year_level);

    if (!cleanId || !cleanUid || !cleanName || !cleanCourse || ![1, 2, 3, 4].includes(parsedYear)) {
      return res.status(400).json({
        error:
          'Required fields: student_id, rfid_uid, full_name, course, and year_level (1-4).',
      });
    }

    if (!['Male', 'Female', 'Other'].includes(gender)) {
      return res.status(400).json({ error: 'Gender must be Male, Female, or Other.' });
    }

    try {
      const created = await studentAdapter.createStudent({
        student_id: cleanId,
        rfid_uid: cleanUid,
        full_name: cleanName,
        course: cleanCourse,
        year_level: parsedYear,
        gender,
        profile_photo_url: profile_photo_url || '',
        status: status === 'Inactive' ? 'Inactive' : 'Active',
      });
      return res.status(201).json({ student: created });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return res.status(409).json({
          error: 'A student with this Student Number or RFID Card UID already exists.',
        });
      }
      throw err;
    }
  });

  router.put('/:studentId', requireRole('SAO_Admin', 'IT_Department'), async (req, res) => {
    const studentId = decodeURIComponent(req.params.studentId);
    const patch = { ...req.body };

    if (patch.course !== undefined) {
      patch.course = String(patch.course).trim().toUpperCase();
    }
    if (patch.rfid_uid !== undefined) {
      patch.rfid_uid = String(patch.rfid_uid).trim();
    }
    if (patch.year_level !== undefined && ![1, 2, 3, 4].includes(Number(patch.year_level))) {
      return res.status(400).json({ error: 'year_level must be between 1 and 4.' });
    }

    try {
      const updated = await studentAdapter.updateStudent(studentId, patch);
      if (!updated) {
        return res.status(404).json({ error: 'Student not found.' });
      }
      return res.json({ student: updated });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return res.status(409).json({
          error: 'That RFID Card UID is already assigned to another student.',
        });
      }
      throw err;
    }
  });

  router.delete('/:studentId', requireRole('IT_Department'), async (req, res) => {
    const studentId = decodeURIComponent(req.params.studentId);
    const deleted = await studentAdapter.deleteStudent(studentId);
    if (!deleted) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    await db.execute('DELETE FROM student_accounts WHERE student_id = ?', [studentId]);
    return res.json({ ok: true });
  });

  router.post('/bulk-import', requireRole('SAO_Admin', 'IT_Department'), async (req, res) => {
    const records = Array.isArray(req.body?.records) ? req.body.records : null;
    if (!records || records.length === 0) {
      return res.status(400).json({
        error: 'Provide a non-empty records array parsed from CSV.',
      });
    }

    const summary = await studentAdapter.bulkUpsertStudents(records);
    return res.json(summary);
  });

  return router;
}
