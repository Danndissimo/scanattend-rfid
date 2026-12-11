import { Router } from 'express';
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from '../security.js';

export function createAuthRouter(db, studentAdapter) {
  const router = Router();

  router.post('/login', async (req, res) => {
    const identifier = String(req.body?.username ?? req.body?.email ?? '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const staffUsers = await db.query(
      'SELECT user_id, full_name, email, password_hash, role FROM users'
    );
    const user = staffUsers.find((u) => {
      const fullEmail = String(u.email || '').toLowerCase();
      const emailUser = fullEmail.split('@')[0];
      return fullEmail === identifier || emailUser === identifier;
    });

    if (user) {
      if (!verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }

      const token = signSessionToken(user);
      res.cookie(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 1000 * 60 * 60 * 12,
      });

      return res.json({
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          role: user.role,
        },
        system: studentAdapter.getAdapterInfo(),
      });
    }

    let account = await db.queryOne(
      'SELECT student_id, email, password_hash FROM student_accounts WHERE LOWER(email) = ?',
      [identifier]
    );
    if (!account && !identifier.includes('@')) {
      const allAccounts = await db.query(
        'SELECT student_id, email, password_hash FROM student_accounts'
      );
      account =
        allAccounts.find(
          (a) => String(a.email || '').split('@')[0].toLowerCase() === identifier
        ) || null;
    }

    if (!account || !verifyPassword(password, account.password_hash)) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const student = await studentAdapter.findByStudentId(account.student_id);
    if (!student || student.status !== 'Active') {
      return res.status(401).json({ error: 'This student account is not active.' });
    }

    const studentUser = {
      user_id: null,
      student_id: student.student_id,
      full_name: student.full_name,
      email: account.email,
      role: 'Student',
    };
    const token = signSessionToken(studentUser);
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 1000 * 60 * 60 * 12,
    });

    return res.json({
      user: {
        ...studentUser,
      },
      system: studentAdapter.getAdapterInfo(),
    });
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return res.json({ ok: true });
  });

  router.get('/me', (req, res) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    return res.json({
      user: {
        user_id: req.user.user_id,
        full_name: req.user.full_name,
        email: req.user.email,
        role: req.user.role,
        ...(req.user.student_id ? { student_id: req.user.student_id } : {}),
      },
      system: studentAdapter.getAdapterInfo(),
    });
  });

  return router;
}
