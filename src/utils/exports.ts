import * as XLSX from 'xlsx';
import type { AnalyticsSummary, AttendanceLog, EventRecord } from '../types';

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function formatTimeDisplay(timestamp: string): string {
  if (!timestamp) return '';
  const d = new Date(String(timestamp).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return timestamp;
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function exportAttendeesCsv(
  events: EventRecord[],
  attendees: AttendanceLog[],
  filterDescription: string
) {
  const headers = [
    'Student Number',
    'RFID Card UID',
    'Full Name',
    'Course',
    'Year Level',
    'Gender',
    'Event Name',
    'Time In',
    'Verified By',
  ];

  const rows = attendees.map((a) => [
    a.student_id,
    a.rfid_uid,
    a.full_name,
    a.course,
    a.year_level,
    a.gender,
    a.event_name || events[0]?.event_name || '',
    a.time_in,
    a.verified_by_name || 'SAO Staff',
  ]);

  const metaLines = [
    ['San Sebastian College-Recoletos Manila - Student Affairs Office (SAO)'],
    ['Report', events.map((e) => e.event_name).join(' | ') || 'SAO Attendance Report'],
    ['Filter Applied', filterDescription || 'All Attendees'],
    ['Total Attendees', String(attendees.length)],
    [],
    headers,
    ...rows,
  ];

  const csvContent =
    '\uFEFF' + metaLines.map((line) => line.map(csvEscape).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SSCR-SAO-Attendance-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportAttendeesExcel(
  events: EventRecord[],
  summary: AnalyticsSummary,
  attendees: AttendanceLog[],
  filterDescription: string
) {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    ['San Sebastian College-Recoletos Manila'],
    ['Student Affairs Office (SAO) — Official Attendance Report'],
    [],
    ['Events Included', events.map((e) => `${e.event_name} (${e.event_date})`).join('; ')],
    ['Active Filter', filterDescription || 'None (All Categories)'],
    ['Total Filtered Attendees', summary.totalAttendees],
    ['Total Unfiltered Event Attendees', summary.unfilteredAttendees],
    ['Male Count (%)', `${summary.genderBreakdown.Male.count} (${summary.genderBreakdown.Male.pct}%)`],
    ['Female Count (%)', `${summary.genderBreakdown.Female.count} (${summary.genderBreakdown.Female.pct}%)`],
    ['Other Count (%)', `${summary.genderBreakdown.Other.count} (${summary.genderBreakdown.Other.pct}%)`],
    [
      'Top Participating Course',
      summary.topCourse ? `${summary.topCourse.course} (${summary.topCourse.count})` : 'N/A',
    ],
    [
      'Peak Check-In Window',
      summary.peakInterval ? `${summary.peakInterval.interval} (${summary.peakInterval.count} taps)` : 'N/A',
    ],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 30 }, { wch: 56 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'SAO Summary');

  const rosterData = attendees.map((a, idx) => ({
    '#': idx + 1,
    'Student Number': a.student_id,
    'RFID Card UID': a.rfid_uid,
    'Full Name': a.full_name,
    Course: a.course,
    'Year Level': a.year_level,
    Gender: a.gender,
    Event: a.event_name || '',
    'Time In': a.time_in,
    'Verified By': a.verified_by_name || '',
  }));

  const wsRoster = XLSX.utils.json_to_sheet(rosterData);
  wsRoster['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 15 },
    { wch: 28 },
    { wch: 10 },
    { wch: 11 },
    { wch: 10 },
    { wch: 34 },
    { wch: 22 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRoster, 'Attendance Roster');

  XLSX.writeFile(wb, `SSCR-SAO-Attendance-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function parseCsvRecords(csvText: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let current = '';
  let row: string[] = [];
  let inQuotes = false;

  const cleanText = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(current.trim());
      current = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(current.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      current = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(current.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }

  if (current !== '' || row.length > 0) {
    row.push(current.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) =>
    h
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
  );

  return rows.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return {
      student_id: obj.student_id || obj.student_number || obj.id || '',
      rfid_uid: obj.rfid_uid || obj.rfid || obj.card_uid || '',
      full_name: obj.full_name || obj.name || '',
      course: obj.course || obj.program || '',
      year_level: obj.year_level || obj.year || '',
      gender: obj.gender || 'Other',
      profile_photo_url: obj.profile_photo_url || obj.photo_url || '',
      status: obj.status || 'Active',
    };
  });
}

export function downloadStudentCsvTemplate() {
  const sample = [
    'student_id,rfid_uid,full_name,course,year_level,gender,status',
    '2026-00501,0482910501,"Dela Cruz, Juan M.",BSIT,1,Male,Active',
    '2025-00502,0482910502,"Ramos, Maria Clara S.",BSBA,2,Female,Active',
  ].join('\r\n');
  const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'scanattend-students-template.csv';
  a.click();
  URL.revokeObjectURL(url);
}
