-- ============================================================================
-- ScanAttend: RFID Event Attendance & SAO Analytics System
-- Institution: San Sebastian College-Recoletos Manila (Student Affairs Office)
-- Target RDBMS: MySQL 8.0+ / MariaDB 10.4+ (XAMPP compatible)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `scanattend_sscrm`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `scanattend_sscrm`;

-- Drop existing tables in dependency order for clean re-initialization
DROP TABLE IF EXISTS `excused_absences`;
DROP TABLE IF EXISTS `attendance_logs`;
DROP TABLE IF EXISTS `events`;
DROP TABLE IF EXISTS `student_accounts`;
DROP TABLE IF EXISTS `students`;
DROP TABLE IF EXISTS `users`;

-- ----------------------------------------------------------------------------
-- 1. users (SAO Director & IT Department)
-- ----------------------------------------------------------------------------
CREATE TABLE `users` (
  `user_id` INT AUTO_INCREMENT PRIMARY KEY,
  `full_name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('SAO_Admin', 'IT_Department') NOT NULL DEFAULT 'IT_Department',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. students (Local Mock Server / Student Directory)
--    Designed so a Registrar Server Adapter can replace/sync this table later.
-- ----------------------------------------------------------------------------
CREATE TABLE `students` (
  `student_id` VARCHAR(20) PRIMARY KEY,
  `rfid_uid` VARCHAR(64) NOT NULL,
  `full_name` VARCHAR(150) NOT NULL,
  `course` VARCHAR(20) NOT NULL,
  `year_level` TINYINT NOT NULL,
  `gender` ENUM('Male', 'Female', 'Other') NOT NULL,
  `profile_photo_url` VARCHAR(512) DEFAULT NULL,
  `status` ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_students_rfid_uid` (`rfid_uid`),
  KEY `idx_students_course_year` (`course`, `year_level`),
  KEY `idx_students_status` (`status`),
  CONSTRAINT `chk_students_year_level` CHECK (`year_level` BETWEEN 1 AND 4)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. student_accounts (IT-provisioned student portal credentials)
-- ----------------------------------------------------------------------------
CREATE TABLE `student_accounts` (
  `student_id` VARCHAR(20) NOT NULL PRIMARY KEY,
  `email` VARCHAR(150) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_student_accounts_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. events (Official SSC-R Manila College Events)
-- ----------------------------------------------------------------------------
CREATE TABLE `events` (
  `event_id` INT AUTO_INCREMENT PRIMARY KEY,
  `event_name` VARCHAR(200) NOT NULL,
  `event_type` ENUM('Seminar', 'Orientation', 'Cultural', 'Leadership', 'Assembly') NOT NULL,
  `venue` VARCHAR(150) NOT NULL,
  `event_date` DATE NOT NULL,
  `start_time` TIME NOT NULL,
  `end_time` TIME NOT NULL,
  `status` ENUM('Upcoming', 'Ongoing', 'Completed') NOT NULL DEFAULT 'Upcoming',
  `target_audience` VARCHAR(150) DEFAULT 'All College Students',
  `description` TEXT DEFAULT NULL,
  `created_by` INT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_events_status_date` (`status`, `event_date`),
  CONSTRAINT `fk_events_created_by`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`user_id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. attendance_logs (Real-Time RFID Check-In Records)
--    UNIQUE (event_id, student_id) enforces anti-duplicate check-in at DB level.
-- ----------------------------------------------------------------------------
CREATE TABLE `attendance_logs` (
  `log_id` INT AUTO_INCREMENT PRIMARY KEY,
  `event_id` INT NOT NULL,
  `student_id` VARCHAR(20) NOT NULL,
  `rfid_uid` VARCHAR(64) NOT NULL,
  `time_in` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `time_out` TIMESTAMP NULL DEFAULT NULL,
  `verified_by` INT NOT NULL,
  UNIQUE KEY `uq_event_student` (`event_id`, `student_id`),
  KEY `idx_logs_event_time` (`event_id`, `time_in`),
  KEY `idx_logs_rfid_uid` (`rfid_uid`),
  CONSTRAINT `fk_logs_event`
    FOREIGN KEY (`event_id`) REFERENCES `events` (`event_id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_logs_student`
    FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_logs_verified_by`
    FOREIGN KEY (`verified_by`) REFERENCES `users` (`user_id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. excused_absences (SAO-Approved Excused Absences for Event Non-Attendees)
-- ----------------------------------------------------------------------------
CREATE TABLE `excused_absences` (
  `excuse_id` INT AUTO_INCREMENT PRIMARY KEY,
  `event_id` INT NOT NULL,
  `student_id` VARCHAR(20) NOT NULL,
  `status` VARCHAR(60) NOT NULL DEFAULT 'Excused',
  `reason` VARCHAR(255) NOT NULL,
  `approved_by` INT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_excused_event_student` (`event_id`, `student_id`),
  CONSTRAINT `fk_excused_event`
    FOREIGN KEY (`event_id`) REFERENCES `events` (`event_id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_excused_student`
    FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_excused_approved_by`
    FOREIGN KEY (`approved_by`) REFERENCES `users` (`user_id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- SEED DATA
-- Password hashes below use Node.js scrypt format ("salt:hash") matching
-- server/security.js:
--   sao.admin@sscrm.edu.ph    -> SaoAdmin@2026
--   it.dept@sscrm.edu.ph      -> ItDept@2026
--   student.demo@sscrm.edu.ph -> Student@2026 (linked to 2023-00103)
-- ============================================================================

INSERT INTO `users` (`user_id`, `full_name`, `email`, `password_hash`, `role`) VALUES
  (1, 'Dr. Elena Mendoza (SAO Director)', 'sao.admin@sscrm.edu.ph', '19126d63030f7be23721b3a50e1f25bf:39de1f2deab3a5c8f13880ede528b24a0833fd7d1cae3b6b9996f5d92478f45f65d0c580ed9534a31d6bab7e8a95ed725cfbf554d7ce8fff177d72d8c14d544e', 'SAO_Admin'),
  (2, 'Marco Villanueva (IT Department)', 'it.dept@sscrm.edu.ph', '4aba8d89830b01732376246139d3ed30:d77f472929b0bd3c3f672aa22f39cf420565cc0438046df2a0ac3b02c64208d35e701d058ee8cac1d7c37e500628952e86663b25f97ea26135503c9d5151a829', 'IT_Department');

INSERT INTO `student_accounts` (`student_id`, `email`, `password_hash`) VALUES
  ('2023-00103', 'student.demo@sscrm.edu.ph', '459ad60c6d8aa5b5e0fe627540bcba74:efe7065d688035e3300a7079adb0e77288421fd7017de05d60fe94f5a6500c79abd0dff9fd30038373695c8b7d90f139586dd58b539fb6ac034ab41b1d26d68d');

-- 24 Realistic Sebastinian Students across BSIT, BSCS, BSBA, BSHM, BSA (Years 1-4)
INSERT INTO `students` (`student_id`, `rfid_uid`, `full_name`, `course`, `year_level`, `gender`, `profile_photo_url`, `status`) VALUES
  ('2023-00101', '0482910101', 'Espiritu, Iubilaeum C.', 'BSIT', 4, 'Female', '/api/avatars/2023-00101', 'Active'),
  ('2023-00102', '0482910102', 'Puspus, Nicos Rafael F.', 'BSIT', 4, 'Male', '/api/avatars/2023-00102', 'Active'),
  ('2023-00103', '0482910103', 'Rapay, Dann Anthony F.', 'BSIT', 4, 'Male', '/api/avatars/2023-00103', 'Active'),
  ('2023-00104', '0482910104', 'Tulabing, Jhon Raven M.', 'BSIT', 4, 'Male', '/api/avatars/2023-00104', 'Active'),
  ('2023-00105', '0482910105', 'Santos, Bianca Nicole R.', 'BSIT', 4, 'Female', '/api/avatars/2023-00105', 'Active'),
  ('2024-00201', '0482910201', 'Reyes, Gabriel Angelo T.', 'BSIT', 3, 'Male', '/api/avatars/2024-00201', 'Active'),
  ('2024-00202', '0482910202', 'Mendoza, Patricia Mae L.', 'BSIT', 3, 'Female', '/api/avatars/2024-00202', 'Active'),
  ('2025-00301', '0482910301', 'Bautista, Miguel Luis S.', 'BSIT', 2, 'Male', '/api/avatars/2025-00301', 'Active'),
  ('2026-00401', '0482910401', 'Cruz, Sofia Isabel D.', 'BSIT', 1, 'Female', '/api/avatars/2026-00401', 'Active'),
  ('2023-00106', '0482910106', 'Aquino, Carlo Lorenzo P.', 'BSCS', 4, 'Male', '/api/avatars/2023-00106', 'Active'),
  ('2024-00203', '0482910203', 'Villareal, Clarisse Anne G.', 'BSCS', 3, 'Female', '/api/avatars/2024-00203', 'Active'),
  ('2025-00302', '0482910302', 'Navarro, Ethan Kyle V.', 'BSCS', 2, 'Male', '/api/avatars/2025-00302', 'Active'),
  ('2026-00402', '0482910402', 'Garcia, Alyssa Camille B.', 'BSCS', 1, 'Female', '/api/avatars/2026-00402', 'Active'),
  ('2023-00107', '0482910107', 'Torres, Danielle Joy C.', 'BSBA', 4, 'Female', '/api/avatars/2023-00107', 'Active'),
  ('2024-00204', '0482910204', 'Delos Reyes, Justine Mark A.', 'BSBA', 3, 'Male', '/api/avatars/2024-00204', 'Active'),
  ('2025-00303', '0482910303', 'Fernandez, Mikaela Rose N.', 'BSBA', 2, 'Female', '/api/avatars/2025-00303', 'Active'),
  ('2026-00403', '0482910403', 'Ocampo, Dominic Andrei E.', 'BSBA', 1, 'Male', '/api/avatars/2026-00403', 'Active'),
  ('2023-00108', '0482910108', 'Alvarez, Samantha Denise K.', 'BSHM', 4, 'Female', '/api/avatars/2023-00108', 'Active'),
  ('2024-00205', '0482910205', 'Salazar, Joaquin Paolo H.', 'BSHM', 3, 'Male', '/api/avatars/2024-00205', 'Active'),
  ('2025-00304', '0482910304', 'Morales, Therese Camille Y.', 'BSHM', 2, 'Female', '/api/avatars/2025-00304', 'Active'),
  ('2026-00404', '0482910404', 'Pascual, Nathan Xavier Q.', 'BSHM', 1, 'Other', '/api/avatars/2026-00404', 'Active'),
  ('2023-00109', '0482910109', 'Mercado, Angelica Faith W.', 'BSA', 4, 'Female', '/api/avatars/2023-00109', 'Active'),
  ('2024-00206', '0482910206', 'Castillo, Rafael Joaquin Z.', 'BSA', 3, 'Male', '/api/avatars/2024-00206', 'Active'),
  ('2025-00305', '0482910305', 'Dizon, Kirsten Paula M.', 'BSA', 2, 'Female', '/api/avatars/2025-00305', 'Inactive');

-- 3 Official SSC-R Manila Events
INSERT INTO `events` (`event_id`, `event_name`, `event_type`, `venue`, `event_date`, `start_time`, `end_time`, `status`, `target_audience`, `description`, `created_by`) VALUES
  (1, 'Sebastinian AI & Cybersecurity Seminar 2026', 'Seminar', 'Bulwagang Recoletos', '2026-12-03', '08:30:00', '12:00:00', 'Ongoing', 'BSIT, BSCS & All Interested Students', 'Annual technology seminar covering practical AI systems and campus cybersecurity awareness.', 1),
  (2, 'SSC-R General Student Orientation & Org Fair', 'Orientation', 'St. Augustine Gymnasium', '2026-11-20', '09:00:00', '16:00:00', 'Completed', 'All College Students', 'Campus-wide orientation and student organization fair hosted by the Student Affairs Office.', 1),
  (3, 'SAO Student Leadership & Governance Summit', 'Leadership', 'Audio-Visual Room 1', '2026-12-12', '13:00:00', '17:00:00', 'Upcoming', 'Student Leaders & Class Officers', 'Leadership formation workshop and governance planning for recognized student organizations.', 1);

-- Pre-seeded Attendance Logs across 15-minute intervals for immediate SAO Analytics
-- Note: 4th Year BSIT students '2023-00103' (Rapay) and '2023-00104' (Tulabing) are intentionally
-- NOT checked in yet for Event 1 so you can test live RFID tapping immediately!
INSERT INTO `attendance_logs` (`event_id`, `student_id`, `rfid_uid`, `time_in`, `verified_by`) VALUES
  (1, '2023-00101', '0482910101', '2026-12-03 08:32:14', 1),
  (1, '2023-00102', '0482910102', '2026-12-03 08:36:40', 1),
  (1, '2023-00105', '0482910105', '2026-12-03 08:41:05', 1),
  (1, '2023-00106', '0482910106', '2026-12-03 08:44:22', 1),
  (1, '2024-00201', '0482910201', '2026-12-03 08:47:19', 1),
  (1, '2024-00202', '0482910202', '2026-12-03 08:49:51', 1),
  (1, '2024-00203', '0482910203', '2026-12-03 08:52:08', 1),
  (1, '2023-00107', '0482910107', '2026-12-03 08:55:33', 1),
  (1, '2025-00301', '0482910301', '2026-12-03 09:02:11', 1),
  (1, '2025-00302', '0482910302', '2026-12-03 09:04:45', 1),
  (1, '2023-00108', '0482910108', '2026-12-03 09:07:29', 1),
  (1, '2023-00109', '0482910109', '2026-12-03 09:11:18', 1),
  (1, '2024-00204', '0482910204', '2026-12-03 09:14:02', 1),
  (1, '2025-00303', '0482910303', '2026-12-03 09:18:47', 1),
  (1, '2026-00401', '0482910401', '2026-12-03 09:24:10', 1),
  (1, '2026-00404', '0482910404', '2026-12-03 09:33:55', 1),

  (2, '2026-00401', '0482910401', '2026-11-20 08:46:12', 1),
  (2, '2026-00402', '0482910402', '2026-11-20 08:48:30', 1),
  (2, '2026-00403', '0482910403', '2026-11-20 08:51:04', 1),
  (2, '2026-00404', '0482910404', '2026-11-20 08:55:19', 1),
  (2, '2025-00301', '0482910301', '2026-11-20 09:03:22', 1),
  (2, '2025-00302', '0482910302', '2026-11-20 09:06:11', 1),
  (2, '2025-00303', '0482910303', '2026-11-20 09:09:44', 1),
  (2, '2025-00304', '0482910304', '2026-11-20 09:12:59', 1),
  (2, '2024-00201', '0482910201', '2026-11-20 09:17:08', 1),
  (2, '2024-00205', '0482910205', '2026-11-20 09:21:35', 1),
  (2, '2024-00206', '0482910206', '2026-11-20 09:28:17', 1),
  (2, '2023-00101', '0482910101', '2026-11-20 09:35:02', 1),
  (2, '2023-00102', '0482910102', '2026-11-20 09:38:48', 1);
