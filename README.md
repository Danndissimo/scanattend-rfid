# ScanAttend — RFID Event Attendance & SAO Analytics System

**San Sebastian College–Recoletos Manila • Student Affairs Office (SAO)**

ScanAttend replaces manual paper sign-in sheets and spreadsheets at official college events (seminars, orientations, cultural shows, leadership programs, and assemblies) with contactless RFID Student ID scanning, anti-proxy photo verification, duplicate-tap blocking, and categorized SAO post-event analytics.

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, `chart.js`, `lucide-react`, `xlsx`
- **Backend:** Node.js 22 + Express 4 REST API
- **Database:** MySQL / MariaDB (`database/schema.sql`, `mysql2`) + Zero-Config SQLite mode (`node:sqlite`) for instant local testing
- **Modular Student Directory Adapter:** `server/adapters/studentDirectoryAdapter.js` decouples the Kiosk & Analytics modules from the `students` table so it can be swapped to the central **SSC-R Manila Registrar API** via `.env` (`STUDENT_DIRECTORY_SOURCE=registrar_api`) without modifying UI or route controllers.

---

## Core Modules

1. **Authentication & RBAC (`SAO_Admin` & `IT_Department`):**
   - `SAO_Admin` (SAO Director): Full access to Events Manager (event creation & management), Live RFID Kiosk & attendance monitoring, and SAO Post-Event Analytics & Exports.
   - `IT_Department`: Dedicated access to Student & RFID Directory (student UID registration, CRUD, Bulk CSV Import, and student portal account provisioning).
2. **Live RFID Kiosk Terminal (Anti-Proxy & Real-Time):**
   - Auto-focused input for USB keyboard-wedge RFID readers (UID + `Enter`) plus optional Web Serial API reader support.
   - **Red Alert:** Unregistered RFID Card or Inactive student record.
   - **Amber Warning:** Duplicate Tap (enforced both in code and via MySQL `UNIQUE (event_id, student_id)`).
   - **Green Success Card (4.5s):** Displays Profile Photo, Full Name, Student Number, Course, and Year Level for visual anti-proxy confirmation.
3. **SAO Post-Event Analytics & Categorized Reports:**
   - Single-event or multi-event comparison.
   - Filter dynamically by **Course**, **Year Level (1st–4th)**, **Gender**, or quick SAO query presets (e.g., *4th Year BSIT*, *Female Attendees*).
   - Charts via **Chart.js**: Course & Year Level Stacked Bar, Gender Distribution Doughnut, 15-Minute Arrival Timeline Line Chart, and Multi-Event Comparison.
   - One-click **CSV**, **Excel (`.xlsx`)**, and **Print-Ready Official SAO PDF Report**.

---

## Running Locally

### Option A: Zero-Config Local Run (Instant Preview / SQLite)

```bash
# 1. Install dependencies
npm install

# 2. Run automated API, RBAC, Kiosk & Analytics tests
npm test

# 3. Start both backend API (:3001) and Vite frontend (:5173)
npm run dev
```

Open **http://localhost:5173** in your browser.

### Option B: Running with Local MySQL / XAMPP MariaDB

1. Start **MySQL** in XAMPP Control Panel (port `3306`).
2. Import `database/schema.sql` using phpMyAdmin, MySQL CLI, or the built-in seed script:
   ```bash
   # Using XAMPP MySQL CLI:
   C:\xampp\mysql\bin\mysql.exe -u root < database/schema.sql
   # OR using Node script (after creating .env):
   npm run db:seed-mysql
   ```
3. Copy `.env.example` to `.env` and set `DB_DRIVER=mysql`:
   ```env
   DB_DRIVER=mysql
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=
   MYSQL_DATABASE=scanattend_sscrm
   ```
4. Start the server:
   ```bash
   npm run build
   npm start
   ```

---

## Demo Accounts & Hardware / Keyboard Testing

| Role | Email | Password |
|---|---|---|
| **SAO Director** | `sao.admin@sscrm.edu.ph` | `SaoAdmin@2026` |
| **IT Department** | `it.dept@sscrm.edu.ph` | `ItDept@2026` |
| **Student Portal** | `student.demo@sscrm.edu.ph` | `Student@2026` |

IT Department staff can provision or reset a student's portal credentials from the student's
directory profile using **Student Login**. Student accounts only see their own event attendance;
absences are counted for completed events whose target audience includes their program or all
students. Change demo credentials before using a production deployment.

### Testing With a Physical USB RFID Reader
1. Plug in your 13.56 MHz / 125 kHz USB RFID reader (HID keyboard-wedge mode).
2. Open **Live RFID Kiosk** and ensure **Auto-Lock Focus** is checked.
3. Tap any registered RFID card on the reader — it types the UID + `Enter` automatically.

### Testing Without Hardware (Keyboard Simulation)
On the **Live RFID Kiosk** screen, type any UID into the receiver input and press `Enter`, or click the **Simulate Card Tap** buttons:
- `0482910103` — Valid check-in (**Rapay, Dann Anthony F.**, BSIT Year 4) -> **Green Success**
- `0482910104` — Valid check-in (**Tulabing, Jhon Raven M.**, BSIT Year 4) -> **Green Success**
- `0482910101` — Already checked in (**Espiritu, Iubilaeum C.**) -> **Amber Duplicate Warning**
- `9999999999` — Unknown card -> **Red Unregistered Alert**
- `0482910305` — Inactive student -> **Red Inactive Alert**
