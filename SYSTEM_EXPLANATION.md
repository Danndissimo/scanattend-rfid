# ScanAttend RFID — System Explanation

**ScanAttend** (`scanattend-rfid-sscrm`) is an RFID-based event attendance, verification, and analytics web application built for **San Sebastian College–Recoletos Manila (Student Affairs Office)**. It streamlines student event check-in/check-out using contactless RFID ID cards, prevents duplicate or proxy check-ins, and gives SAO staff real-time attendance monitoring and post-event reporting.

---

## 1. System Architecture & Technology Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Chart.js (`chart.js`), SheetJS (`xlsx`), and Lucide React icons (`lucide-react`).
- **Backend**: Node.js with Express (`express`) exposing REST APIs under `/api/*` and serving the compiled `dist/` SPA in production.
- **Database Layer**: Dual-driver support (`server/db.js`) supporting **SQLite** (local/in-memory for development and automated tests) and **MySQL / MariaDB** (`mysql2`, XAMPP-compatible schema in `database/schema.sql`).
- **Student Directory Adapter**: `server/adapters/studentDirectoryAdapter.js` abstracts student lookups and updates so the system can run against the local database or connect to an external Registrar API.

---

## 2. User Roles & Division of Responsibilities

Authentication uses signed session tokens (cookie or `Authorization: Bearer`) handled by `server/security.js` and `server/middleware.js`:

| Role | Primary Responsibilities | Accessible Modules & Capabilities |
| :--- | :--- | :--- |
| **`SAO_Admin`** (Student Affairs Office) | Event management, live monitoring, analytics, and **RFID UID assignment** | - **SAO Events Dashboard**: Create, edit, and manage event statuses (`Upcoming`, `Ongoing`, `Completed`) and target audiences.<br>- **Live RFID Kiosk**: Authenticated check-in/out monitoring and recent tap logs.<br>- **SAO Analytics & Reports**: Multi-event comparisons, course/year/gender filtering, 15-minute arrival timelines, excused absence tracking, and CSV/XLSX/Print exports.<br>- **Student & RFID Directory**: View student records, register students, bulk CSV import, and assign/rebind student RFID UIDs (`GET/POST/PUT /api/students`, `POST /api/students/bulk-import`). |
| **`IT_Department`** (IT Support & Technical) | **Technical administration**, system adapters, and student login provisioning | - **Student Portal Account Provisioning**: Create/update student portal login emails and temporary passwords (`GET/PUT /api/students/:studentId/account`).<br>- **Technical Adapter Status**: Inspect database / Registrar API adapter configuration (`GET /api/students/adapter-status`).<br>- **Directory Maintenance**: Technical student record CRUD, deletion (`DELETE /api/students/:studentId`), and bulk CSV maintenance. |
| **`Student`** | Self-service attendance review | - **Student Attendance Portal**: View personal attendance history, eligible events, absences, and excused statuses (`GET /api/student/attendance`). Cannot view other students' records or RFID UIDs. |
| **Public Stations** (No login required) | High-throughput event entrance/exit scanning | - **`/checkin`** (`StudentCheckinPage` in `checkin` mode) & **`/checkout`** (`StudentCheckinPage` in `checkout` mode). |

---

## 3. Core Workflows & Modules

### A. Standalone Event Attendance Check-In (`/checkin`) & Check-Out (`/checkout`)
Implemented in `src/components/StudentCheckinPage.tsx` and backed by `server/routes/public.js` and `server/services/scanService.js`:

- **Continuous Scanning**: Scanner input stays auto-focused (`focusLocked`) with no blocking timer or full-screen modal interrupting consecutive taps.
- **Side-Docked Student ID Slide-Up Stack**:
  - When a student taps their RFID card, a maroon-and-gold **Student ID card** slides upward (`scan-card-slide-up`) in the bottom-right corner displaying their portrait photo, student number, full name, highlighted **Program (`course`)** and year level, and a highlighted **Time In** or **Time Out** stamp.
  - When the next student taps in, the previous student's ID card slides sideways (`translateX`) so their profile portrait remains slightly visible behind the active card. Clicking a peeking card brings it back to the front.
- **Anti-Proxy & Validation Rules** (`server/services/scanService.js`):
  - Rejects unregistered RFID cards (`404 UNREGISTERED`) and directs the student to the **SAO desk** for RFID UID assignment.
  - Rejects inactive student records (`403 INACTIVE`).
  - Blocks scanning for `Upcoming` or `Completed` events (`409 EVENT_NOT_STARTED` / `409 EVENT_CLOSED`).
  - Prevents duplicate check-ins (`409 DUPLICATE`) via a database-level `UNIQUE (event_id, student_id)` constraint on `attendance_logs`.
  - Requires prior check-in before check-out (`404 NOT_CHECKED_IN`) and blocks duplicate check-outs (`409 ALREADY_CHECKED_OUT`).

### B. SAO Events Dashboard & Live Kiosk
- **`EventsManagerView.tsx`**: Allows SAO staff to schedule events, set `target_audience` (used to calculate eligible attendance for students), toggle event status (`Upcoming` → `Ongoing` → `Completed`), and launch the kiosk or analytics view.
- **`KioskTerminalView.tsx`**: Provides an Outlook-style 3-pane interface with event folders, a live recent check-in list, keyboard/USB Web Serial RFID reader support, sound alerts, and an inspectable reading pane.

### C. SAO Analytics, Excused Absences & Exports
- **`SaoAnalyticsView.tsx` & `server/routes/analytics.js`**:
  - Aggregates single or multi-event attendance across courses, year levels, and gender.
  - Generates 15-minute arrival timeline buckets (`timeline15Min`) and lists non-attending students (`absentStudents`).
  - Allows SAO staff to record or remove **Excused Absences** (`PUT /api/analytics/excuses`, `DELETE /api/analytics/excuses/:eventId/:studentId`) with formal status labels and reasons, which immediately update both analytics and the Student Portal.
  - Exports reports via `src/utils/exports.ts` (CSV, Excel `.xlsx`, and print-ready views).

### D. Student & RFID Directory
- **`StudentsDirectoryView.tsx` & `server/routes/students.js`**:
  - Searchable and filterable by course folder, year level, gender, and RFID UID.
  - **SAO admins** use this view to assign or rebind RFID card UIDs to students (individually or via CSV import).
  - **IT Department** uses this view for technical tasks: provisioning student portal credentials, inspecting the student directory adapter status, and deleting records when needed.

---

## 4. Database Schema (`database/schema.sql`)

| Table | Purpose |
| :--- | :--- |
| `users` | Staff accounts (`SAO_Admin`, `IT_Department`) with hashed passwords. |
| `students` | Master student directory (`student_id`, unique `rfid_uid`, `full_name`, `course`, `year_level`, `gender`, `profile_photo_url`, `status`). |
| `student_accounts` | IT-provisioned student portal login credentials (`student_id`, unique `email`, `password_hash`). |
| `events` | College events (`event_name`, `event_type`, `venue`, `event_date`, `start_time`, `end_time`, `status`, `target_audience`, `description`, `created_by`). |
| `attendance_logs` | Event attendance records with `UNIQUE (event_id, student_id)`, `time_in`, `time_out`, and `verified_by`. |
| `excused_absences` | SAO-approved excuse records (`UNIQUE (event_id, student_id)`, `status`, `reason`, `approved_by`). |

---

## 5. Key API Endpoints (`server/app.js`)

- `GET /api/health` — Service health, active DB driver, and student adapter info.
- `/api/auth` — Login, logout, and current session retrieval.
- `/api/public` — Ongoing events list, public student check-in (`POST /api/public/checkin`), and check-out (`POST /api/public/checkout`).
- `/api/kiosk` — Authenticated SAO kiosk live state, check-in, and check-out.
- `/api/events` — SAO event CRUD.
- `/api/analytics` — SAO multi-event analytics and excused absence management.
- `/api/students` — Student directory & RFID UID assignment (`SAO_Admin` & `IT_Department`), plus technical adapter status, account provisioning, and deletion (`IT_Department`).
- `/api/student` — Student Portal personal attendance summary (`Student`).
- `/api/avatars/:studentId` — Serves student portrait photos or generates SVG initials fallbacks.

---

## 6. Scripts & Verification

From `package.json`:
- `npm run dev` — Starts both the Express backend (`node --watch server/index.js`) and Vite dev server concurrently.
- `npm run build` — Builds the frontend production bundle into `dist/`.
- `npm start` — Starts the Node/Express server (`server/index.js`).
- `npm test` — Runs the API and RBAC verification test suite (`node --test tests/api.test.js`).
