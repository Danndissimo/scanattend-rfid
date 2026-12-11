import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import mysql from 'mysql2/promise';
import {
  SEED_USERS,
  SEED_STUDENT_ACCOUNTS,
  SEED_STUDENTS,
  SEED_EVENTS,
  SEED_ATTENDANCE_LOGS,
  DEFAULT_STUDENT_PASSWORD,
  buildStudentUsername,
} from './seedData.js';
import { hashPassword } from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SQLITE_PATH = path.resolve(__dirname, '../data/scanattend_rfid.db');

export function isUniqueConstraintError(err) {
  if (!err) return false;
  if (err.code === 'ER_DUP_ENTRY') return true;
  if (err.code === 'ERR_SQLITE_ERROR' && String(err.message).includes('UNIQUE constraint failed')) {
    return true;
  }
  return String(err.message || '').toLowerCase().includes('unique');
}

function initSqliteSchema(sqliteDb) {
  sqliteDb.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('SAO_Admin', 'IT_Department')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      student_id TEXT PRIMARY KEY,
      rfid_uid TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      course TEXT NOT NULL,
      year_level INTEGER NOT NULL CHECK (year_level BETWEEN 1 AND 4),
      gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
      profile_photo_url TEXT,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_accounts (
      student_id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      event_id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_name TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK (event_type IN ('Seminar', 'Orientation', 'Cultural', 'Leadership', 'Assembly')),
      venue TEXT NOT NULL,
      event_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Upcoming' CHECK (status IN ('Upcoming', 'Ongoing', 'Completed')),
      target_audience TEXT DEFAULT 'All College Students',
      description TEXT,
      created_by INTEGER NOT NULL REFERENCES users(user_id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_logs (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
      rfid_uid TEXT NOT NULL,
      time_in TEXT NOT NULL DEFAULT (datetime('now')),
      time_out TEXT DEFAULT NULL,
      verified_by INTEGER NOT NULL REFERENCES users(user_id),
      UNIQUE (event_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS excused_absences (
      excuse_id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'Excused',
      reason TEXT NOT NULL,
      approved_by INTEGER NOT NULL REFERENCES users(user_id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (event_id, student_id)
    );

    CREATE INDEX IF NOT EXISTS idx_students_rfid_uid ON students(rfid_uid);
    CREATE INDEX IF NOT EXISTS idx_students_course_year ON students(course, year_level);
    CREATE INDEX IF NOT EXISTS idx_logs_event_time ON attendance_logs(event_id, time_in);
  `);

  // Non-destructive migration for existing local SQLite databases
  const eventCols = sqliteDb
    .prepare('PRAGMA table_info(events)')
    .all()
    .map((c) => c.name);
  if (!eventCols.includes('target_audience')) {
    sqliteDb.exec("ALTER TABLE events ADD COLUMN target_audience TEXT DEFAULT 'All College Students'");
  }
  if (!eventCols.includes('description')) {
    sqliteDb.exec('ALTER TABLE events ADD COLUMN description TEXT');
  }

  const logCols = sqliteDb
    .prepare('PRAGMA table_info(attendance_logs)')
    .all()
    .map((c) => c.name);
  if (!logCols.includes('time_out')) {
    sqliteDb.exec('ALTER TABLE attendance_logs ADD COLUMN time_out TEXT DEFAULT NULL');
  }

  // Non-destructive migration: replace legacy Event_Staff role with IT_Department
  const usersTableMeta = sqliteDb
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get();
  if (usersTableMeta && usersTableMeta.sql.includes("'Event_Staff'")) {
    sqliteDb.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE users_new (
        user_id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('SAO_Admin', 'IT_Department')),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users_new (user_id, full_name, email, password_hash, role, created_at)
      SELECT
        user_id,
        full_name,
        email,
        password_hash,
        CASE WHEN role = 'Event_Staff' THEN 'IT_Department' ELSE role END,
        created_at
      FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
      PRAGMA foreign_keys = ON;
    `);
    const itSeed = SEED_USERS.find((u) => u.role === 'IT_Department');
    if (itSeed) {
      sqliteDb
        .prepare(
          `UPDATE users
           SET full_name = ?, email = ?, password_hash = ?, role = ?
           WHERE email = 'event.staff@sscrm.edu.ph'`
        )
        .run(itSeed.full_name, itSeed.email, itSeed.password_hash, itSeed.role);
    }
  }
}

function seedSqliteIfEmpty(sqliteDb) {
  const userCount = sqliteDb.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount > 0) return;

  const insertUser = sqliteDb.prepare(
    'INSERT INTO users (user_id, full_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)'
  );
  for (const u of SEED_USERS) {
    insertUser.run(u.user_id, u.full_name, u.email, u.password_hash, u.role);
  }

  const insertStudent = sqliteDb.prepare(
    `INSERT INTO students (student_id, rfid_uid, full_name, course, year_level, gender, profile_photo_url, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of SEED_STUDENTS) {
    insertStudent.run(
      s.student_id,
      s.rfid_uid,
      s.full_name,
      s.course,
      s.year_level,
      s.gender,
      s.profile_photo_url,
      s.status
    );
  }

  const insertStudentAccount = sqliteDb.prepare(
    'INSERT INTO student_accounts (student_id, email, password_hash) VALUES (?, ?, ?)'
  );
  for (const account of SEED_STUDENT_ACCOUNTS) {
    insertStudentAccount.run(account.student_id, account.email, account.password_hash);
  }

  const insertEvent = sqliteDb.prepare(
    `INSERT INTO events (event_id, event_name, event_type, venue, event_date, start_time, end_time, status, target_audience, description, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const e of SEED_EVENTS) {
    insertEvent.run(
      e.event_id,
      e.event_name,
      e.event_type,
      e.venue,
      e.event_date,
      e.start_time,
      e.end_time,
      e.status,
      e.target_audience || 'All College Students',
      e.description || '',
      e.created_by
    );
  }

  const insertLog = sqliteDb.prepare(
    `INSERT INTO attendance_logs (event_id, student_id, rfid_uid, time_in, verified_by)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const l of SEED_ATTENDANCE_LOGS) {
    insertLog.run(l.event_id, l.student_id, l.rfid_uid, l.time_in, l.verified_by);
  }
}

function seedSqliteDemoStudentAccounts(sqliteDb) {
  if (process.env.NODE_ENV === 'production') return;

  // Replace legacy student.demo email with generated username format if still present
  sqliteDb
    .prepare("DELETE FROM student_accounts WHERE LOWER(email) = 'student.demo@sscrm.edu.ph'")
    .run();

  const existingAccounts = sqliteDb
    .prepare('SELECT student_id, email FROM student_accounts')
    .all();
  const existingByStudentId = new Set(existingAccounts.map((a) => a.student_id));
  const usedUsernames = new Set(existingAccounts.map((a) => String(a.email).toLowerCase()));

  const users = sqliteDb.prepare('SELECT email FROM users').all();
  for (const u of users) {
    usedUsernames.add(String(u.email).toLowerCase());
    usedUsernames.add(String(u.email).split('@')[0].toLowerCase());
  }

  const allStudents = sqliteDb
    .prepare('SELECT student_id, full_name FROM students ORDER BY rowid ASC')
    .all();

  const missingStudents = allStudents.filter((s) => !existingByStudentId.has(s.student_id));
  if (missingStudents.length === 0) return;

  const defaultHash = hashPassword(DEFAULT_STUDENT_PASSWORD);
  const insertAccount = sqliteDb.prepare(
    'INSERT OR IGNORE INTO student_accounts (student_id, email, password_hash) VALUES (?, ?, ?)'
  );

  for (const student of missingStudents) {
    const base = buildStudentUsername(student.full_name);
    let candidate = base;
    let suffix = 2;
    while (usedUsernames.has(candidate)) {
      candidate = `${base}${suffix}`;
      suffix += 1;
    }
    usedUsernames.add(candidate);
    insertAccount.run(student.student_id, candidate, defaultHash);
  }
}

export async function createDatabase(options = {}) {
  const driver = (options.driver || process.env.DB_DRIVER || 'sqlite').toLowerCase();

  if (driver === 'mysql') {
    const pool = mysql.createPool({
      host: options.host || process.env.MYSQL_HOST || '127.0.0.1',
      port: Number(options.port || process.env.MYSQL_PORT || 3306),
      user: options.user || process.env.MYSQL_USER || 'root',
      password: options.password ?? process.env.MYSQL_PASSWORD ?? '',
      database: options.database || process.env.MYSQL_DATABASE || 'scanattend_sscrm',
      waitForConnections: true,
      connectionLimit: 10,
      dateStrings: true,
    });

    // Verify MySQL connectivity immediately
    await pool.query('SELECT 1');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS student_accounts (
        student_id VARCHAR(20) NOT NULL PRIMARY KEY,
        email VARCHAR(150) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_student_accounts_email (email)
      )
    `);

    return {
      driver: 'mysql',
      async query(sql, params = []) {
        const [rows] = await pool.query(sql, params);
        return rows;
      },
      async queryOne(sql, params = []) {
        const [rows] = await pool.query(sql, params);
        return rows[0] || null;
      },
      async execute(sql, params = []) {
        const [result] = await pool.execute(sql, params);
        return {
          insertId: result.insertId ?? null,
          affectedRows: result.affectedRows ?? 0,
        };
      },
      async close() {
        await pool.end();
      },
    };
  }

  // Zero-config SQLite mode (supports :memory: for tests or file path for local dev)
  const sqlitePath = options.sqlitePath || process.env.SQLITE_PATH || DEFAULT_SQLITE_PATH;
  if (sqlitePath !== ':memory:') {
    fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  }

  const sqliteDb = new DatabaseSync(sqlitePath);
  initSqliteSchema(sqliteDb);
  seedSqliteIfEmpty(sqliteDb);
  seedSqliteDemoStudentAccounts(sqliteDb);

  return {
    driver: 'sqlite',
    async query(sql, params = []) {
      const stmt = sqliteDb.prepare(sql);
      return stmt.all(...params);
    },
    async queryOne(sql, params = []) {
      const stmt = sqliteDb.prepare(sql);
      return stmt.get(...params) || null;
    },
    async execute(sql, params = []) {
      const stmt = sqliteDb.prepare(sql);
      const info = stmt.run(...params);
      return {
        insertId: Number(info.lastInsertRowid ?? 0),
        affectedRows: Number(info.changes ?? 0),
      };
    },
    async close() {
      sqliteDb.close();
    },
  };
}
