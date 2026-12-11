# ScanAttend: Capstone System Explanation

**Project Title:** *ScanAttend: RFID-Based Event Attendance, Schedule-Aware Smart Tap Verification, and SAO Analytics System for San Sebastian College–Recoletos Manila*

---

## 1. System Rationale and Institutional Context

Campus events managed by the **Student Affairs Office (SAO)** of San Sebastian College–Recoletos Manila require accurate, verifiable, and high-throughput attendance tracking across large student populations. Traditional paper sign-in sheets and manual spreadsheet consolidation are prone to long entrance queues, proxy attendance ("buddy signing"), transcription errors, and delayed post-event reporting.

**ScanAttend** addresses these operational bottlenecks by integrating contactless **RFID Student ID scanning** with a **schedule-aware web application**, a **role-segregated administrative workspace**, and an **automated analytics and student self-service portal**. The system captures attendance in real time, visually validates student identity against stored ID portraits to deter proxy check-ins, and transforms raw tap logs into categorized institutional reports.

---

## 2. Architectural Design and Technology Stack

ScanAttend adopts a **Modular Client–Server Architecture** with a **Service-and-Adapter Backend Pattern**:

- **Presentation Tier (Frontend SPA):** Built with **React 19**, **TypeScript**, **Vite 6**, and **Tailwind CSS v4**, complemented by **Chart.js** for interactive data visualization and **SheetJS (`xlsx`)** for Excel workbook generation.
- **Application Tier (RESTful API & Business Logic):** Implemented in **Node.js (ESM)** and **Express**, exposing role-guarded REST endpoints under `/api/*`. Core attendance state resolution is centralized in `server/services/scanService.js`, ensuring identical validation rules across both the unattended public station and the authenticated SAO kiosk.
- **Integration Tier (Student Directory Adapter):** Implemented in `server/adapters/studentDirectoryAdapter.js` (`LocalStudentDirectoryAdapter` and `RegistrarApiStudentAdapter`), decoupling event attendance and analytics from the underlying student data source so the institution can operate locally or integrate with a central Registrar REST API without modifying core route handlers.
- **Data Persistence Tier (Dual-DBMS Support):** Engineered in `server/db.js` and `database/schema.sql` to run identically on **MySQL 8.0+ / MariaDB 10.4+** (`mysql2`, XAMPP-compatible) for campus deployment and **SQLite** (`node:sqlite`) for standalone operation and automated testing.

---

## 3. Role-Based Governance and Operational Separation

To reflect real institutional accountability, ScanAttend enforces strict **Role-Based Access Control (RBAC)** using salted `scrypt` password hashing and HMAC-SHA256 signed HTTP-only session tokens (`server/security.js`, `server/middleware.js`):

1. **Student Affairs Office (`SAO_Admin`):**
   - Owns **event lifecycle management** (`Upcoming`, `Ongoing`, `Completed`), target audience configuration, live kiosk monitoring, categorized analytics, excused absence adjudication, and **RFID card UID assignment** (`Student & RFID Directory`).
   - Signs in via the departmental username (`sao.admin`).
2. **IT Department (`IT_Department`):**
   - Owns **technical system administration**, including database/Registrar API adapter diagnostics (`/api/students/adapter-status`), Student Portal credential provisioning (`/api/students/:studentId/account`), and technical directory maintenance/deletion.
   - Signs in via the departmental username (`it.dept`).
3. **Students (`Student`):**
   - Access the **Student Attendance Self-Service Portal** using institutional usernames formatted as `[first 2 letters/initials].[lastname]` (e.g., `jr.tulabing` for Jhon Raven Tulabing) with a default initial password (`welcome2baste`).
   - View personal attendance rates, program-eligible events, check-in timestamps, and SAO-approved excuse classifications while strictly isolated from other students' records and raw RFID UIDs.
4. **Public Smart Tap Station (`/station`):**
   - Operates without staff login on lobby or entrance terminals (with `/checkin` and `/checkout` normalized as route aliases), writing verified taps directly to the central database.

---

## 4. Core Technical Innovations and Operational Workflows

### A. Schedule-Aware Smart Tap State Machine
Rather than requiring separate physical stations or manual page switching between arrival and departure, `resolveEventScanMode` (`server/services/scanService.js`) automatically determines the active scanning phase using the server clock (`Asia/Manila`, UTC+08:00):
- In **`Auto (Schedule)`** mode, taps occurring earlier than 30 minutes (`checkoutLeadMinutes = 30`) before an event's scheduled `end_time` resolve to **`checkin`**. Once the current time enters the 30-minute closing window or passes `end_time`, the station automatically transitions to **`checkout`**.
- SAO staff retain a 3-option **Manual Override** (`Auto (Schedule)`, `Check-In`, `Check-Out`) in both `/station` and `KioskTerminalView` to accommodate early dismissals or live demonstrations.
- `processScheduledScan` enforces anti-duplicate check-ins (`409 DUPLICATE` via database `UNIQUE (event_id, student_id)`), blocks check-outs without prior check-in (`404 NOT_CHECKED_IN`), blocks duplicate check-outs (`409 ALREADY_CHECKED_OUT`), and rejects unregistered (`404 UNREGISTERED`) or inactive (`403 INACTIVE`) cards.

### B. Continuous Non-Blocking Student ID Verification Stack
To eliminate queueing delays caused by blocking confirmation timers, `StudentCheckinPage.tsx` and `KioskTerminalView.tsx` render a **side-docked Student ID verification stack**:
- Each RFID tap slides a maroon-and-gold Student ID card upward (`scan-card-slide-up`) displaying the student's portrait, student number, highlighted degree program (`course`), year level, and color-coded **Time In** (green/gold) or **Time Out** (blue/maroon) badge.
- Subsequent taps push earlier cards sideways (`translateX(-82px)`) so the previous student's portrait remains partially visible for visual anti-proxy inspection, while each card independently fades out after 4 seconds without interrupting scanner input focus.

### C. Hardware-Ready Input and Real-Time Audio Feedback
The authenticated Live Kiosk (`KioskTerminalView.tsx`) supports standard **USB HID keyboard-wedge RFID readers** (via an auto-locked input focus interval), direct **COM/USB serial readers** via the browser **Web Serial API** (`9600` baud), and synthesized **Web Audio API** tones (`green`, `amber`, and `red`) so entrance monitors receive immediate auditory confirmation.

### D. Categorized Analytics, Excused Absences, and Official Reporting
`SaoAnalyticsView.tsx` and `server/routes/analytics.js` aggregate multi-event turnout by academic program, year level (`1–4`), gender, and 15-minute arrival intervals. SAO staff can adjudicate absent students as formally excused (`Excused — Medical`, `Excused — Official Business`, etc.), immediately synchronizing with the Student Portal, and export official reports as **UTF-8 CSV**, two-sheet **Excel (`.xlsx`)** workbooks, or **A4 Print/PDF** documents with institutional signatory blocks.

---

## 5. Data Integrity and Verification

Relational integrity is maintained across six normalized tables (`users`, `students`, `student_accounts`, `events`, `attendance_logs`, and `excused_absences`) using foreign keys, `CHECK` constraints, and composite `UNIQUE` indexes (`uq_event_student`, `uq_excused_event_student`). System correctness—covering RBAC enforcement, schedule-aware scan state transitions, anti-duplicate rejection, bulk CSV upserts, categorized analytics, excused absence synchronization, and Student Portal isolation—is verified through an automated integration suite (`tests/api.test.js`, executed via `npm test`) alongside full TypeScript static type-checking and Vite production bundling.

---

## 6. Capstone Walkthrough by User Interface Screenshot

### Figure 4.1: Portal Sign-In Page (`LoginView.tsx`)
![Figure 4.1: Portal Sign-In Page](screenshots/fig-4-1-login.png)

The Portal Sign-In Page establishes the system's centralized authentication gateway while maintaining immediate, zero-login access to the public scanning terminal. Through its **Username** and **Password** inputs, staff (`sao.admin`, `it.dept`) and students (`jr.tulabing`) authenticate against salted `scrypt` password hashes via `POST /api/auth/login`, receiving an HMAC-SHA256 signed HTTP-only session cookie that enforces role-based routing. The inclusion of the `Smart Tap Station` header button, `"Attending an event right now?"` shortcut banner, and **Quick Demo Accounts** panel streamlines both operational deployment at campus events and live capstone evaluation across all three user roles.

---

### Figure 4.2: Standalone Schedule-Aware Smart Tap RFID Station (`StudentCheckinPage.tsx`)
![Figure 4.2: Standalone Schedule-Aware Smart Tap RFID Station](screenshots/fig-4-2-smart-tap-station.png)

The Standalone Smart Tap Station (`/station`) consolidates arrival and departure logging into a single unattended entrance/exit interface. Synchronized with `GET /api/public/events`, the interface displays a live Philippine Standard Time clock, an **Active Schedule Mode Status Banner** (`AUTO: CHECK-IN MODE` or `AUTO: CHECK-OUT MODE`), and an **Ongoing Event Card** showing venue, schedule, target audience, and real-time turnout. A 3-option mode selector (`Auto (Schedule)`, `Check-In`, `Check-Out`) in the header allows SAO personnel to override the automated 30-minute end-of-event transition when schedules change, while the auto-focused **RFID Card / UID Input** (`POST /api/public/scan`) enables continuous card tapping via USB HID readers or sample test chips.

---

### Figure 4.3: Side-Docked Continuous Student ID Verification Pop-Up Stack (`StudentCheckinPage.tsx` & `KioskTerminalView.tsx`)
![Figure 4.3: Side-Docked Continuous Student ID Verification Pop-Up Stack](screenshots/fig-4-3-student-id-stack.png)

To eliminate throughput bottlenecks caused by blocking confirmation modals, ScanAttend displays a **side-docked Student ID verification stack** on every RFID tap. Formatted as an institutional SSC-R Manila ID card, each pop-up slides upward into the bottom-right corner and highlights the student's portrait, student number, full name, degree program (`course`), year level, and color-coded **Time In** / **Time Out** or alert status. When consecutive students tap rapidly, earlier cards translate horizontally (`-82px`) so the preceding student's portrait remains visible for visual anti-proxy verification, and each card independently fades out after four seconds without interrupting scanner focus.

---

### Figure 4.4: Authenticated Workspace Shell & SAO Events Dashboard (`App.tsx` & `EventsManagerView.tsx`)
![Figure 4.4: Authenticated Workspace Shell & SAO Events Dashboard](screenshots/fig-4-4-events-dashboard.png)

Authenticated `SAO_Admin` personnel enter a unified workspace shell featuring a top suite bar (app launcher, global search, `/station` shortcut, active database/adapter status pill, and profile menu) and a left navigation rail (`Events`, `Kiosk`, `Reports`, `RFID Dir`). Within the **SAO Events Dashboard**, administrators filter activities by lifecycle state (`All Events`, `Upcoming`, `Ongoing`, `Completed`), toggle event status directly via inline dropdowns (`PUT /api/events/:eventId`) to open or close RFID scanning, monitor live checked-in counts, and launch the event-specific Kiosk or Analytics view in one click.

---

### Figure 4.5: Create / Edit Official College Event Modal (`EventsManagerView.tsx`)
![Figure 4.5: Create / Edit Official College Event Modal](screenshots/fig-4-5-create-event-modal.png)

Triggered from `New Event` or `Edit` on an event card, this modal standardizes event scheduling metadata persisted to `events` via `POST /api/events` and `PUT /api/events/:eventId`. Administrators specify the event title, category (`Seminar`, `Orientation`, `Cultural`, `Leadership`, `Assembly`), lifecycle status, campus venue, date, `start_time`, `end_time` (which drives automatic checkout-window calculation), `target_audience` (governing eligibility calculations in the Student Portal), and descriptive notes.

---

### Figure 4.6: Live RFID Kiosk Terminal View (`KioskTerminalView.tsx`)
![Figure 4.6: Live RFID Kiosk Terminal View](screenshots/fig-4-6-live-kiosk.png)

Designed for staff-monitored venue desks, the Live RFID Kiosk Terminal integrates a 3-pane layout—event folders (`Pane 1`), a 6-second polling recent-tap feed (`Pane 2`), and an anti-proxy verification pane (`Pane 3`)—with hardware-level controls in the command ribbon. Operators can connect serial COM/USB RFID readers through the Web Serial API (`9600` baud), toggle Web Audio API acoustic feedback tones (`Audio On / Muted`), switch between `Auto (Schedule)`, `Check-In`, and `Check-Out` modes, lock scanner input focus, and click any recent log entry to inspect verified `Time In` and `Time Out` timestamps alongside the student's ID portrait.

---

### Figure 4.7: SAO Analytics & Categorized Reports View (`SaoAnalyticsView.tsx` & `AnalyticsCharts.tsx`)
![Figure 4.7: SAO Analytics & Categorized Reports View](screenshots/fig-4-7-sao-analytics.png)

The SAO Analytics & Reports module transforms transactional logs into multi-dimensional institutional metrics via `GET /api/analytics/events`. Administrators can compare one or multiple events simultaneously, slice attendance by `Course`, `Year Level`, `Gender`, and `Name/ID`, review four KPI cards (`Total Attendees`, `Gender Breakdown`, `Top Participating Course`, `Peak Check-In Window`), and inspect interactive Chart.js visualizations (course/year stacked bar, gender doughnut, 15-minute arrival timeline, and multi-event comparison). From the command ribbon, staff can export formatted UTF-8 CSV files, two-sheet Excel (`.xlsx`) workbooks, or A4 print/PDF reports.

---

### Figure 4.8: SAO Excused Absence Adjudication Modal (`SaoAnalyticsView.tsx`)
![Figure 4.8: SAO Excused Absence Adjudication Modal](screenshots/fig-4-8-excuse-modal.png)

Located within the **Absent & Excused Students** table of `SaoAnalyticsView.tsx`, the Excused Absence Modal enables SAO personnel to formalize valid non-attendance (`PUT /api/analytics/excuses`). Staff select a standardized classification (`Excused`, `Excused — Medical`, `Excused — Official Business`, `Excused — Academic Conflict`, or `Excused — Family Emergency`) and document the supporting excuse letter or formality reason. Saving persists the approval (`approved_by`) in `excused_absences`, updates SAO excused counts, and automatically removes the unexcused absence penalty from the student's portal summary.

---

### Figure 4.9: Student & RFID Directory View (`StudentsDirectoryView.tsx`)
![Figure 4.9: Student & RFID Directory View](screenshots/fig-4-9-students-directory.png)

The 3-pane Student & RFID Directory enforces institutional separation of duties between **SAO** and **IT**. Filtered by course folders, year level, gender, and real-time search (`GET /api/students`), the interface displays each student's profile, enrollment status, and bound monospace `rfid_uid`. `SAO_Admin` users utilize this view to register students and assign or rebind physical RFID card UIDs (`Assign / Rebind RFID`), whereas `IT_Department` users retain access to technical directory maintenance, deletion (`DELETE /api/students/:studentId`), adapter diagnostics, and portal account provisioning.

---

### Figure 4.10: Provision Student Login Modal (`StudentsDirectoryView.tsx`)
![Figure 4.10: Provision Student Login Modal](screenshots/fig-4-10-student-login-modal.png)

Restricted exclusively to `IT_Department` (`requireRole('IT_Department')`), the Provision Student Login Modal enables technical staff to inspect or update a student's portal **Username** and assign a temporary password (`PUT /api/students/:studentId/account`). The backend validates username uniqueness across both `student_accounts` and staff `users`, enforces password length requirements on manual provisioning, and stores salted `scrypt` hashes, complementing the **Bulk CSV Import** workflow for large cohort onboarding.

---

### Figure 4.11: Student Attendance Self-Service Portal (`StudentAttendanceView.tsx` & `StudentAttendanceCharts.tsx`)
![Figure 4.11: Student Attendance Self-Service Portal](screenshots/fig-4-11-student-portal.png)

Authenticated students access a dedicated, read-only **Student Attendance Portal** (`GET /api/student/attendance`) scoped strictly to their session token (`req.user.student_id`) to prevent unauthorized access to peer records or raw RFID UIDs. The portal evaluates `target_audience` eligibility across all college events and presents four personal KPIs (`Attendance Rate`, `Attended`, `Absences`, and `Open Events`), two Chart.js visualizations (`Attendance by Event` and `Attendance Summary`), and a chronological **Event Attendance History** table displaying verified check-in timestamps and SAO-approved excuse reasons.
