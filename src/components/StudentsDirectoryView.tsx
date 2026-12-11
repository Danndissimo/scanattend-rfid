import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CreditCard,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  Folder,
  KeyRound,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { AdapterInfo, Gender, Student, StudentStatus, UserRole } from '../types';
import { downloadStudentCsvTemplate, parseCsvRecords } from '../utils/exports';

const COURSES = ['BSIT', 'BSCS', 'BSBA', 'BSHM', 'BSA'];

export function StudentsDirectoryView({
  globalSearch = '',
  userRole = 'SAO_Admin',
}: {
  globalSearch?: string;
  userRole?: UserRole;
}) {
  const isItDept = userRole === 'IT_Department';
  const [students, setStudents] = useState<Student[]>([]);
  const [adapter, setAdapter] = useState<AdapterInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(globalSearch);
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);

  const [studentId, setStudentId] = useState('');
  const [rfidUid, setRfidUid] = useState('');
  const [fullName, setFullName] = useState('');
  const [course, setCourse] = useState('BSIT');
  const [yearLevel, setYearLevel] = useState<1 | 2 | 3 | 4>(1);
  const [gender, setGender] = useState<Gender>('Male');
  const [photoUrl, setPhotoUrl] = useState('');
  const [status, setStatus] = useState<StudentStatus>('Active');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [csvRecords, setCsvRecords] = useState<Array<Record<string, string>>>([]);
  const [csvResult, setCsvResult] = useState<{
    inserted: number;
    updated: number;
    skipped: number;
    errors: Array<{ row: number; student_id: string; reason: string }>;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [accountError, setAccountError] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountSaving, setAccountSaving] = useState(false);

  useEffect(() => {
    if (globalSearch !== undefined) setSearch(globalSearch);
  }, [globalSearch]);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listStudents({
        search,
        course: courseFilter,
        year_level: yearFilter,
        gender: genderFilter,
      });
      setStudents(data.students);
      setAdapter(data.adapter);
      setSelectedStudentId((prev) => {
        if (prev && data.students.some((s) => s.student_id === prev)) return prev;
        return data.students[0]?.student_id || null;
      });
    } finally {
      setLoading(false);
    }
  }, [search, courseFilter, yearFilter, genderFilter]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const selectedStudent = students.find((s) => s.student_id === selectedStudentId) || null;

  function openCreateModal() {
    setEditingStudent(null);
    setStudentId('');
    setRfidUid('');
    setFullName('');
    setCourse('BSIT');
    setYearLevel(1);
    setGender('Male');
    setPhotoUrl('');
    setStatus('Active');
    setFormError('');
    setShowModal(true);
  }

  function openEditModal(s: Student) {
    setEditingStudent(s);
    setStudentId(s.student_id);
    setRfidUid(s.rfid_uid);
    setFullName(s.full_name);
    setCourse(s.course);
    setYearLevel(s.year_level);
    setGender(s.gender);
    setPhotoUrl(s.profile_photo_url || '');
    setStatus(s.status);
    setFormError('');
    setShowModal(true);
  }

  async function handleSaveStudent(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingStudent) {
        await api.updateStudent(editingStudent.student_id, {
          rfid_uid: rfidUid,
          full_name: fullName,
          course,
          year_level: yearLevel,
          gender,
          profile_photo_url: photoUrl,
          status,
        });
      } else {
        await api.createStudent({
          student_id: studentId,
          rfid_uid: rfidUid,
          full_name: fullName,
          course,
          year_level: yearLevel,
          gender,
          profile_photo_url: photoUrl,
          status,
        });
      }
      setShowModal(false);
      await loadStudents();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save student record.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteStudent(s: Student) {
    if (!window.confirm(`Remove ${s.full_name} (${s.student_id}) from the directory?`)) return;
    await api.deleteStudent(s.student_id);
    await loadStudents();
  }

  function handlePhotoFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function handleCsvFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvRecords(parseCsvRecords(reader.result));
        setCsvResult(null);
      }
    };
    reader.readAsText(file);
  }

  async function handleRunBulkImport() {
    if (csvRecords.length === 0) return;
    setImporting(true);
    try {
      const summary = await api.bulkImportStudents(csvRecords);
      setCsvResult(summary);
      await loadStudents();
    } finally {
      setImporting(false);
    }
  }

  async function openAccountModal(student: Student) {
    setShowAccountModal(true);
    setAccountEmail('');
    setAccountPassword('');
    setAccountError('');
    setAccountNotice('');
    setAccountLoading(true);
    try {
      const { account } = await api.getStudentAccount(student.student_id);
      setAccountEmail(account?.email || '');
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Unable to load account details.');
    } finally {
      setAccountLoading(false);
    }
  }

  async function handleSaveAccount(e: FormEvent) {
    e.preventDefault();
    if (!selectedStudent) return;
    setAccountError('');
    setAccountNotice('');
    setAccountSaving(true);
    try {
      const { account } = await api.provisionStudentAccount(
        selectedStudent.student_id,
        accountEmail,
        accountPassword
      );
      setAccountEmail(account.email);
      setAccountPassword('');
      setAccountNotice('Student login account saved. Share the temporary password with the student securely.');
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Unable to save student account.');
    } finally {
      setAccountSaving(false);
    }
  }

  function closeAccountModal() {
    setShowAccountModal(false);
    setAccountPassword('');
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Outlook People Command Ribbon */}
      <div className="bg-[#FFFDF8] border-b border-[#E5DAC3] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-3.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Student Contact
          </button>

          <button
            type="button"
            onClick={() => {
              setCsvRecords([]);
              setCsvResult(null);
              setShowCsvModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#F5ECD8] px-3 py-1.5 text-xs font-medium text-[#2B1D1E] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-[#6E0D25]" />
            Bulk CSV Import
          </button>

          {selectedStudent && (
            <>
              <div className="h-5 w-px bg-[#E5DAC3] mx-1 hidden sm:block" />
              <button
                type="button"
                onClick={() => openEditModal(selectedStudent)}
                className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#F5ECD8] px-2.5 py-1.5 text-xs font-medium text-[#2B1D1E] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5 text-[#6E0D25]" />
                {isItDept ? 'Edit' : 'Assign RFID UID'}
              </button>
              {isItDept && (
                <button
                  type="button"
                  onClick={() => handleDeleteStudent(selectedStudent)}
                  className="inline-flex items-center gap-1.5 rounded-[4px] hover:bg-[#FDE7E9] px-2.5 py-1.5 text-xs font-medium text-[#A4262C] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 rounded-[4px] bg-[#FFF9DB] px-2.5 py-1 text-[11px] font-semibold text-[#6E0D25]">
          {isItDept ? (
            <>
              <Database className="h-3.5 w-3.5" />
              <span>
                {adapter?.source === 'registrar_api' ? 'Registrar API Adapter' : 'Local Student DB'} (
                {adapter?.driver?.toUpperCase() || 'SQL'})
              </span>
            </>
          ) : (
            <>
              <CreditCard className="h-3.5 w-3.5" />
              <span>SAO RFID UID Assignment</span>
            </>
          )}
        </div>
      </div>

      {/* Outlook People 3-Pane Split */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Pane 1: Course & Category Folders */}
        <aside className="lg:col-span-3 xl:col-span-2 bg-[#FBF7EE] border-b lg:border-b-0 lg:border-r border-[#E5DAC3] p-3 space-y-4">
          <div>
            <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#6B5B5E] mb-1.5">
              Student Folders
            </p>
            <div className="space-y-0.5">
              {['ALL', ...COURSES].map((c) => {
                const active = courseFilter === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCourseFilter(c)}
                    className={`w-full flex items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                      active
                        ? 'bg-[#FEF5C7] text-[#2B1D1E] font-semibold'
                        : 'text-[#4A383B] hover:bg-[#E5DAC3]/70 font-medium'
                    }`}
                  >
                    <Folder className={`h-3.5 w-3.5 ${active ? 'text-[#6E0D25]' : 'text-[#6B5B5E]'}`} />
                    <span>{c === 'ALL' ? 'All Sebastinians' : c}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#E5DAC3] pt-3 space-y-2.5">
            <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#6B5B5E]">
              Filters
            </p>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-[4px] border border-[#E5DAC3] bg-[#FFFDF8] px-2.5 py-1.5 text-xs focus:border-[#6E0D25] focus:outline-none"
            >
              <option value="ALL">All Year Levels</option>
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
            </select>
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              className="w-full rounded-[4px] border border-[#E5DAC3] bg-[#FFFDF8] px-2.5 py-1.5 text-xs focus:border-[#6E0D25] focus:outline-none"
            >
              <option value="ALL">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </aside>

        {/* Pane 2: Contact List */}
        <section className="lg:col-span-4 xl:col-span-4 bg-[#FFFDF8] border-b lg:border-b-0 lg:border-r border-[#E5DAC3] flex flex-col max-h-[calc(100vh-105px)]">
          <div className="p-3 border-b border-[#E5DAC3]">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6B5B5E]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter contacts by Name, ID, or RFID..."
                className="w-full rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] pl-8 pr-3 py-1.5 text-xs focus:border-[#6E0D25] focus:bg-[#FFFDF8] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E5DAC3]">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#6B5B5E]">Loading directory...</div>
            ) : students.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B5B5E]">No matching contacts.</div>
            ) : (
              students.map((s) => {
                const active = selectedStudentId === s.student_id;
                return (
                  <button
                    key={s.student_id}
                    type="button"
                    onClick={() => setSelectedStudentId(s.student_id)}
                    className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition cursor-pointer relative ${
                      active ? 'bg-[#FEF5C7]/65' : 'hover:bg-[#F5ECD8]'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#6E0D25]" />
                    )}
                    <img
                      src={s.profile_photo_url}
                      alt={s.full_name}
                      className="h-9 w-9 rounded-full object-cover border border-[#E5DAC3] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-semibold text-[#2B1D1E] truncate">
                          {s.full_name}
                        </p>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] ${
                            s.status === 'Active'
                              ? 'bg-[#DFF6DD] text-[#107C10]'
                              : 'bg-[#F5ECD8] text-[#6B5B5E]'
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B5B5E] truncate">
                        {s.course} • Yr {s.year_level} •{' '}
                        <span className="font-mono">{s.rfid_uid}</span>
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Pane 3: Outlook Contact Detail Reading Pane */}
        <section className="lg:col-span-5 xl:col-span-6 bg-[#FBF7EE] p-5 sm:p-8 overflow-y-auto">
          {selectedStudent ? (
            <div className="max-w-xl rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] shadow-[0_2px_6px_rgba(0,0,0,0.04)] overflow-hidden">
              <div className="h-20 bg-gradient-to-r from-[#6E0D25] to-[#53081B]" />
              <div className="px-6 pb-6">
                <div className="-mt-10 flex items-end justify-between gap-4">
                  <img
                    src={selectedStudent.profile_photo_url}
                    alt={selectedStudent.full_name}
                    className="h-24 w-24 rounded-full object-cover border-4 border-white shadow-sm bg-[#FFFDF8]"
                  />
                  <div className="flex items-center gap-2 pb-1">
                    {isItDept && (
                      <button
                        type="button"
                        onClick={() => openAccountModal(selectedStudent)}
                        className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5DAC3] hover:bg-[#F5ECD8] px-3 py-1.5 text-xs font-semibold text-[#2B1D1E] cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#6E0D25]" />
                        Student Login
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedStudent)}
                      className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5DAC3] hover:bg-[#F5ECD8] px-3 py-1.5 text-xs font-semibold text-[#2B1D1E] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#6E0D25]" />
                      {isItDept ? 'Edit Student Record' : 'Assign / Rebind RFID'}
                    </button>
                  </div>
                </div>

                <h3 className="mt-3 font-heading text-xl font-bold text-[#2B1D1E]">
                  {selectedStudent.full_name}
                </h3>
                <p className="text-xs text-[#6B5B5E]">
                  {selectedStudent.course} — Year {selectedStudent.year_level} • San Sebastian
                  College–Recoletos Manila
                </p>

                <div className="mt-6 grid sm:grid-cols-2 gap-4 border-t border-[#E5DAC3] pt-5 text-xs">
                  <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-3">
                    <span className="text-[#6B5B5E] block">Student Number</span>
                    <span className="mt-1 font-mono text-sm font-bold text-[#2B1D1E] block">
                      {selectedStudent.student_id}
                    </span>
                  </div>

                  <div className="rounded-[4px] bg-[#FFF9DB] border border-[#FEF5C7] p-3">
                    <span className="text-[#6E0D25] font-semibold flex items-center gap-1">
                      <CreditCard className="h-3.5 w-3.5" />
                      Bound RFID Card UID
                    </span>
                    <span className="mt-1 font-mono text-sm font-bold text-[#6E0D25] block">
                      {selectedStudent.rfid_uid}
                    </span>
                  </div>

                  <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-3">
                    <span className="text-[#6B5B5E] block">Gender</span>
                    <span className="mt-1 font-semibold text-[#2B1D1E] block">
                      {selectedStudent.gender}
                    </span>
                  </div>

                  <div className="rounded-[4px] bg-[#FBF7EE] border border-[#E5DAC3] p-3">
                    <span className="text-[#6B5B5E] block">Directory Status</span>
                    <span
                      className={`mt-1 inline-flex items-center gap-1 font-semibold ${
                        selectedStudent.status === 'Active' ? 'text-[#107C10]' : 'text-[#A4262C]'
                      }`}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {selectedStudent.status}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[6px] bg-[#FFFDF8] border border-[#E5DAC3] p-10 text-center text-xs text-[#6B5B5E]">
              Select a student contact to view their RFID card binding and profile details.
            </div>
          )}
        </section>
      </div>

      {/* Add/Edit Student Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-[6px] bg-[#FFFDF8] shadow-2xl border border-[#E5DAC3] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5DAC3] bg-[#FBF7EE]">
              <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
                {editingStudent ? 'Edit Student & RFID Binding' : 'Register Student & Bind RFID Card'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-[4px] p-1 text-[#6B5B5E] hover:bg-[#E5DAC3] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="p-5 space-y-3.5">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                    Student Number
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingStudent)}
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="2026-00501"
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 font-mono text-sm disabled:bg-[#F5ECD8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                    RFID Card UID (Tap Card Here)
                  </label>
                  <input
                    type="text"
                    required
                    value={rfidUid}
                    onChange={(e) => setRfidUid(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.preventDefault();
                    }}
                    placeholder="Tap card or type UID"
                    className="w-full rounded-[4px] border border-[#6E0D25] bg-[#FFF9DB] px-3 py-1.5 font-mono text-sm font-semibold focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Full Name (Last, First M.)
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Dela Cruz, Juan M."
                  className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">Course</label>
                  <input
                    type="text"
                    required
                    list="sscrm-courses"
                    value={course}
                    onChange={(e) => setCourse(e.target.value.toUpperCase())}
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm uppercase"
                  />
                  <datalist id="sscrm-courses">
                    {COURSES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                    Year Level
                  </label>
                  <select
                    value={yearLevel}
                    onChange={(e) => setYearLevel(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-2.5 py-1.5 text-sm"
                  >
                    <option value={1}>1st Year</option>
                    <option value={2}>2nd Year</option>
                    <option value={3}>3rd Year</option>
                    <option value={4}>4th Year</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-2.5 py-1.5 text-sm"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                    Profile Photo URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    placeholder="Auto-generated ID avatar if blank"
                    className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                    Or Upload Photo
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoFileChange}
                    className="w-full text-xs text-[#6B5B5E] file:mr-2 file:rounded-[4px] file:border-0 file:bg-[#FFF9DB] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[#6E0D25]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Account Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StudentStatus)}
                  className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm"
                >
                  <option value="Active">Active (Eligible for RFID Check-In)</option>
                  <option value="Inactive">Inactive (Blocked at Terminal)</option>
                </select>
              </div>

              {formError && (
                <div className="rounded-[4px] bg-[#FDE7E9] border border-[#A4262C]/30 px-3 py-2 text-xs font-semibold text-[#A4262C]">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-[4px] border border-[#D4C3A3] px-4 py-1.5 text-xs font-semibold text-[#2B1D1E] hover:bg-[#F5ECD8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : editingStudent ? 'Save Changes' : 'Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAccountModal && selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-[6px] bg-[#FFFDF8] shadow-2xl border border-[#E5DAC3] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5DAC3] bg-[#FBF7EE]">
              <div>
                <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">Provision Student Login</h3>
                <p className="text-[11px] text-[#6B5B5E] mt-0.5">
                  {selectedStudent.full_name} • {selectedStudent.student_id}
                </p>
              </div>
              <button
                type="button"
                onClick={closeAccountModal}
                className="rounded-[4px] p-1 text-[#6B5B5E] hover:bg-[#E5DAC3] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="p-5 space-y-3.5">
              <p className="text-xs text-[#6B5B5E]">
                Set the student’s sign-in username and a temporary password of at least 10 characters.
              </p>
              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  disabled={accountLoading}
                  placeholder="jr.tulabing"
                  className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm disabled:bg-[#F5ECD8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Temporary Password
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={accountPassword}
                  onChange={(e) => setAccountPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="At least 10 characters"
                  className="w-full rounded-[4px] border border-[#D4C3A3] px-3 py-1.5 text-sm"
                />
              </div>
              {accountLoading && (
                <p className="text-xs text-[#6B5B5E]">Checking for an existing student login...</p>
              )}
              {accountError && (
                <p role="alert" className="rounded-[4px] bg-[#FDE7E9] border border-[#A4262C]/30 px-3 py-2 text-xs font-semibold text-[#A4262C]">
                  {accountError}
                </p>
              )}
              {accountNotice && (
                <p role="status" className="rounded-[4px] bg-[#DFF6DD] border border-[#107C10]/30 px-3 py-2 text-xs font-semibold text-[#107C10]">
                  {accountNotice}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeAccountModal}
                  className="rounded-[4px] border border-[#D4C3A3] px-4 py-1.5 text-xs font-semibold text-[#2B1D1E] hover:bg-[#F5ECD8] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={accountSaving || accountLoading}
                  className="rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] disabled:opacity-60 px-5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {accountSaving ? 'Saving...' : 'Save Login'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-[6px] bg-[#FFFDF8] shadow-2xl border border-[#E5DAC3] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5DAC3] bg-[#FBF7EE]">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-[#6E0D25]" />
                <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
                  Bulk Student &amp; RFID CSV Import
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="rounded-[4px] p-1 text-[#6B5B5E] hover:bg-[#E5DAC3] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[4px] bg-[#FBF7EE] p-3.5 border border-[#E5DAC3]">
                <div>
                  <p className="text-xs font-bold text-[#2B1D1E]">
                    Simulate Registrar Feed via CSV Upload
                  </p>
                  <p className="text-[11px] text-[#6B5B5E] mt-0.5">
                    Columns: <code>student_id, rfid_uid, full_name, course, year_level, gender, status</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadStudentCsvTemplate}
                  className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#D4C3A3] bg-[#FFFDF8] px-3 py-1.5 text-xs font-semibold text-[#2B1D1E] hover:bg-[#F5ECD8] shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Template CSV
                </button>
              </div>

              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileChange}
                className="block w-full text-xs text-[#6B5B5E] file:mr-3 file:rounded-[4px] file:border-0 file:bg-[#6E0D25] file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#53081B]"
              />

              {csvRecords.length > 0 && (
                <div className="rounded-[4px] border border-[#E5DAC3] overflow-hidden">
                  <div className="bg-[#FBF7EE] px-3 py-2 text-xs font-bold text-[#2B1D1E] border-b border-[#E5DAC3]">
                    Preview ({csvRecords.length} rows parsed)
                  </div>
                  <div className="max-h-44 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FBF7EE] text-[#6B5B5E]">
                        <tr>
                          <th className="px-3 py-1.5">Student ID</th>
                          <th className="px-3 py-1.5">RFID UID</th>
                          <th className="px-3 py-1.5">Full Name</th>
                          <th className="px-3 py-1.5">Course/Yr</th>
                          <th className="px-3 py-1.5">Gender</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5DAC3]">
                        {csvRecords.slice(0, 15).map((r, i) => (
                          <tr key={i}>
                            <td className="px-3 py-1.5 font-mono">{r.student_id}</td>
                            <td className="px-3 py-1.5 font-mono">{r.rfid_uid}</td>
                            <td className="px-3 py-1.5">{r.full_name}</td>
                            <td className="px-3 py-1.5">
                              {r.course} {r.year_level}
                            </td>
                            <td className="px-3 py-1.5">{r.gender}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {csvResult && (
                <div className="rounded-[4px] border border-[#107C10]/30 bg-[#DFF6DD] p-3 text-xs space-y-1">
                  <p className="font-bold text-[#107C10]">
                    Import Complete: {csvResult.inserted} inserted, {csvResult.updated} updated,{' '}
                    {csvResult.skipped} skipped.
                  </p>
                  {csvResult.errors.slice(0, 5).map((err, idx) => (
                    <p key={idx} className="text-[#A4262C]">
                      Row {err.row} ({err.student_id}): {err.reason}
                    </p>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="rounded-[4px] border border-[#D4C3A3] px-4 py-1.5 text-xs font-semibold text-[#2B1D1E] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={csvRecords.length === 0 || importing}
                  onClick={handleRunBulkImport}
                  className="rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] disabled:opacity-50 px-5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {importing ? 'Importing...' : `Import ${csvRecords.length} Students`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
