# Chapter 4: System Design and Implementation

## 4.1 System Overview

### Architecture & Tech Stack

**ScanAttend** (`scanattend-rfid-sscrm`) is engineered using a modular **Client–Server Web Architecture** delivered as a unified full-stack JavaScript/TypeScript application for the Student Affairs Office (SAO) of San Sebastian College–Recoletos Manila. During development, the Vite frontend server proxies `/api` requests to the Node.js/Express backend (`http://localhost:3001`); in production, the Express server hosts both the RESTful JSON API under `/api/*` and the compiled Single-Page Application (SPA) static bundle from the `dist/` directory. Internally, the backend employs a **Service and Adapter Layer Pattern** (`server/services/scanService.js` and `server/adapters/studentDirectoryAdapter.js`) alongside a **Dual-Driver Database Abstraction Layer** (`server/db.js`) to decouple business rules from data persistence and external campus registry integrations.

The exact software stack, libraries, and runtime dependencies defined in the project configuration (`package.json`, `tsconfig.json`, and `vite.config.ts`) are summarized in Table 4.1.

**Table 4.1: System Technology Stack and Libraries**

| Layer | Technology / Library | Version | Architectural Role |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React (`react`, `react-dom`) | `^19.0.0` | Component-based Single-Page Application (SPA) user interface |
| **Language & Typing** | TypeScript (`typescript`) | `^5.7.3` | Static type verification across frontend components, API clients, and DTOs |
| **Build Tool & Dev Server** | Vite (`vite`, `@vitejs/plugin-react`) | `^6.2.0` | Frontend bundling, HMR development server (port `5173`), and `/api` proxy |
| **Styling Framework** | Tailwind CSS (`tailwindcss`, `@tailwindcss/vite`) | `^4.0.9` | Utility-first styling, responsive grid layouts, and `@media print` rules |
| **Data Visualization** | Chart.js (`chart.js`) | `^4.4.8` | Interactive canvas charts (stacked bar, grouped bar, doughnut, 15-min line) |
| **Spreadsheet Engine** | SheetJS (`xlsx`) | `^0.18.5` | Multi-worksheet `.xlsx` workbook generation for official SAO reports |
| **Iconography** | Lucide React (`lucide-react`) | `^0.475.0` | Vector UI icons across navigation, ribbons, badges, and status alerts |
| **Backend Runtime & API** | Node.js (ESM) & Express (`express`) | `^4.21.2` | RESTful HTTP routing, JSON body parsing, static asset hosting, and middleware |
| **Relational Drivers** | MySQL (`mysql2`) & SQLite (`node:sqlite`) | `^3.12.0` / Built-in | Dual-DBMS persistence supporting MySQL 8.0+/MariaDB 10.4+ and local SQLite |
| **Security & Crypto** | Node.js `node:crypto` | Built-in | `scrypt` salted password hashing, timing-safe comparison, HMAC-SHA256 tokens |
| **Hardware Interfaces** | USB HID Keyboard Wedge, Web Serial API, Web Audio API | Browser Native | Contactless RFID UID capture (`9600` baud serial or HID) and acoustic alerts |
| **Environment & Testing** | `dotenv`, `concurrently`, `node:test` | `^16.4.7` / Built-in | Environment configuration, concurrent dev execution, and automated RBAC tests |

---

### General Workflow and Functions

The end-to-end operational flow of ScanAttend coordinates four distinct access contexts—**SAO Administrator (`SAO_Admin`)**, **IT Department (`IT_Department`)**, **Student (`Student`)**, and the unauthenticated **Public Smart Tap Station (`/station`)**—around a centralized attendance database:

1. **Student Directory Preparation & Account Provisioning:**
   - The **SAO Department** (`SAO_Admin`) populates and maintains student profiles and binds physical RFID card Unique Identifiers (`rfid_uid`) to student records either individually or via bulk CSV upsert (`POST /api/students/bulk-import`) through the `StudentDirectoryAdapter`.
   - The **IT Department** (`IT_Department`) manages technical administration, inspects database/Registrar API adapter health (`GET /api/students/adapter-status`), handles destructive record cleanup, and provisions Student Portal login credentials (`PUT /api/students/:studentId/account`). By default, student accounts follow the `[first 2 letters/initials].[lastname]` username convention (e.g., `jr.tulabing`) while departmental administrators authenticate via their institutional email prefix (`sao.admin`, `it.dept`).
2. **Event Creation & Lifecycle Scheduling:**
   - An SAO Administrator schedules an official college event (`POST /api/events`), defining its title, category (`Seminar`, `Orientation`, `Cultural`, `Leadership`, or `Assembly`), venue, `event_date`, `start_time`, `end_time`, `target_audience`, and operational status (`Upcoming`, `Ongoing`, or `Completed`).
3. **Schedule-Aware Smart Tap RFID Scanning (Check-In & Check-Out):**
   - Once an event is set to `Ongoing`, it becomes active on both the standalone **Smart Tap Station** (`/station`, with `/checkin` and `/checkout` normalized as aliases) and the authenticated **Live RFID Kiosk**.
   - On every RFID card tap, the client transmits `{ eventId, rfidUid, overrideMode }` to `POST /api/public/scan` or `POST /api/kiosk/scan`.
   - The backend `resolveEventScanMode` service evaluates the server clock (`Asia/Manila`, UTC+08:00) against the event's `event_date` and `end_time`. When `overrideMode` is `'auto'`, taps occurring more than 30 minutes (`checkoutLeadMinutes = 30`) before `end_time` resolve to `'checkin'`, whereas taps within 30 minutes of `end_time` or later automatically transition to `'checkout'`. SAO staff may override this phase manually (`Check-In` or `Check-Out`) at any time.
   - `processScheduledScan` validates card registration, student active status, event open state, and anti-duplicate rules (`UNIQUE (event_id, student_id)`), persists `time_in` or `time_out` in `attendance_logs`, and returns the student's portrait URL, academic program, year level, and timestamp.
   - The frontend renders a non-blocking, side-docked **Student ID Verification Card** that slides upward into view, shifts prior cards sideways so the previous student's portrait remains partially visible for visual anti-proxy confirmation, and slowly fades out after four seconds without interrupting continuous scanning.
4. **Post-Event Analytics, Excused Absences, & Student Self-Service:**
   - SAO Administrators query single-event or multi-event analytics (`GET /api/analytics/events`), filter turnout by course, year level, and gender, inspect 15-minute arrival timelines, adjudicate formal excused absences (`PUT /api/analytics/excuses`), and export official reports in CSV, Excel (`.xlsx`), or print-formatted A4 PDF layouts.
   - Authenticated students access the **Student Portal** (`GET /api/student/attendance`), where the system evaluates program eligibility against each event's `target_audience` and displays personal attendance rates, completed check-ins, and excused or unexcused absences.

```mermaid
graph TD
    subgraph Client["Frontend SPA (React 19 + TypeScript + Tailwind CSS)"]
        PublicUI["Standalone Smart Tap Station (/station)"]
        LoginUI["Portal Sign-In (LoginView)"]
        SaoUI["SAO Workspace (Events, Live Kiosk, Analytics, RFID Directory)"]
        ItUI["IT Technical Workspace (Account Provisioning & Adapter Status)"]
        StudentUI["Student Attendance Portal (Personal Metrics & History)"]
    end

    subgraph Server["Backend REST API (Node.js + Express)"]
        AuthMW["Auth & RBAC Middleware (attachAuth / requireRole)"]
        ScanSvc["Schedule-Aware Scan Service (resolveEventScanMode / processScheduledScan)"]
        AnalyticsSvc["SAO Analytics & Excuse Engine (/api/analytics)"]
        PortalSvc["Eligibility & Student Portal Engine (/api/student)"]
        Adapter["Student Directory Adapter (Local DB / Registrar API Fallback)"]
    end

    subgraph Storage["Relational Persistence Layer (MySQL 8.0+ / SQLite)"]
        DB[("users | students | student_accounts\nevents | attendance_logs | excused_absences")]
    end

    PublicUI -->|"POST /api/public/scan"| ScanSvc
    LoginUI -->|"POST /api/auth/login"| AuthMW
    AuthMW -->|"Role: SAO_Admin"| SaoUI
    AuthMW -->|"Role: IT_Department"| ItUI
    AuthMW -->|"Role: Student"| StudentUI

    SaoUI -->|"CRUD /api/events & /api/kiosk/scan"| ScanSvc
    SaoUI -->|"RFID Binding /api/students"| Adapter
    SaoUI -->|"GET /api/analytics/events & PUT /excuses"| AnalyticsSvc
    ItUI -->|"PUT /api/students/:id/account & /adapter-status"| Adapter
    StudentUI -->|"GET /api/student/attendance"| PortalSvc

    ScanSvc --> Adapter
    ScanSvc --> DB
    AnalyticsSvc --> DB
    PortalSvc --> Adapter
    PortalSvc --> DB
    Adapter --> DB
```

---

## 4.2 Features and Modules

### 1. Authentication and Role-Based Access Control (RBAC) Module
- **Purpose:** Secures administrative, technical, and student endpoints using cryptographic password verification, stateless signed session cookies, and strict role-level authorization while supporting convenient institutional username formats.
- **Functional Description:**
  - **Inputs:** A `username` (or fallback `email`) and `password` submitted to `POST /api/auth/login` (`server/routes/auth.js`).
  - **Processing & Validation Logic:**
    1. For staff accounts in the `users` table, the handler matches the normalized identifier against either the full institutional email or the username prefix preceding `@` (allowing `sao.admin` and `it.dept` to sign in without typing `@sscrm.edu.ph`).
    2. If no staff user matches, the handler queries `student_accounts` by normalized username (formatted via `buildStudentUsername` as `[first 2 letters/initials].[lastname]`, such as `jr.tulabing`, with automatic numeric suffix deduplication) and verifies that the linked student record in `students` has `status === 'Active'`.
    3. Passwords are verified using `verifyPassword` (`server/security.js`), which derives a 64-byte key using `crypto.scryptSync` with the stored 16-byte hexadecimal salt and compares buffers in constant time via `crypto.timingSafeEqual`.
    4. Upon verification, `signSessionToken` constructs a JSON payload (`user_id`, `email`, `role`, `full_name`, `student_id`, and a 12-hour `exp` timestamp), encodes it in `base64url`, signs it with HMAC-SHA256 (`SESSION_SECRET`), and sets the `sscrm_scanattend_session` HTTP-only cookie (`sameSite: 'lax'`).
    5. On subsequent requests, `attachAuth` (`server/middleware.js`) parses cookies or `Authorization: Bearer` headers, and `requireRole(...allowedRoles)` enforces endpoint access, returning `401 Unauthorized` or `403 Forbidden` on violations.
  - **Outputs:** Returns the authenticated `User` profile and `AdapterInfo` metadata, routing the client to the role-appropriate workspace.

### 2. SAO Event Scheduling and Lifecycle Management Module
- **Purpose:** Enables the Student Affairs Office to create, schedule, classify, and control the scanning availability of official college events.
- **Functional Description:**
  - **Inputs:** Event metadata (`event_name`, `event_type`, `venue`, `event_date`, `start_time`, `end_time`, `status`, `target_audience`, `description`) submitted by an `SAO_Admin` user to `GET/POST /api/events` and `PUT/DELETE /api/events/:eventId` (`server/routes/events.js`).
  - **Processing & Validation Logic:**
    1. Validates required fields, ensures `event_type` belongs to `['Seminar', 'Orientation', 'Cultural', 'Leadership', 'Assembly']`, and validates `status` against `['Upcoming', 'Ongoing', 'Completed']`.
    2. Defaults `target_audience` to `'All College Students'` if omitted and records the creating administrator's `user_id` in `created_by`.
    3. Lists events ordered by operational priority (`Ongoing` first, `Upcoming` second, `Completed` last) with an aggregated `COUNT(a.log_id) AS attendee_count` joined from `attendance_logs`.
  - **Outputs:** Persists event records in `events` and immediately controls whether the event is open for public/kiosk RFID scanning (`Ongoing`) or locked (`Upcoming` / `Completed`).

### 3. Schedule-Aware Smart Tap RFID Attendance Module
- **Purpose:** Unifies event check-in and check-out into a single high-throughput station (`/station`) that automatically transitions between arrival and departure logging according to the event schedule, prevents duplicate or proxy taps, and supports continuous non-blocking scanning.
- **Functional Description:**
  - **Inputs:** `{ eventId, rfidUid, overrideMode }` posted to `POST /api/public/scan` or `POST /api/kiosk/scan`, alongside active event schedule queries via `GET /api/public/events`.
  - **Processing & Validation Logic (`server/services/scanService.js`):**
    1. **Schedule Phase Resolution:** `resolveEventScanMode(event, { checkoutLeadMinutes = 30, overrideMode = 'auto', now = new Date() })` returns `'checkin'` or `'checkout'` directly if `overrideMode` is manually selected. When set to `'auto'`, it parses `event_date` and `end_time` in `Asia/Manila` (`+08:00`) and compares `now` against `endMs - (30 * 60 * 1000)`: timestamps prior to the 30-minute lead window resolve to `'checkin'`, while timestamps inside or past the window resolve to `'checkout'`. `getEventScheduleInfo` exposes `autoScanMode` and formatted `checkoutWindowStart` to keep client banners synchronized with the server clock.
    2. **Prerequisite Validation:** `validateScanPrerequisites` verifies that the event exists (`404 EVENT_NOT_FOUND`), is not `Completed` (`409 EVENT_CLOSED`) or `Upcoming` (`409 EVENT_NOT_STARTED`), looks up the card UID through `studentAdapter.findByRfidUid` (`404 UNREGISTERED` if unknown, directing the student to the SAO desk), and confirms `student.status === 'Active'` (`403 INACTIVE`).
    3. **Check-In Delegation (`processRfidScan`):** Checks `attendance_logs` for `(event_id, student_id)`. If a log already exists, it returns `409 DUPLICATE` (`amber` alert). Otherwise, it generates a Manila timestamp (`getManilaTimestamp()`), inserts the attendance record (protected at the database level by `UNIQUE (event_id, student_id)`), and returns `201 Created` with `action: 'CHECKED_IN'` and `outcome: 'SUCCESS'`.
    4. **Check-Out Delegation (`processRfidCheckout`):** Verifies that a prior check-in exists (`404 NOT_CHECKED_IN` if missing) and that `time_out` is still `NULL` (`409 ALREADY_CHECKED_OUT` if already populated). It then updates `time_out` with the current Manila timestamp and returns `200 OK` with `action: 'CHECKED_OUT'` and `outcome: 'CHECKOUT_SUCCESS'`.
    5. **Privacy Filtering:** `formatTapStudent` strips `rfid_uid` from scan responses, returning only `student_id`, `full_name`, `course`, `year_level`, and `profile_photo_url`.
  - **Outputs:** Structured `ScanResult` JSON consumed by the slide-up Student ID verification card stack in `StudentCheckinPage.tsx` and `KioskTerminalView.tsx`.

### 4. Live Authenticated RFID Kiosk and Hardware Integration Module
- **Purpose:** Provides SAO personnel at monitored venue entrances with real-time check-in/check-out feeds, hardware serial reader connectivity, acoustic status cues, and anti-proxy photo inspection.
- **Functional Description:**
  - **Inputs:** Keyboard-wedge RFID input or raw serial stream lines from COM/USB RFID readers via the browser Web Serial API (`9600` baud), plus live state polling requests (`GET /api/kiosk/events/:eventId/live` and `GET /api/kiosk/state`).
  - **Processing & Validation Logic:**
    1. Polls the backend every 6 seconds for `totalAttendees`, `activeStudentsTotal`, `autoScanMode`, `checkoutWindowStart`, and the 30 most recent logs ordered by `COALESCE(a.time_out, a.time_in) DESC`.
    2. `handleConnectSerialReader` (`KioskTerminalView.tsx`) opens a `navigator.serial` port at `9600` baud, pipes the byte stream through `TextDecoderStream`, splits incoming `CR/LF`-delimited UID lines, and dispatches each UID directly to `processRfidUid`.
    3. `playBeep` synthesizes real-time acoustic feedback via the Web Audio API (`AudioContext` oscillator): an ascending dual-tone (`880 Hz` → `1174 Hz`) for `green` verified taps, a `440 Hz` triangle wave for `amber` duplicate warnings, and a `220 Hz` sawtooth tone for `red` unregistered/inactive alerts.
    4. An `Auto-Lock Scanner Focus` interval (`900 ms`) keeps the hidden/visible UID input focused whenever the operator is not interacting with another `INPUT` or `SELECT` control.
  - **Outputs:** Updates live turnout counters, prepends logs to the recent check-in list, triggers audio feedback, and displays the side-docked Student ID card stack.

### 5. Student & RFID Directory and Registrar Adapter Module
- **Purpose:** Separates functional RFID card UID assignment (handled by SAO) from technical directory/account administration (handled by IT) while preparing the system for campus Registrar API integration.
- **Functional Description:**
  - **Inputs:** Search/filter parameters (`course`, `year_level`, `gender`, `status`, `search`), student creation/update payloads (`POST /api/students`, `PUT /api/students/:studentId`), parsed CSV arrays (`POST /api/students/bulk-import`), and account provisioning requests (`PUT /api/students/:studentId/account`).
  - **Processing & Validation Logic:**
    1. **Role Partitioning (`server/routes/students.js`):** `SAO_Admin` and `IT_Department` can query students, register students, assign/rebind `rfid_uid` values, and perform bulk CSV imports. Technical endpoints—`GET /api/students/adapter-status`, `GET/PUT /api/students/:studentId/account`, and `DELETE /api/students/:studentId`—are restricted exclusively to `IT_Department`.
    2. **Constraint & Uniqueness Enforcement:** Validates `year_level` (`1–4`) and `gender` (`Male`, `Female`, `Other`), normalizes `course` codes to uppercase, and intercepts database unique constraint errors (`isUniqueConstraintError`) to return `409 Conflict` whenever an RFID Card UID or Student Number is already bound to another student.
    3. **Bulk CSV Upsert (`parseCsvRecords` & `bulkUpsertStudents`):** Client-side RFC-compliant quote-aware CSV parsing normalizes header aliases (`rfid_uid` / `card_uid`, `course` / `program`) and submits records to `bulkUpsertStudents`, which updates existing `student_id` entries, inserts new students, and collects row-level validation/conflict errors without aborting valid rows.
    4. **Avatar Resolution (`server/routes/avatars.js`):** `GET /api/avatars/:studentId` checks `public/avatars/` for `.jpg`, `.jpeg`, `.png`, or `.webp` portrait files; if absent, it dynamically generates a course-themed SVG portrait badge displaying the student's initials, course code, and student number.
    5. **Registrar Adapter (`studentDirectoryAdapter.js`):** `createStudentDirectoryAdapter` selects either `LocalStudentDirectoryAdapter` (`STUDENT_DIRECTORY_SOURCE=local`) or `RegistrarApiStudentAdapter` (`STUDENT_DIRECTORY_SOURCE=registrar_api`), which queries `${baseUrl}/students/by-rfid/${uid}` with Bearer authentication and falls back to the local SQL table if the campus network is unreachable.
  - **Outputs:** Updated student directory records, CSV import summary counts (`inserted`, `updated`, `skipped`, `errors`), provisioned student login accounts, and served student portraits.

### 6. SAO Multi-Event Analytics, Excused Absence Adjudication, and Reporting Module
- **Purpose:** Transforms raw RFID check-in timestamps into categorized demographic statistics, multi-event turnout comparisons, formal excused absence records, and official downloadable/printable SAO reports.
- **Functional Description:**
  - **Inputs:** One or more `eventIds` and demographic query parameters (`course`, `year_level`, `gender`, `search`) sent to `GET /api/analytics/events`, plus excuse payloads (`event_id`, `student_id`, `status`, `reason`) sent to `PUT /api/analytics/excuses`.
  - **Processing & Validation Logic (`server/routes/analytics.js` & `src/utils/exports.ts`):**
    1. Queries all attendance logs for the selected event(s) to preserve `unfilteredAttendees` baseline turnout alongside `filteredLogs` matching the active demographic criteria.
    2. Aggregates `genderBreakdown` (count and percentage for `Male`, `Female`, `Other`), `byCourseAndYear` (`y1`–`y4` stacked buckets sorted by total turnout), `topCourse`, `timeline15Min` (grouping `time_in` via `floorTo15MinLabel` into `HH:00`, `HH:15`, `HH:30`, `HH:45` intervals to identify `peakInterval`), and `eventComparison`.
    3. Computes `absentStudents` by performing a `LEFT JOIN` of all `Active` students against `attendance_logs` (`WHERE a.log_id IS NULL`) and `excused_absences` for the selected events.
    4. When SAO saves an excuse (`PUT /api/analytics/excuses`), the endpoint verifies that the student has not already checked in (`409 Conflict` if present) and inserts or updates `excused_absences` with classifications such as `Excused — Medical`, `Excused — Official Business`, `Excused — Academic Conflict`, or `Excused — Family Emergency`, recording `approved_by`.
    5. Client export helpers generate UTF-8 BOM CSV files (`exportAttendeesCsv`), two-sheet Excel `.xlsx` workbooks (`SAO Summary` and `Attendance Roster` via `exportAttendeesExcel`), and an A4 portrait print view (`window.print()`).
  - **Outputs:** Interactive KPI cards, four Chart.js visualizations, filterable Present and Absent/Excused rosters, and official CSV/XLSX/PDF exports.

### 7. Student Attendance Self-Service Portal Module
- **Purpose:** Allows individual students to track their personal event attendance rate, check-in timestamps, program-eligible events, and approved excused absences without exposing other students' records or RFID card UIDs.
- **Functional Description:**
  - **Inputs:** Authenticated session cookie with `role === 'Student'` sent to `GET /api/student/attendance` (`server/routes/studentPortal.js`).
  - **Processing & Validation Logic:**
    1. Ignores any external `student_id` query parameter and strictly reads `req.user.student_id` from the verified HMAC session token to prevent horizontal privilege escalation (IDOR).
    2. Evaluates `isEligibleForEvent(target_audience, student.course)` for every college event, matching campus-wide audiences (`All College Students`, `All Interested Students`) as well as program abbreviations (`BSIT`, `BSCS`, `BSBA`, `BSHM`, `BSA`) and full degree titles (`COURSE_AUDIENCE_NAMES`).
    3. Classifies each event into `Present` (has `time_in`), `Excused` (eligible + has `excuse_status`), `Absent` (eligible + `Completed` + no `time_in` or excuse), `In Progress` (eligible + `Ongoing`), `Upcoming` (eligible + `Upcoming`), or `Not Applicable` (ineligible program).
    4. Calculates `completedEligibleEvents`, `attendedEvents`, unexcused `absences` (subtracting both attended and excused events), and `attendanceRatePct`.
  - **Outputs:** Summary KPI cards, personal Chart.js attendance bar and doughnut charts, and an itemized Event Attendance History table.

---

## 4.3 Screenshots / User Interface

### Figure 4.1: Portal Sign-In Page (`LoginView.tsx`)
![Figure 4.1: Portal Sign-In Page](screenshots/fig-4-1-login.png)

**UI Breakdown & Functional Explanation:**  
The Portal Sign-In Page serves as the unified authentication gateway for `SAO_Admin`, `IT_Department`, and `Student` users while preserving immediate, unauthenticated access to the public scanning terminal:
- **Top Header Bar:** Displays the institutional `BrandCrest`, application name (`ScanAttend`), campus badge (`SSC-R Manila SAO`), and a `Smart Tap Station` button that navigates directly to `/station` without requiring login.
- **Direct Student Shortcut Banner (`"Attending an event right now?"`):** Provides a prominent `Go to Smart Tap Station` button for walk-in students or kiosk operators launching an event terminal.
- **Portal Sign-In Form:** Accepts a **Username** (`type="text"`, matching either a staff email prefix such as `sao.admin` / `it.dept` or a student username such as `jr.tulabing`) and **Password**. Submitting the form triggers `POST /api/auth/login`, which verifies the `scrypt` password digest via `verifyPassword`, issues an HMAC-SHA256 signed `sscrm_scanattend_session` HTTP-only cookie (`signSessionToken`), and redirects the user to their role-specific workspace (`events` for `SAO_Admin`, `students` for `IT_Department`, or `/student` for `Student`).
- **Quick Demo Accounts:** Three one-click buttons (`SAO Director`, `IT Department`, and `Student`) auto-populate the username and password fields with seeded credentials (`sao.admin`, `it.dept`, and `jr.tulabing`) for rapid demonstration and testing.
- **Institutional Summary Panel (Right Column):** Highlights direct navigation to `/station` and summarizes core system capabilities (`Anti-Proxy Photo Card` and `SAO Analytics & Exports`).

---

### Figure 4.2: Standalone Schedule-Aware Smart Tap RFID Station (`StudentCheckinPage.tsx`)
![Figure 4.2: Standalone Schedule-Aware Smart Tap RFID Station](screenshots/fig-4-2-smart-tap-station.png)

**UI Breakdown & Functional Explanation:**  
Accessible at `/station` (with `/checkin` and `/checkout` normalized to `/station` via `history.replaceState`), this screen serves as the dedicated self-service or lobby-mounted RFID scanning terminal:
- **Station Header Bar:** Displays a live Philippine Standard Time (`en-PH`) clock updated every second, a compact 3-option **Schedule Mode Selector** (`Auto (Schedule)`, `Check-In`, `Check-Out`) allowing SAO staff to manually override the automated schedule phase, and an `SAO Dashboard` navigation button.
- **Active Schedule Mode Status Banner:** Dynamically reflects the resolved scan mode (`AUTO: CHECK-IN MODE`, `AUTO: CHECK-OUT MODE — Checkout window opened at [time]`, or `MANUAL OVERRIDE`) synchronized with the server clock (`autoScanMode` and `checkoutWindowStart` returned by `GET /api/public/events`).
- **Ongoing Event Card:** Polls `GET /api/public/events` every 8 seconds to display active `Ongoing` events. When multiple ongoing events exist, a `<select>` dropdown allows switching the target event while showing its category badge, live attendee count (`Checked In`), venue, scheduled time window, and `target_audience`.
- **RFID Card / UID Input Box:** Captures keyboard-wedge RFID reader input (or manual UID entry) with an `Auto-Focus` checkbox (`800 ms` focus-lock interval skipping `SELECT` and `INPUT` elements) and submits `{ eventId, rfidUid, overrideMode }` to `POST /api/public/scan`. Quick sample RFID chips (`0482910103`, `0482910104`, `0482910101`, `9999999999`) are provided below the input for immediate verification of valid, duplicate, and unregistered card states.

---

### Figure 4.3: Side-Docked Continuous Student ID Verification Pop-Up Stack (`StudentCheckinPage.tsx` & `KioskTerminalView.tsx`)
![Figure 4.3: Side-Docked Continuous Student ID Verification Pop-Up Stack](screenshots/fig-4-3-student-id-stack.png)

**UI Breakdown & Functional Explanation:**  
Designed to support continuous, high-throughput student queues without modal timers blocking the scanner input, every tap on `/station` or the Live Kiosk renders a floating **Student ID Verification Stack** anchored at the bottom-right corner (`370px–440px` wide):
- **Student ID Card Anatomy:** Each card features a maroon-and-gold institutional header (`SSC-R MANILA • STUDENT ID`), a dynamic status pill (`Time In` in green, `Time Out` in blue, or `Cooldown Active` / `Already Out` / `Alert` in amber/red), a bordered portrait photo retrieved from `/api/avatars/:studentId` with the monospace `student_id` underneath, the student's full name, a highlighted **Program (`course`)** badge and **Year Level**, and a highlighted **Time In / Time Out** verification box (or contextual alert message such as `No Check-In Record Found — Student must check in first.`).
- **Slide-Up & Sideways-Peek Stacking:** Newly tapped cards enter with a CSS upward slide animation (`scan-card-slide-up`), while consecutive taps smoothly shift earlier cards leftward (`translateX(-82px)` per index, capped at 3 visible cards) so the previous student's portrait remains visible for visual anti-proxy confirmation. Clicking any peeking card brings it back to the front and resets its timer.
- **Non-Blocking Auto-Fade:** Each card independently initiates a `1.5-second` opacity fade after `4 seconds` (`FADE_START_MS = 4000`) and unmounts at `5.5 seconds` (`FADE_REMOVE_MS = 5500`) without ever locking the RFID input field.

---

### Figure 4.4: Authenticated Workspace Shell & SAO Events Dashboard (`App.tsx` & `EventsManagerView.tsx`)
![Figure 4.4: Authenticated Workspace Shell & SAO Events Dashboard](screenshots/fig-4-4-events-dashboard.png)

**UI Breakdown & Functional Explanation:**  
Signing in as `SAO_Admin` loads the authenticated workspace shell (`App.tsx`) and defaults to the **SAO Events Dashboard** (`EventsManagerView.tsx`):
- **Global Suite Header & Navigation Rail:** The top maroon bar contains the **App Launcher** grid menu, a **Global Search** input that filters active views or jumps to `RFID Dir` on `Enter`, a `Smart Tap Station` (`/station`) shortcut button, the active **System Adapter & Database Pill** (`SQLITE • Local DB` or `MYSQL • Registrar API`), and the profile menu with `Sign out`. The left vertical navigation rail provides single-click switching across `Events`, `Kiosk`, `Reports`, and `RFID Dir`.
- **Events Command Ribbon & Status Sidebar:** Offers a `New Event` modal trigger, instant status filter tabs (`All Events`, `Upcoming`, `Ongoing`, `Completed`), an `Open Smart Tap Station (/station)` shortcut, and a left summary sidebar showing live event counts per lifecycle status.
- **Event Cards Grid:** Displays each college event with a color-coded left accent bar (green for `Ongoing`, maroon for `Upcoming`, tan for `Completed`), an inline status `<select>` dropdown (`PUT /api/events/:eventId`) that opens or closes RFID scanning immediately, venue, date/time range, `target_audience`, and live `checked-in attendees` count. Action buttons on each card allow launching the **Live Kiosk** pre-selected to that event (`Kiosk`), opening its **SAO Analytics** (`Report`), modifying details (`Edit`), or deleting the event (`Delete` via `DELETE /api/events/:eventId`).

---

### Figure 4.5: Create / Edit Official College Event Modal (`EventsManagerView.tsx`)
![Figure 4.5: Create / Edit Official College Event Modal](screenshots/fig-4-5-create-event-modal.png)

**UI Breakdown & Functional Explanation:**  
Opened from the `New Event` or `Edit` button in `EventsManagerView.tsx`, this modal form manages the full configuration of official SSC-R Manila events:
- **Structured Input Controls:** Collects `Event Name`, `Event Type` (`Seminar`, `Orientation`, `Cultural`, `Leadership`, `Assembly`), initial `Status` (`Upcoming`, `Ongoing`, `Completed`), `Venue` (curated campus venues such as `Bulwagang Recoletos`, `Bulwagang Diego Ciera`, `Little Theatre`, `St. Augustine Gymnasium`, and `Quadrangle`), `Date`, `Start Time`, `End Time` (which governs automatic Check-Out window calculation in `resolveEventScanMode`), `Target Audience` (22 institutional program/college options used by the Student Portal to determine attendance eligibility), and `Event Description / Notes`.
- **Submission & Persistence:** Submitting invokes `POST /api/events` (for creation) or `PUT /api/events/:eventId` (for updates), normalizes `HH:MM` times to `HH:MM:00`, validates required fields on both client and server, refreshes the event list, and closes the modal upon success.

---

### Figure 4.6: Live RFID Kiosk Terminal View (`KioskTerminalView.tsx`)
![Figure 4.6: Live RFID Kiosk Terminal View](screenshots/fig-4-6-live-kiosk.png)

**UI Breakdown & Functional Explanation:**  
The Live RFID Kiosk Terminal provides SAO operators with an active, hardware-integrated attendance console organized into three synchronized panes:
- **Command Ribbon:** Includes `Ready Scanner` (focuses the UID field), `Sync Feed` (`GET /api/kiosk/events/:eventId/live`), `Audio On / Muted` (controls Web Audio API `playBeep` tones for green/amber/red outcomes), `Serial Reader` (connects COM/USB RFID hardware via `navigator.serial` at `9600` baud), the 3-option **Scan Mode Selector** (`Auto (Schedule)`, `Check-In`, `Check-Out`), `Fullscreen`, and a live `Checked In / Active Students` turnout ratio badge.
- **Pane 1 (Event Check-In Folders):** Lists all events with live attendee counts and a progress bar comparing total check-ins against active students.
- **Pane 2 (Recent Check-Ins Feed):** Polls every 6 seconds and displays the 30 most recent attendance transactions ordered by latest `time_out` or `time_in`, allowing operators to click any row for verification.
- **Pane 3 (RFID Receiver & Anti-Proxy Inspection Pane):** Displays the active event status, the live schedule-mode status banner (`AUTO: CHECK-IN MODE` / `AUTO: CHECK-OUT MODE`), an `Auto-Lock Scanner Focus` checkbox, the RFID UID input form (`POST /api/kiosk/scan`), and an inspection card showing the selected student's portrait, course, year level, student ID, and verified `Time In` / `Time Out` timestamps.

---

### Figure 4.7: SAO Analytics & Categorized Reports View (`SaoAnalyticsView.tsx` & `AnalyticsCharts.tsx`)
![Figure 4.7: SAO Analytics & Categorized Reports View](screenshots/fig-4-7-sao-analytics.png)

**UI Breakdown & Functional Explanation:**  
The SAO Analytics & Reports view converts raw `attendance_logs` and `excused_absences` into actionable institutional insights via `GET /api/analytics/events`:
- **Reporting Command Ribbon:** Provides one-click `Print / PDF Report` (`window.print()` activating the `.print-only` A4 report layout), `Export Excel (.xlsx)` (generating a two-sheet workbook with `SAO Summary` and `Attendance Roster` via SheetJS), `Export CSV` (UTF-8 BOM formatted download), and `Reset Filters`.
- **Multi-Event Selector & Category Filters:** Allows toggling one or multiple events simultaneously for comparative turnout analysis, alongside 4-column filters (`Course`, `Year Level`, `Gender`, and `Name/ID Search`) and a query banner showing filtered vs. baseline check-in counts.
- **KPI Summary Cards & Chart.js Visualizations:** Renders four metric cards (`Total Attendees` with turnout percentage, `Gender Breakdown`, `Top Participating Course`, and `Peak Check-In Window` in 15-minute buckets) above four responsive Chart.js canvases: a stacked bar chart (`Attendance by Course & Year Level`), a doughnut chart (`Gender Distribution`), a 15-minute arrival timeline line chart (`Check-In Arrival Timeline`), and a grouped bar chart (`Multi-Event Turnout Comparison`, visible when 2+ events are selected).
- **Roster Tables:** Below the charts, administrators can inspect the **Filtered Attendance Roster** and manage non-attendees in the **Absent & Excused Students** table.

---

### Figure 4.8: SAO Excused Absence Adjudication Modal & Print-Ready Official Report (`SaoAnalyticsView.tsx`)
![Figure 4.8: SAO Excused Absence Adjudication Modal](screenshots/fig-4-8-excuse-modal.png)

**UI Breakdown & Functional Explanation:**  
Opened by clicking `Mark Excused` or `Edit Excuse` on a row inside the **Absent & Excused Students** table of `SaoAnalyticsView.tsx`, the **SAO Excused Absence Modal** formalizes non-attendance documentation:
- **Student & Event Context Card:** Displays the absent student's full name, `student_id`, academic program, year level, and the target event name.
- **Classification & Formality Inputs:** Provides a `Formal Classification` dropdown (`Excused`, `Excused — Medical`, `Excused — Official Business`, `Excused — Academic Conflict`, `Excused — Family Emergency`) and an `Excuse Letter / Formality Details` textarea.
- **Backend Synchronization:** Submitting calls `PUT /api/analytics/excuses`, which validates that the student has not already checked in (`409 Conflict` if present), records `approved_by` in `excused_absences`, and updates both the SAO Analytics excused counter and the student's personal **Student Portal** absence count. Existing excuses can also be reverted to `Absent (Unexcused)` via the trash icon (`DELETE /api/analytics/excuses/:eventId/:studentId`).

---

### Figure 4.9: Student & RFID Directory View (`StudentsDirectoryView.tsx`)
![Figure 4.9: Student & RFID Directory View](screenshots/fig-4-9-students-directory.png)

**UI Breakdown & Functional Explanation:**  
Shared between `SAO_Admin` (for RFID UID assignment) and `IT_Department` (for technical directory and account management) with role-aware controls, this 3-pane directory manages all student master records:
- **Command Ribbon:** Provides `New Student Contact`, `Bulk CSV Import`, contextual `Assign RFID UID` (shown to SAO) or `Edit` and `Delete` (shown to IT), and a role indicator badge (`SAO RFID UID Assignment` for SAO; active database/Registrar API adapter status for IT).
- **Pane 1 (Student Folders & Filters):** Filters students via `GET /api/students` by academic program (`All Sebastinians`, `BSIT`, `BSCS`, `BSBA`, `BSHM`, `BSA`), `Year Level` (`1st–4th Year`), and `Gender`.
- **Pane 2 (Searchable Contact List):** Supports real-time search by name, student ID, or RFID UID and displays each student's avatar, `Active`/`Inactive` badge, course, year level, and bound monospace `rfid_uid`.
- **Pane 3 (Contact Detail Reading Pane):** Displays the selected student's portrait, `Student Number`, highlighted `Bound RFID Card UID`, `Gender`, and `Directory Status`, along with the `Assign / Rebind RFID` button (opening the Student & RFID Binding modal where a card can be tapped directly into the UID input, validated for uniqueness via `PUT /api/students/:studentId`). When signed in as `IT_Department`, the technical `Student Login` provisioning button is also enabled.

---

### Figure 4.10: Student Login Provisioning & Bulk CSV Import Modals (`StudentsDirectoryView.tsx`)
![Figure 4.10: Provision Student Login Modal](screenshots/fig-4-10-student-login-modal.png)

**UI Breakdown & Functional Explanation:**  
Triggered from the `Student Login` button in `StudentsDirectoryView.tsx` (restricted exclusively to `IT_Department` by both the UI and `requireRole('IT_Department')` on `GET/PUT /api/students/:studentId/account`), the **Provision Student Login Modal** manages Student Portal credentials:
- **Username & Password Provisioning:** Displays the target student's name and `student_id`, loads any existing username on open (`GET /api/students/:studentId/account`), and allows IT staff to set or update the student's **Username** (e.g., `jr.tulabing`) and a temporary password (enforcing a 10-character minimum on manual provisioning). Saving calls `PUT /api/students/:studentId/account`, checks uniqueness across both `student_accounts` and staff `users`, and hashes the password with `scrypt`.
- **Companion Bulk CSV Import Modal:** Alongside account provisioning, the `Bulk CSV Import` button in the ribbon opens a modal with a downloadable CSV template (`scanattend-students-template.csv`), quote-aware client parsing (`parseCsvRecords`), a live row preview table, and batch upsert via `POST /api/students/bulk-import`.

---

### Figure 4.11: Student Attendance Self-Service Portal (`StudentAttendanceView.tsx` & `StudentAttendanceCharts.tsx`)
![Figure 4.11: Student Attendance Self-Service Portal](screenshots/fig-4-11-student-portal.png)

**UI Breakdown & Functional Explanation:**  
When a student signs in using their username and password (e.g., `jr.tulabing` / `welcome2baste`), `App.tsx` renders the **Student Attendance Portal**, backed by `GET /api/student/attendance`:
- **Student Header & Refresh Control:** Displays the authenticated student's full name, `student_id`, program (`course`), and `year_level` (derived strictly from the verified session token to prevent viewing other students' records), along with `Refresh` and `Sign out` buttons.
- **Personal KPI Summary Cards:** Computes four metrics scoped to program-eligible events (`isEligibleForEvent`): `Attendance Rate` (`attendanceRatePct`), `Attended` (completed eligible events attended), `Absences` (completed eligible events missed without an approved excuse), and `Open Events` (`Upcoming` or `Ongoing` eligible events).
- **Personal Attendance Charts (`StudentAttendanceCharts.tsx`):** Visualizes completed eligible events via an `Attendance by Event` bar chart and an `Attendance Summary` doughnut chart comparing attended events against absences.
- **Event Attendance History Table:** Lists all institutional events chronologically with event type, date, venue, color-coded status badge (`Present`, `Excused` accompanied by the SAO-approved `excuse_reason`, `Absent`, `In Progress`, `Upcoming`, or `Not Applicable`), and check-in time.

---

## 4.4 Database Design

### Database Overview

ScanAttend implements a relational database schema engineered for **MySQL 8.0+ / MariaDB 10.4+** (`database/schema.sql`, using the `InnoDB` storage engine and `utf8mb4_unicode_ci` character set for XAMPP/campus server deployment) paired with an identical **SQLite** schema (`server/db.js`, using Node.js `node:sqlite` with `PRAGMA foreign_keys = ON` and automatic non-destructive column migrations) for local standalone operation and automated integration testing.

The database consists of **six normalized tables**: `users`, `students`, `student_accounts`, `events`, `attendance_logs`, and `excused_absences`. Data integrity, anti-duplicate check-in enforcement, and cascading cleanup are guaranteed at the relational level through primary keys, foreign key constraints, `CHECK` constraints, and composite `UNIQUE` indexes.

---

### Tables / Collections Breakdown

#### 1. `users` Table
Stores administrative and technical staff credentials (`SAO_Admin` and `IT_Department`).

| Field / Column Name | Data Type | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- |
| `user_id` | `INT` (MySQL) / `INTEGER` (SQLite) | `PRIMARY KEY`, `AUTO_INCREMENT` | Unique numeric identifier for the staff user |
| `full_name` | `VARCHAR(150)` / `TEXT` | `NOT NULL` | Departmental display name (e.g., `SAO Department`, `IT Department`) |
| `email` | `VARCHAR(150)` / `TEXT` | `NOT NULL`, `UNIQUE` (`uq_users_email`) | Institutional email whose prefix serves as the staff login username |
| `password_hash` | `VARCHAR(255)` / `TEXT` | `NOT NULL` | Salted `scrypt` password digest formatted as `saltHex:derivedKeyHex` |
| `role` | `ENUM('SAO_Admin', 'IT_Department')` / `TEXT` | `NOT NULL`, `DEFAULT 'IT_Department'`, `CHECK` | Role governing RBAC authorization across SAO and IT modules |
| `created_at` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Account creation timestamp |

---

#### 2. `students` Table
Stores the master student directory and unique RFID card bindings queried by `LocalStudentDirectoryAdapter`.

| Field / Column Name | Data Type | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- |
| `student_id` | `VARCHAR(20)` / `TEXT` | `PRIMARY KEY` | Official institutional student number (e.g., `2023-00104`) |
| `rfid_uid` | `VARCHAR(64)` / `TEXT` | `NOT NULL`, `UNIQUE` (`uq_students_rfid_uid`), `INDEX` | Physical RFID card Unique Identifier bound to the student |
| `full_name` | `VARCHAR(150)` / `TEXT` | `NOT NULL` | Student's full name formatted as `Last, First M.` |
| `course` | `VARCHAR(20)` / `TEXT` | `NOT NULL`, `INDEX` (`idx_students_course_year`) | Academic degree program code (e.g., `BSIT`, `BSCS`, `BSBA`, `BSHM`, `BSA`) |
| `year_level` | `TINYINT` / `INTEGER` | `NOT NULL`, `CHECK (year_level BETWEEN 1 AND 4)` | Student's academic year level (`1` through `4`) |
| `gender` | `ENUM('Male', 'Female', 'Other')` / `TEXT` | `NOT NULL`, `CHECK` | Student's recorded gender for SAO demographic reporting |
| `profile_photo_url` | `VARCHAR(512)` / `TEXT` | `DEFAULT NULL` | URL or data URI to student portrait (defaults to `/api/avatars/:studentId`) |
| `status` | `ENUM('Active', 'Inactive')` / `TEXT` | `NOT NULL`, `DEFAULT 'Active'`, `INDEX` | Enrollment status; `Inactive` students are blocked from RFID check-in |
| `created_at` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` (`ON UPDATE`) | Last modification timestamp for profile or RFID rebinding updates |

---

#### 3. `student_accounts` Table
Stores Student Portal sign-in credentials mapped one-to-one with `students`.

| Field / Column Name | Data Type | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- |
| `student_id` | `VARCHAR(20)` / `TEXT` | `PRIMARY KEY`, Logical `FK` → `students(student_id)` | Student number linking the login account to a student directory profile |
| `email` | `VARCHAR(150)` / `TEXT` | `NOT NULL`, `UNIQUE` (`uq_student_accounts_email`) | Student login username (e.g., `jr.tulabing`) or institutional email identifier |
| `password_hash` | `VARCHAR(255)` / `TEXT` | `NOT NULL` | Salted `scrypt` password hash (seeded with default `'welcome2baste'`) |
| `created_at` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Credential provisioning timestamp |
| `updated_at` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` (`ON UPDATE`) | Last credential update timestamp |

---

#### 4. `events` Table
Stores official SSC-R Manila events managed by the Student Affairs Office.

| Field / Column Name | Data Type | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- |
| `event_id` | `INT` / `INTEGER` | `PRIMARY KEY`, `AUTO_INCREMENT` | Unique numeric identifier for the event |
| `event_name` | `VARCHAR(200)` / `TEXT` | `NOT NULL` | Official title of the college event |
| `event_type` | `ENUM('Seminar', 'Orientation', 'Cultural', 'Leadership', 'Assembly')` / `TEXT` | `NOT NULL`, `CHECK` | Categorized activity classification |
| `venue` | `VARCHAR(150)` / `TEXT` | `NOT NULL` | Campus venue where the event is held |
| `event_date` | `DATE` / `TEXT` | `NOT NULL`, `INDEX` (`idx_events_status_date`) | Scheduled calendar date (`YYYY-MM-DD`) |
| `start_time` | `TIME` / `TEXT` | `NOT NULL` | Scheduled start time (`HH:MM:SS`) |
| `end_time` | `TIME` / `TEXT` | `NOT NULL` | Scheduled end time (`HH:MM:SS`) used by `resolveEventScanMode` |
| `status` | `ENUM('Upcoming', 'Ongoing', 'Completed')` / `TEXT` | `NOT NULL`, `DEFAULT 'Upcoming'`, `INDEX` | Lifecycle state controlling whether RFID scanning is active |
| `target_audience` | `VARCHAR(150)` / `TEXT` | `DEFAULT 'All College Students'` | Target academic program(s) evaluated for student eligibility and absences |
| `description` | `TEXT` | `DEFAULT NULL` | Optional event description, agenda, or attendance instructions |
| `created_by` | `INT` / `INTEGER` | `NOT NULL`, `FK` (`fk_events_created_by`) → `users(user_id)` | Staff `user_id` who created the event (`ON DELETE RESTRICT`) |
| `created_at` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Event creation timestamp |

---

#### 5. `attendance_logs` Table
Stores verified real-time RFID check-in (`time_in`) and check-out (`time_out`) transactions.

| Field / Column Name | Data Type | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- |
| `log_id` | `INT` / `INTEGER` | `PRIMARY KEY`, `AUTO_INCREMENT` | Unique numeric attendance transaction identifier |
| `event_id` | `INT` / `INTEGER` | `NOT NULL`, `FK` (`fk_logs_event`) → `events(event_id)`, `UNIQUE` (`uq_event_student`) | Event attended (`ON DELETE CASCADE`) |
| `student_id` | `VARCHAR(20)` / `TEXT` | `NOT NULL`, `FK` (`fk_logs_student`) → `students(student_id)`, `UNIQUE` (`uq_event_student`) | Student who tapped in (`ON DELETE CASCADE`) |
| `rfid_uid` | `VARCHAR(64)` / `TEXT` | `NOT NULL`, `INDEX` (`idx_logs_rfid_uid`) | Snapshot of the RFID Card UID presented at the time of check-in |
| `time_in` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP`, `INDEX` (`idx_logs_event_time`) | Asia/Manila check-in timestamp (`YYYY-MM-DD HH:MM:SS`) |
| `time_out` | `TIMESTAMP` / `TEXT` | `NULL`, `DEFAULT NULL` | Asia/Manila check-out timestamp; `NULL` until check-out tap is verified |
| `verified_by` | `INT` / `INTEGER` | `NOT NULL`, `FK` (`fk_logs_verified_by`) → `users(user_id)` | Verifying staff `user_id` or default SAO event owner (`ON DELETE RESTRICT`) |

---

#### 6. `excused_absences` Table
Stores SAO-adjudicated excused absence records for students who could not attend an event.

| Field / Column Name | Data Type | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- |
| `excuse_id` | `INT` / `INTEGER` | `PRIMARY KEY`, `AUTO_INCREMENT` | Unique numeric identifier for the excused absence record |
| `event_id` | `INT` / `INTEGER` | `NOT NULL`, `FK` (`fk_excused_event`) → `events(event_id)`, `UNIQUE` (`uq_excused_event_student`) | Event for which the student is excused (`ON DELETE CASCADE`) |
| `student_id` | `VARCHAR(20)` / `TEXT` | `NOT NULL`, `FK` (`fk_excused_student`) → `students(student_id)`, `UNIQUE` (`uq_excused_event_student`) | Excused student (`ON DELETE CASCADE`) |
| `status` | `VARCHAR(60)` / `TEXT` | `NOT NULL`, `DEFAULT 'Excused'` | Formal excuse classification (e.g., `Excused — Medical`) |
| `reason` | `VARCHAR(255)` / `TEXT` | `NOT NULL` | Documented excuse letter or formality note |
| `approved_by` | `INT` / `INTEGER` | `NOT NULL`, `FK` (`fk_excused_approved_by`) → `users(user_id)` | `SAO_Admin` user who recorded/approved the excuse (`ON DELETE RESTRICT`) |
| `created_at` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Initial approval timestamp |
| `updated_at` | `TIMESTAMP` / `TEXT` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` (`ON UPDATE`) | Last update timestamp |

---

### Relationships

1. **`users` to `events` (One-to-Many):** One administrative user (`users.user_id`) can create multiple college events (`events.created_by` via `fk_events_created_by`, `ON UPDATE CASCADE ON DELETE RESTRICT`).
2. **`users` to `attendance_logs` (One-to-Many):** One staff account (`users.user_id`) can verify multiple RFID attendance transactions (`attendance_logs.verified_by` via `fk_logs_verified_by`, `ON UPDATE CASCADE ON DELETE RESTRICT`). For unauthenticated `/station` taps, `resolveDefaultVerifierId` attributes `verified_by` to the event's `created_by` administrator.
3. **`users` to `excused_absences` (One-to-Many):** One SAO administrator (`users.user_id`) can approve multiple excused absence records (`excused_absences.approved_by` via `fk_excused_approved_by`, `ON UPDATE CASCADE ON DELETE RESTRICT`).
4. **`students` to `student_accounts` (One-to-One):** Each student record (`students.student_id`) maps to at most one portal credential row (`student_accounts.student_id`, primary key). Deleting a student via `DELETE /api/students/:studentId` explicitly removes the corresponding `student_accounts` record.
5. **`events` to `attendance_logs` (One-to-Many) & `students` to `attendance_logs` (One-to-Many):** `attendance_logs` acts as an associative transaction entity resolving the Many-to-Many attendance relationship between `events` (`fk_logs_event`, `ON DELETE CASCADE`) and `students` (`fk_logs_student`, `ON DELETE CASCADE`), constrained by `UNIQUE KEY uq_event_student (event_id, student_id)` so a student can have at most one attendance log per event.
6. **`events` to `excused_absences` (One-to-Many) & `students` to `excused_absences` (One-to-Many):** `excused_absences` resolves excused non-attendance between `events` (`fk_excused_event`, `ON DELETE CASCADE`) and `students` (`fk_excused_student`, `ON DELETE CASCADE`), constrained by `UNIQUE KEY uq_excused_event_student (event_id, student_id)` so a student can hold at most one excuse record per event, mutually exclusive with `attendance_logs` at the application service layer.

```mermaid
erDiagram
    users {
        INT user_id PK
        VARCHAR full_name
        VARCHAR email UK
        VARCHAR password_hash
        ENUM role
        TIMESTAMP created_at
    }

    students {
        VARCHAR student_id PK
        VARCHAR rfid_uid UK
        VARCHAR full_name
        VARCHAR course
        TINYINT year_level
        ENUM gender
        VARCHAR profile_photo_url
        ENUM status
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    student_accounts {
        VARCHAR student_id PK
        VARCHAR email UK
        VARCHAR password_hash
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    events {
        INT event_id PK
        VARCHAR event_name
        ENUM event_type
        VARCHAR venue
        DATE event_date
        TIME start_time
        TIME end_time
        ENUM status
        VARCHAR target_audience
        TEXT description
        INT created_by FK
        TIMESTAMP created_at
    }

    attendance_logs {
        INT log_id PK
        INT event_id FK
        VARCHAR student_id FK
        VARCHAR rfid_uid
        TIMESTAMP time_in
        TIMESTAMP time_out
        INT verified_by FK
    }

    excused_absences {
        INT excuse_id PK
        INT event_id FK
        VARCHAR student_id FK
        VARCHAR status
        VARCHAR reason
        INT approved_by FK
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    users ||--o{ events : "creates (created_by)"
    users ||--o{ attendance_logs : "verifies (verified_by)"
    users ||--o{ excused_absences : "approves (approved_by)"
    students ||--o| student_accounts : "authenticates via (student_id)"
    events ||--o{ attendance_logs : "records (event_id)"
    students ||--o{ attendance_logs : "taps in/out (student_id)"
    events ||--o{ excused_absences : "excuses for (event_id)"
    students ||--o{ excused_absences : "granted excuse (student_id)"
```
