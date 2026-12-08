/**
 * ============================================================================
 * Student Directory Adapter (Modular School Server Integration Layer)
 * ============================================================================
 *
 * Purpose:
 *   Decouples ScanAttend's RFID Kiosk, Student Registry, and SAO Analytics
 *   from the underlying student data source.
 *
 * Current Mode (`STUDENT_DIRECTORY_SOURCE=local`):
 *   Reads and writes directly to the local `students` table (MySQL / SQLite).
 *   This allows the Student Affairs Office (SAO) to run ScanAttend immediately
 *   using local database storage and bulk CSV imports without depending on the
 *   main San Sebastian College-Recoletos Registrar server.
 *
 * Future School Server Integration (`STUDENT_DIRECTORY_SOURCE=registrar_api`):
 *   To connect ScanAttend to the central SSC-R Registrar / MIS API:
 *     1. Set `STUDENT_DIRECTORY_SOURCE=registrar_api` in `.env`
 *     2. Configure `REGISTRAR_API_BASE_URL` and `REGISTRAR_API_KEY`
 *     3. Implement or point `RegistrarApiStudentAdapter` to the Registrar
 *        endpoints (e.g., GET /students/by-rfid/:uid, GET /students/:id).
 *   Notice that NONE of the Kiosk, Attendance, or Analytics route handlers need
 *   to change because they exclusively call this adapter's interface.
 * ============================================================================
 */

class LocalStudentDirectoryAdapter {
  constructor(db) {
    this.db = db;
    this.sourceName = 'local_database';
  }

  getAdapterInfo() {
    return {
      source: this.sourceName,
      driver: this.db.driver,
      registrarConnected: false,
      description:
        'Reading from local ScanAttend students table (server-ready adapter active).',
    };
  }

  async findByRfidUid(rfidUid) {
    return this.db.queryOne(
      `SELECT student_id, rfid_uid, full_name, course, year_level, gender, profile_photo_url, status
       FROM students
       WHERE rfid_uid = ?`,
      [rfidUid]
    );
  }

  async findByStudentId(studentId) {
    return this.db.queryOne(
      `SELECT student_id, rfid_uid, full_name, course, year_level, gender, profile_photo_url, status
       FROM students
       WHERE student_id = ?`,
      [studentId]
    );
  }

  async listStudents(filters = {}) {
    const clauses = [];
    const params = [];

    if (filters.course && filters.course !== 'ALL') {
      clauses.push('course = ?');
      params.push(filters.course);
    }
    if (filters.year_level && filters.year_level !== 'ALL') {
      clauses.push('year_level = ?');
      params.push(Number(filters.year_level));
    }
    if (filters.gender && filters.gender !== 'ALL') {
      clauses.push('gender = ?');
      params.push(filters.gender);
    }
    if (filters.status && filters.status !== 'ALL') {
      clauses.push('status = ?');
      params.push(filters.status);
    }
    if (filters.search) {
      clauses.push('(student_id LIKE ? OR full_name LIKE ? OR rfid_uid LIKE ? OR course LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term, term);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return this.db.query(
      `SELECT student_id, rfid_uid, full_name, course, year_level, gender, profile_photo_url, status
       FROM students
       ${whereSql}
       ORDER BY course ASC, year_level DESC, full_name ASC`,
      params
    );
  }

  async createStudent(student) {
    const photoUrl =
      student.profile_photo_url?.trim() ||
      `/api/avatars/${encodeURIComponent(student.student_id)}`;

    await this.db.execute(
      `INSERT INTO students (student_id, rfid_uid, full_name, course, year_level, gender, profile_photo_url, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        student.student_id,
        student.rfid_uid,
        student.full_name,
        student.course,
        Number(student.year_level),
        student.gender,
        photoUrl,
        student.status || 'Active',
      ]
    );

    return this.findByStudentId(student.student_id);
  }

  async updateStudent(studentId, patch) {
    const existing = await this.findByStudentId(studentId);
    if (!existing) return null;

    const next = {
      rfid_uid: patch.rfid_uid ?? existing.rfid_uid,
      full_name: patch.full_name ?? existing.full_name,
      course: patch.course ?? existing.course,
      year_level: patch.year_level !== undefined ? Number(patch.year_level) : existing.year_level,
      gender: patch.gender ?? existing.gender,
      profile_photo_url:
        patch.profile_photo_url !== undefined
          ? patch.profile_photo_url || `/api/avatars/${encodeURIComponent(studentId)}`
          : existing.profile_photo_url,
      status: patch.status ?? existing.status,
    };

    await this.db.execute(
      `UPDATE students
       SET rfid_uid = ?, full_name = ?, course = ?, year_level = ?, gender = ?, profile_photo_url = ?, status = ?
       WHERE student_id = ?`,
      [
        next.rfid_uid,
        next.full_name,
        next.course,
        next.year_level,
        next.gender,
        next.profile_photo_url,
        next.status,
        studentId,
      ]
    );

    return this.findByStudentId(studentId);
  }

  async deleteStudent(studentId) {
    const result = await this.db.execute('DELETE FROM students WHERE student_id = ?', [studentId]);
    return result.affectedRows > 0;
  }

  async bulkUpsertStudents(records) {
    let inserted = 0;
    let updated = 0;
    const errors = [];

    for (let i = 0; i < records.length; i += 1) {
      const row = records[i];
      try {
        const studentId = String(row.student_id || '').trim();
        const rfidUid = String(row.rfid_uid || '').trim();
        const fullName = String(row.full_name || '').trim();
        const course = String(row.course || '').trim().toUpperCase();
        const yearLevel = Number(row.year_level);
        const gender = normalizeGender(row.gender);
        const status = row.status === 'Inactive' ? 'Inactive' : 'Active';

        if (!studentId || !rfidUid || !fullName || !course || ![1, 2, 3, 4].includes(yearLevel)) {
          errors.push({
            row: i + 1,
            student_id: studentId || '(blank)',
            reason: 'Missing or invalid required fields (student_id, rfid_uid, full_name, course, year_level 1-4).',
          });
          continue;
        }

        const existing = await this.findByStudentId(studentId);
        if (existing) {
          await this.updateStudent(studentId, {
            rfid_uid: rfidUid,
            full_name: fullName,
            course,
            year_level: yearLevel,
            gender,
            profile_photo_url: row.profile_photo_url || existing.profile_photo_url,
            status,
          });
          updated += 1;
        } else {
          await this.createStudent({
            student_id: studentId,
            rfid_uid: rfidUid,
            full_name: fullName,
            course,
            year_level: yearLevel,
            gender,
            profile_photo_url: row.profile_photo_url,
            status,
          });
          inserted += 1;
        }
      } catch (err) {
        errors.push({
          row: i + 1,
          student_id: row?.student_id || '(unknown)',
          reason: err.message || 'Database constraint conflict (duplicate RFID UID).',
        });
      }
    }

    return {
      inserted,
      updated,
      skipped: errors.length,
      errors,
    };
  }
}

/**
 * Future Central School Server Adapter (SSC-R Registrar / MIS REST API)
 * Falls back to LocalStudentDirectoryAdapter for RFID UID bindings if the
 * Registrar endpoint only provides academic profiles, or fetches live via HTTP.
 */
class RegistrarApiStudentAdapter extends LocalStudentDirectoryAdapter {
  constructor(db, config) {
    super(db);
    this.baseUrl = config.baseUrl;
    this.apiKey = config.apiKey;
    this.sourceName = 'registrar_api';
  }

  getAdapterInfo() {
    return {
      source: this.sourceName,
      driver: this.db.driver,
      registrarConnected: Boolean(this.baseUrl),
      baseUrl: this.baseUrl,
      description:
        'Configured to sync/query the SSC-R Manila Registrar API with local RFID cache fallback.',
    };
  }

  async findByRfidUid(rfidUid) {
    if (this.baseUrl && this.apiKey) {
      try {
        const res = await fetch(
          `${this.baseUrl.replace(/\/$/, '')}/students/by-rfid/${encodeURIComponent(rfidUid)}`,
          {
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              Accept: 'application/json',
            },
          }
        );
        if (res.ok) {
          const remoteStudent = await res.json();
          if (remoteStudent?.student_id) return remoteStudent;
        }
      } catch {
        // Graceful fallback to local synced table if campus Registrar API is unreachable
      }
    }
    return super.findByRfidUid(rfidUid);
  }
}

function normalizeGender(val) {
  const clean = String(val || '').trim().toLowerCase();
  if (clean === 'male' || clean === 'm') return 'Male';
  if (clean === 'female' || clean === 'f') return 'Female';
  return 'Other';
}

export function createStudentDirectoryAdapter(db, config = {}) {
  const mode = (
    config.source ||
    process.env.STUDENT_DIRECTORY_SOURCE ||
    'local'
  ).toLowerCase();

  if (mode === 'registrar_api') {
    return new RegistrarApiStudentAdapter(db, {
      baseUrl: config.baseUrl || process.env.REGISTRAR_API_BASE_URL || '',
      apiKey: config.apiKey || process.env.REGISTRAR_API_KEY || '',
    });
  }

  return new LocalStudentDirectoryAdapter(db);
}
