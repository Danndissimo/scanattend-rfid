export type UserRole = 'SAO_Admin' | 'IT_Department' | 'Student';

export interface User {
  user_id: number | null;
  full_name: string;
  email: string;
  role: UserRole;
  student_id?: string;
}

export interface StudentAttendanceEvent {
  event_id: number;
  event_name: string;
  event_type: EventType;
  venue: string;
  event_date: string;
  start_time: string;
  end_time: string;
  status: EventStatus;
  target_audience: string;
  attendance_status: 'Present' | 'Excused' | 'Absent' | 'Upcoming' | 'In Progress' | 'Not Applicable';
  time_in: string | null;
  excuse_status?: string | null;
  excuse_reason?: string | null;
  eligible: boolean;
}

export interface StudentAttendanceResponse {
  student: Pick<
    Student,
    'student_id' | 'full_name' | 'course' | 'year_level' | 'profile_photo_url'
  >;
  events: StudentAttendanceEvent[];
  summary: {
    completedEligibleEvents: number;
    attendedEvents: number;
    absences: number;
    attendanceRatePct: number;
  };
}

export interface AdapterInfo {
  source: string;
  driver: string;
  registrarConnected: boolean;
  baseUrl?: string;
  description: string;
}

export type Gender = 'Male' | 'Female' | 'Other';
export type StudentStatus = 'Active' | 'Inactive';

export interface Student {
  student_id: string;
  rfid_uid: string;
  full_name: string;
  course: string;
  year_level: 1 | 2 | 3 | 4;
  gender: Gender;
  profile_photo_url: string;
  status: StudentStatus;
}

export type EventType = 'Seminar' | 'Orientation' | 'Cultural' | 'Leadership' | 'Assembly';
export type EventStatus = 'Upcoming' | 'Ongoing' | 'Completed';
export type ScanMode = 'checkin' | 'checkout';
export type ScanOverrideMode = 'auto' | 'checkin' | 'checkout';

export interface EventRecord {
  event_id: number;
  event_name: string;
  event_type: EventType;
  venue: string;
  event_date: string;
  start_time: string;
  end_time: string;
  status: EventStatus;
  target_audience?: string;
  description?: string;
  created_by: number;
  created_by_name?: string;
  attendee_count: number;
  autoScanMode?: ScanMode;
  checkoutWindowStart?: string | null;
}

export interface AttendanceLog {
  log_id: number;
  event_id: number;
  student_id: string;
  rfid_uid: string;
  time_in: string;
  time_out?: string | null;
  full_name: string;
  course: string;
  year_level: number;
  gender: Gender;
  profile_photo_url: string;
  verified_by_name?: string;
  event_name?: string;
  event_type?: string;
  venue?: string;
  event_date?: string;
}

export interface ScanResult {
  action?: 'CHECKED_IN' | 'CHECKED_OUT';
  resolvedMode?: ScanMode;
  record?: {
    log_id: number | null;
    time_in: string | null;
    time_out: string | null;
  };
  outcome:
    | 'SUCCESS'
    | 'DUPLICATE'
    | 'CHECKOUT_SUCCESS'
    | 'ALREADY_CHECKED_OUT'
    | 'ALREADY_COMPLETED'
    | 'NOT_CHECKED_IN'
    | 'UNREGISTERED'
    | 'INACTIVE'
    | 'EVENT_CLOSED'
    | 'EVENT_NOT_STARTED'
    | 'EVENT_NOT_FOUND'
    | 'INVALID_REQUEST';
  alertLevel: 'green' | 'amber' | 'red';
  message: string;
  log_id?: number;
  time_in?: string;
  time_out?: string;
  remainingSeconds?: number;
  event_name?: string;
  totalAttendees?: number;
  totalCheckedOut?: number;
  student?: Pick<
    Student,
    'student_id' | 'full_name' | 'course' | 'year_level' | 'profile_photo_url'
  >;
}

export interface AnalyticsSummary {
  totalAttendees: number;
  unfilteredAttendees: number;
  activeStudentsTotal: number;
  excusedCount?: number;
  turnoutRatePct: number;
  genderBreakdown: {
    Male: { count: number; pct: number };
    Female: { count: number; pct: number };
    Other: { count: number; pct: number };
  };
  topCourse: { course: string; count: number; pct: number } | null;
  peakInterval: { interval: string; count: number } | null;
}

export interface CourseYearBucket {
  course: string;
  y1: number;
  y2: number;
  y3: number;
  y4: number;
  total: number;
}

export interface TimelineBucket {
  interval: string;
  count: number;
}

export interface EventComparisonItem {
  event_id: number;
  event_name: string;
  event_type: string;
  event_date: string;
  total: number;
  male: number;
  female: number;
  other: number;
}

export interface AbsentStudentRecord {
  event_id: number;
  event_name: string;
  event_date: string;
  student_id: string;
  full_name: string;
  course: string;
  year_level: number;
  gender: Gender;
  profile_photo_url: string;
  excuse_id?: number | null;
  excuse_status?: string | null;
  excuse_reason?: string | null;
  approved_by_name?: string | null;
}

export interface AnalyticsResponse {
  selectedEvents: EventRecord[];
  summary: AnalyticsSummary;
  byCourseAndYear: CourseYearBucket[];
  timeline15Min: TimelineBucket[];
  eventComparison: EventComparisonItem[];
  attendees: AttendanceLog[];
  absentStudents: AbsentStudentRecord[];
}
