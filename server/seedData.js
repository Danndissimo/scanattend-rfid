export const SEED_USERS = [
  {
    user_id: 1,
    full_name: 'Dr. Elena Mendoza (SAO Director)',
    email: 'sao.admin@sscrm.edu.ph',
    password_hash:
      '19126d63030f7be23721b3a50e1f25bf:39de1f2deab3a5c8f13880ede528b24a0833fd7d1cae3b6b9996f5d92478f45f65d0c580ed9534a31d6bab7e8a95ed725cfbf554d7ce8fff177d72d8c14d544e',
    role: 'SAO_Admin',
  },
  {
    user_id: 2,
    full_name: 'Marco Villanueva (SAO Event Staff)',
    email: 'event.staff@sscrm.edu.ph',
    password_hash:
      '3b624aeafb91c348111ed6b70b327e4b:8e9fbecab6f1c29e4ef7727ba869c4543064304d736086e7edbb5e17e4dec1f68ec226cbb8f6e9ac7aaa3008ac7fc1d18607afc6895ef2c8382854fde06fec96',
    role: 'Event_Staff',
  },
];

export const SEED_STUDENT_ACCOUNTS = [
  {
    student_id: '2023-00103',
    email: 'student.demo@sscrm.edu.ph',
    password_hash:
      '459ad60c6d8aa5b5e0fe627540bcba74:efe7065d688035e3300a7079adb0e77288421fd7017de05d60fe94f5a6500c79abd0dff9fd30038373695c8b7d90f139586dd58b539fb6ac034ab41b1d26d68d',
  },
];

export const SEED_STUDENTS = [
  { student_id: '2023-00101', rfid_uid: '0482910101', full_name: 'Espiritu, Iubilaeum C.', course: 'BSIT', year_level: 4, gender: 'Female', status: 'Active' },
  { student_id: '2023-00102', rfid_uid: '0482910102', full_name: 'Puspus, Nicos Rafael F.', course: 'BSIT', year_level: 4, gender: 'Male', status: 'Active' },
  { student_id: '2023-00103', rfid_uid: '0482910103', full_name: 'Rapay, Dann Anthony F.', course: 'BSIT', year_level: 4, gender: 'Male', status: 'Active' },
  { student_id: '2023-00104', rfid_uid: '0482910104', full_name: 'Tulabing, Jhon Raven M.', course: 'BSIT', year_level: 4, gender: 'Male', status: 'Active' },
  { student_id: '2023-00105', rfid_uid: '0482910105', full_name: 'Santos, Bianca Nicole R.', course: 'BSIT', year_level: 4, gender: 'Female', status: 'Active' },
  { student_id: '2024-00201', rfid_uid: '0482910201', full_name: 'Reyes, Gabriel Angelo T.', course: 'BSIT', year_level: 3, gender: 'Male', status: 'Active' },
  { student_id: '2024-00202', rfid_uid: '0482910202', full_name: 'Mendoza, Patricia Mae L.', course: 'BSIT', year_level: 3, gender: 'Female', status: 'Active' },
  { student_id: '2025-00301', rfid_uid: '0482910301', full_name: 'Bautista, Miguel Luis S.', course: 'BSIT', year_level: 2, gender: 'Male', status: 'Active' },
  { student_id: '2026-00401', rfid_uid: '0482910401', full_name: 'Cruz, Sofia Isabel D.', course: 'BSIT', year_level: 1, gender: 'Female', status: 'Active' },
  { student_id: '2023-00106', rfid_uid: '0482910106', full_name: 'Aquino, Carlo Lorenzo P.', course: 'BSCS', year_level: 4, gender: 'Male', status: 'Active' },
  { student_id: '2024-00203', rfid_uid: '0482910203', full_name: 'Villareal, Clarisse Anne G.', course: 'BSCS', year_level: 3, gender: 'Female', status: 'Active' },
  { student_id: '2025-00302', rfid_uid: '0482910302', full_name: 'Navarro, Ethan Kyle V.', course: 'BSCS', year_level: 2, gender: 'Male', status: 'Active' },
  { student_id: '2026-00402', rfid_uid: '0482910402', full_name: 'Garcia, Alyssa Camille B.', course: 'BSCS', year_level: 1, gender: 'Female', status: 'Active' },
  { student_id: '2023-00107', rfid_uid: '0482910107', full_name: 'Torres, Danielle Joy C.', course: 'BSBA', year_level: 4, gender: 'Female', status: 'Active' },
  { student_id: '2024-00204', rfid_uid: '0482910204', full_name: 'Delos Reyes, Justine Mark A.', course: 'BSBA', year_level: 3, gender: 'Male', status: 'Active' },
  { student_id: '2025-00303', rfid_uid: '0482910303', full_name: 'Fernandez, Mikaela Rose N.', course: 'BSBA', year_level: 2, gender: 'Female', status: 'Active' },
  { student_id: '2026-00403', rfid_uid: '0482910403', full_name: 'Ocampo, Dominic Andrei E.', course: 'BSBA', year_level: 1, gender: 'Male', status: 'Active' },
  { student_id: '2023-00108', rfid_uid: '0482910108', full_name: 'Alvarez, Samantha Denise K.', course: 'BSHM', year_level: 4, gender: 'Female', status: 'Active' },
  { student_id: '2024-00205', rfid_uid: '0482910205', full_name: 'Salazar, Joaquin Paolo H.', course: 'BSHM', year_level: 3, gender: 'Male', status: 'Active' },
  { student_id: '2025-00304', rfid_uid: '0482910304', full_name: 'Morales, Therese Camille Y.', course: 'BSHM', year_level: 2, gender: 'Female', status: 'Active' },
  { student_id: '2026-00404', rfid_uid: '0482910404', full_name: 'Pascual, Nathan Xavier Q.', course: 'BSHM', year_level: 1, gender: 'Other', status: 'Active' },
  { student_id: '2023-00109', rfid_uid: '0482910109', full_name: 'Mercado, Angelica Faith W.', course: 'BSA', year_level: 4, gender: 'Female', status: 'Active' },
  { student_id: '2024-00206', rfid_uid: '0482910206', full_name: 'Castillo, Rafael Joaquin Z.', course: 'BSA', year_level: 3, gender: 'Male', status: 'Active' },
  { student_id: '2025-00305', rfid_uid: '0482910305', full_name: 'Dizon, Kirsten Paula M.', course: 'BSA', year_level: 2, gender: 'Female', status: 'Inactive' },
].map((s) => ({
  ...s,
  profile_photo_url: `/api/avatars/${s.student_id}`,
}));

export const SEED_EVENTS = [
  {
    event_id: 1,
    event_name: 'Sebastinian AI & Cybersecurity Seminar 2026',
    event_type: 'Seminar',
    venue: 'Bulwagang Recoletos',
    event_date: '2026-12-03',
    start_time: '08:30:00',
    end_time: '12:00:00',
    status: 'Ongoing',
    target_audience: 'BSIT, BSCS & All Interested Students',
    description:
      'Annual technology seminar covering practical AI systems and campus cybersecurity awareness.',
    created_by: 1,
  },
  {
    event_id: 2,
    event_name: 'SSC-R General Student Orientation & Org Fair',
    event_type: 'Orientation',
    venue: 'St. Augustine Gymnasium',
    event_date: '2026-11-20',
    start_time: '09:00:00',
    end_time: '16:00:00',
    status: 'Completed',
    target_audience: 'All College Students',
    description:
      'Campus-wide orientation and student organization fair hosted by the Student Affairs Office.',
    created_by: 1,
  },
  {
    event_id: 3,
    event_name: 'SAO Student Leadership & Governance Summit',
    event_type: 'Leadership',
    venue: 'Audio-Visual Room 1',
    event_date: '2026-12-12',
    start_time: '13:00:00',
    end_time: '17:00:00',
    status: 'Upcoming',
    target_audience: 'Student Leaders & Class Officers',
    description:
      'Leadership formation workshop and governance planning for recognized student organizations.',
    created_by: 1,
  },
];

export const SEED_ATTENDANCE_LOGS = [
  { event_id: 1, student_id: '2023-00101', rfid_uid: '0482910101', time_in: '2026-12-03T08:32:14', verified_by: 2 },
  { event_id: 1, student_id: '2023-00102', rfid_uid: '0482910102', time_in: '2026-12-03T08:36:40', verified_by: 2 },
  { event_id: 1, student_id: '2023-00105', rfid_uid: '0482910105', time_in: '2026-12-03T08:41:05', verified_by: 2 },
  { event_id: 1, student_id: '2023-00106', rfid_uid: '0482910106', time_in: '2026-12-03T08:44:22', verified_by: 2 },
  { event_id: 1, student_id: '2024-00201', rfid_uid: '0482910201', time_in: '2026-12-03T08:47:19', verified_by: 2 },
  { event_id: 1, student_id: '2024-00202', rfid_uid: '0482910202', time_in: '2026-12-03T08:49:51', verified_by: 2 },
  { event_id: 1, student_id: '2024-00203', rfid_uid: '0482910203', time_in: '2026-12-03T08:52:08', verified_by: 2 },
  { event_id: 1, student_id: '2023-00107', rfid_uid: '0482910107', time_in: '2026-12-03T08:55:33', verified_by: 2 },
  { event_id: 1, student_id: '2025-00301', rfid_uid: '0482910301', time_in: '2026-12-03T09:02:11', verified_by: 2 },
  { event_id: 1, student_id: '2025-00302', rfid_uid: '0482910302', time_in: '2026-12-03T09:04:45', verified_by: 2 },
  { event_id: 1, student_id: '2023-00108', rfid_uid: '0482910108', time_in: '2026-12-03T09:07:29', verified_by: 2 },
  { event_id: 1, student_id: '2023-00109', rfid_uid: '0482910109', time_in: '2026-12-03T09:11:18', verified_by: 2 },
  { event_id: 1, student_id: '2024-00204', rfid_uid: '0482910204', time_in: '2026-12-03T09:14:02', verified_by: 2 },
  { event_id: 1, student_id: '2025-00303', rfid_uid: '0482910303', time_in: '2026-12-03T09:18:47', verified_by: 2 },
  { event_id: 1, student_id: '2026-00401', rfid_uid: '0482910401', time_in: '2026-12-03T09:24:10', verified_by: 2 },
  { event_id: 1, student_id: '2026-00404', rfid_uid: '0482910404', time_in: '2026-12-03T09:33:55', verified_by: 2 },

  { event_id: 2, student_id: '2026-00401', rfid_uid: '0482910401', time_in: '2026-11-20T08:46:12', verified_by: 2 },
  { event_id: 2, student_id: '2026-00402', rfid_uid: '0482910402', time_in: '2026-11-20T08:48:30', verified_by: 2 },
  { event_id: 2, student_id: '2026-00403', rfid_uid: '0482910403', time_in: '2026-11-20T08:51:04', verified_by: 2 },
  { event_id: 2, student_id: '2026-00404', rfid_uid: '0482910404', time_in: '2026-11-20T08:55:19', verified_by: 2 },
  { event_id: 2, student_id: '2025-00301', rfid_uid: '0482910301', time_in: '2026-11-20T09:03:22', verified_by: 2 },
  { event_id: 2, student_id: '2025-00302', rfid_uid: '0482910302', time_in: '2026-11-20T09:06:11', verified_by: 2 },
  { event_id: 2, student_id: '2025-00303', rfid_uid: '0482910303', time_in: '2026-11-20T09:09:44', verified_by: 2 },
  { event_id: 2, student_id: '2025-00304', rfid_uid: '0482910304', time_in: '2026-11-20T09:12:59', verified_by: 2 },
  { event_id: 2, student_id: '2024-00201', rfid_uid: '0482910201', time_in: '2026-11-20T09:17:08', verified_by: 2 },
  { event_id: 2, student_id: '2024-00205', rfid_uid: '0482910205', time_in: '2026-11-20T09:21:35', verified_by: 2 },
  { event_id: 2, student_id: '2024-00206', rfid_uid: '0482910206', time_in: '2026-11-20T09:28:17', verified_by: 2 },
  { event_id: 2, student_id: '2023-00101', rfid_uid: '0482910101', time_in: '2026-11-20T09:35:02', verified_by: 2 },
  { event_id: 2, student_id: '2023-00102', rfid_uid: '0482910102', time_in: '2026-11-20T09:38:48', verified_by: 2 },
];
