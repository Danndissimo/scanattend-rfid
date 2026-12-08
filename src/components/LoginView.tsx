import { useState, type FormEvent } from 'react';
import { ArrowRight, Lock, Mail, Radio, ShieldCheck, UserCheck } from 'lucide-react';
import { api } from '../api';
import type { AdapterInfo, User } from '../types';
import { BrandCrest } from './BrandCrest';

interface LoginViewProps {
  onSuccess: (user: User, system: AdapterInfo) => void;
  onOpenStudentStation: () => void;
}

export function LoginView({ onSuccess, onOpenStudentStation }: LoginViewProps) {
  const [email, setEmail] = useState('sao.admin@sscrm.edu.ph');
  const [password, setPassword] = useState('SaoAdmin@2026');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(email, password);
      onSuccess(res.user, res.system);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string, demoPass: string) {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  }

  return (
    <div className="min-h-screen sscr-campus-bg flex flex-col justify-between">
      {/* Outlook Maroon Top Header Bar with Direct Student Check-In Button */}
      <header className="h-12 bg-[#6E0D25] text-[#FBF7EE] px-4 sm:px-6 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2.5">
          <BrandCrest size="sm" />
          <span className="font-heading text-[15px] font-bold tracking-tight">ScanAttend</span>
          <span className="hidden sm:inline-block rounded-[3px] bg-white/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#FEF5C7]">
            SSC-R Manila SAO
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenStudentStation}
          className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#FEF5C7] hover:bg-[#FDE68A] px-3.5 py-1.5 text-xs font-bold text-[#6E0D25] shadow-xs transition cursor-pointer"
        >
          <Radio className="h-3.5 w-3.5" />
          Student RFID Check-In
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </header>

      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[920px] grid lg:grid-cols-12 bg-[#FFFDF8] shadow-[0_8px_30px_rgba(110,13,37,0.09)] border border-[#E5DAC3] rounded-[6px] overflow-hidden">
          {/* Left Sign-In Form (Outlook Maroon & Cream Aesthetic) */}
          <div className="lg:col-span-7 p-8 sm:p-11 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <BrandCrest size="md" />
                <div>
                  <span className="font-heading text-lg font-bold tracking-tight text-[#2B1D1E]">
                    ScanAttend
                  </span>
                  <span className="ml-2 rounded-[3px] bg-[#FEF5C7] px-2 py-0.5 text-[11px] font-semibold text-[#6E0D25] border border-[#F2D06B]/60">
                    SSC-R Manila SAO
                  </span>
                </div>
              </div>
            </div>

            {/* Direct Homepage Shortcut Banner for Students */}
            <div className="mt-5 rounded-[4px] bg-[#FFF9DB] border border-[#F2D06B] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#6E0D25]">
                  Attending an event right now?
                </p>
                <p className="text-[11px] text-[#5C4726]">
                  Students can check in directly without signing in.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenStudentStation}
                className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] px-3.5 py-2 text-xs font-semibold text-[#FFF9DB] shrink-0 transition cursor-pointer"
              >
                Go to Student Check-In
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <h1 className="mt-6 font-heading text-2xl font-bold text-[#2B1D1E]">
              Portal Sign in
            </h1>
            <p className="mt-1 text-sm text-[#6B5B5E]">
              Continue to the Student Affairs Office RFID Attendance Workspace
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Institutional Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A102B]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] bg-white pl-9 pr-3 py-2 text-sm text-[#2B1D1E] focus:border-[#6E0D25] focus:outline-none focus:ring-1 focus:ring-[#6E0D25]"
                    placeholder="name@sscrm.edu.ph"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A383B] mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A102B]" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-[4px] border border-[#D4C3A3] bg-white pl-9 pr-3 py-2 text-sm text-[#2B1D1E] focus:border-[#6E0D25] focus:outline-none focus:ring-1 focus:ring-[#6E0D25]"
                    placeholder="Enter your password"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-[4px] border border-[#A4262C]/30 bg-[#FDF3F4] px-3 py-2 text-xs font-medium text-[#A4262C]">
                  {error}
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] disabled:opacity-60 px-6 py-2 text-sm font-semibold text-white transition cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign in'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>

            <div className="mt-6 border-t border-[#E5DAC3] pt-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5B5E] mb-2.5">
                Quick Demo Accounts
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => fillDemo('sao.admin@sscrm.edu.ph', 'SaoAdmin@2026')}
                  className="text-left rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] hover:border-[#6E0D25] hover:bg-[#FEF9DC] p-3 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#6E0D25]">SAO Administrator</span>
                    <span className="text-[10px] font-semibold bg-[#FEF5C7] text-[#6E0D25] px-1.5 py-0.5 rounded-[2px]">
                      Admin
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-mono text-[#6B5B5E] truncate">
                    sao.admin@sscrm.edu.ph
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => fillDemo('event.staff@sscrm.edu.ph', 'EventStaff@2026')}
                  className="text-left rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] hover:border-[#6E0D25] hover:bg-[#FEF9DC] p-3 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#2B1D1E]">Event Staff</span>
                    <span className="text-[10px] font-semibold bg-[#F5ECD8] text-[#4A383B] px-1.5 py-0.5 rounded-[2px]">
                      Kiosk
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-mono text-[#6B5B5E] truncate">
                    event.staff@sscrm.edu.ph
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => fillDemo('student.demo@sscrm.edu.ph', 'Student@2026')}
                  className="text-left rounded-[4px] border border-[#E5DAC3] bg-[#FBF7EE] hover:border-[#6E0D25] hover:bg-[#FEF9DC] p-3 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#2B1D1E]">Student</span>
                    <span className="text-[10px] font-semibold bg-[#F5ECD8] text-[#4A383B] px-1.5 py-0.5 rounded-[2px]">
                      Portal
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-mono text-[#6B5B5E] truncate">
                    student.demo@sscrm.edu.ph
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Right Cream & Maroon Feature Summary Panel */}
          <div className="lg:col-span-5 bg-[#F5ECD8] border-t lg:border-t-0 lg:border-l border-[#E5DAC3] p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#6E0D25]">
                San Sebastian College–Recoletos Manila
              </p>
              <h2 className="mt-2 font-heading text-lg font-bold text-[#2B1D1E]">
                Student Affairs Office Attendance Suite
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#5C4B4D]">
                Outlook-inspired Maroon &amp; Cream workspace for contactless RFID check-ins,
                anti-proxy student photo validation, and categorized post-event reporting.
              </p>

              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  onClick={onOpenStudentStation}
                  className="w-full text-left flex items-center justify-between gap-3 rounded-[4px] bg-[#6E0D25] hover:bg-[#53081B] p-3.5 text-[#FBF7EE] shadow-xs transition cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <Radio className="h-4 w-4 text-[#FEF08A] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold">Student RFID Self Check-In</p>
                      <p className="text-[11px] text-[#F5ECD8]">
                        Open standalone student terminal (/checkin) — no login required
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#FEF08A] shrink-0" />
                </button>

                <div className="flex items-start gap-3 rounded-[4px] bg-[#FFFDF8] p-3 border border-[#E5DAC3]">
                  <UserCheck className="h-4 w-4 text-[#6E0D25] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#2B1D1E]">Anti-Proxy Photo Card</p>
                    <p className="text-[11px] text-[#6B5B5E]">
                      Displays student ID portrait, course, and year level on every tap.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-[4px] bg-[#FFFDF8] p-3 border border-[#E5DAC3]">
                  <ShieldCheck className="h-4 w-4 text-[#B47B00] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#2B1D1E]">SAO Analytics &amp; Exports</p>
                    <p className="text-[11px] text-[#6B5B5E]">
                      Course/Year/Gender queries with CSV, Excel (.xlsx), and PDF reports.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-8 text-[11px] text-[#6B5B5E]">
              Claro M. Recto Ave., Quiapo, Manila • Student Affairs Office
            </p>
          </div>
        </div>
      </div>

      <footer className="px-6 py-3 text-center text-[11px] text-[#6B5B5E]">
        ScanAttend RFID System • San Sebastian College–Recoletos Manila
      </footer>
    </div>
  );
}
