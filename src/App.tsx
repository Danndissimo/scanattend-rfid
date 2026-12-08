import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  Database,
  ExternalLink,
  Grid,
  Inbox,
  LogOut,
  Search,
  Users,
  X,
} from 'lucide-react';
import { api } from './api';
import type { AdapterInfo, EventRecord, User, UserRole } from './types';
import { BrandCrest } from './components/BrandCrest';
import { LoginView } from './components/LoginView';
import { KioskTerminalView } from './components/KioskTerminalView';
import { SaoAnalyticsView } from './components/SaoAnalyticsView';
import { EventsManagerView } from './components/EventsManagerView';
import { StudentsDirectoryView } from './components/StudentsDirectoryView';
import { StudentCheckinPage } from './components/StudentCheckinPage';
import { StudentAttendanceView } from './components/StudentAttendanceView';

type TabKey = 'kiosk' | 'analytics' | 'events' | 'students';

function isStudentCheckinPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === '/checkin' || clean === '/student-checkin';
}

function isStudentCheckoutPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === '/checkout' || clean === '/student-checkout';
}

function isPublicStationPath(pathname: string): boolean {
  return isStudentCheckinPath(pathname) || isStudentCheckoutPath(pathname);
}

function getUserInitials(name: string): string {
  const parts = name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [user, setUser] = useState<User | null>(null);
  const [systemInfo, setSystemInfo] = useState<AdapterInfo | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [events, setEvents] = useState<EventRecord[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('events');
  const [kioskEventId, setKioskEventId] = useState<number | null>(null);
  const [analyticsEventId, setAnalyticsEventId] = useState<number | null>(null);

  const [globalSearch, setGlobalSearch] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [appMenuOpen, setAppMenuOpen] = useState(false);

  const navigateTo = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadEvents = useCallback(async () => {
    try {
      const res = await api.listEvents();
      setEvents(res.events);
      setKioskEventId((prev) => {
        if (prev && res.events.some((e) => e.event_id === prev)) return prev;
        const ongoing = res.events.find((e) => e.status === 'Ongoing') || res.events[0];
        return ongoing ? ongoing.event_id : null;
      });
    } catch {
      // Ignore if logged out
    }
  }, []);

  useEffect(() => {
    api
      .getSession()
      .then((res) => {
        setUser(res.user);
        setSystemInfo(res.system);
        setActiveTab(res.user.role === 'IT_Department' ? 'students' : 'events');
        return res.user.role === 'SAO_Admin' ? loadEvents() : undefined;
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setAuthChecked(true));
  }, [loadEvents]);

  useEffect(() => {
    if (!user || user.role !== 'SAO_Admin' || isPublicStationPath(pathname)) return;
    const poll = setInterval(loadEvents, 8000);
    return () => clearInterval(poll);
  }, [user, pathname, loadEvents]);

  async function handleLogout() {
    setProfileMenuOpen(false);
    await api.logout();
    setUser(null);
    setEvents([]);
  }

  // Separate Standalone Student RFID Check-In / Check-Out Stations (/checkin, /checkout)
  if (isStudentCheckinPath(pathname)) {
    return (
      <StudentCheckinPage
        mode="checkin"
        onSwitchMode={(nextMode) => navigateTo(nextMode === 'checkout' ? '/checkout' : '/checkin')}
        onNavigateSao={() => navigateTo('/sao')}
      />
    );
  }

  if (isStudentCheckoutPath(pathname)) {
    return (
      <StudentCheckinPage
        mode="checkout"
        onSwitchMode={(nextMode) => navigateTo(nextMode === 'checkout' ? '/checkout' : '/checkin')}
        onNavigateSao={() => navigateTo('/sao')}
      />
    );
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FBF7EE] text-sm font-medium text-[#6B5B5E]">
        Loading ScanAttend Outlook Workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onOpenStudentStation={() => navigateTo('/checkin')}
        onSuccess={(loggedInUser, system) => {
          setUser(loggedInUser);
          setSystemInfo(system);
          setActiveTab(loggedInUser.role === 'IT_Department' ? 'students' : 'events');
          if (loggedInUser.role === 'Student') {
            navigateTo('/student');
          } else if (loggedInUser.role === 'SAO_Admin') {
            loadEvents();
          }
        }}
      />
    );
  }

  if (user.role === 'Student') {
    return <StudentAttendanceView user={user} onLogout={handleLogout} />;
  }

  const isSaoAdmin = user.role === 'SAO_Admin';
  const isItDept = user.role === 'IT_Department';

  const allNavItems: Array<{
    id: TabKey;
    label: string;
    shortLabel: string;
    icon: typeof Inbox;
    allowedRoles: UserRole[];
  }> = [
    {
      id: 'events',
      label: 'SAO Events Dashboard',
      shortLabel: 'Events',
      icon: CalendarDays,
      allowedRoles: ['SAO_Admin'],
    },
    {
      id: 'kiosk',
      label: 'Live RFID Kiosk',
      shortLabel: 'Kiosk',
      icon: Inbox,
      allowedRoles: ['SAO_Admin'],
    },
    {
      id: 'analytics',
      label: 'SAO Analytics & Reports',
      shortLabel: 'Reports',
      icon: BarChart3,
      allowedRoles: ['SAO_Admin'],
    },
    {
      id: 'students',
      label: 'Student & RFID Directory',
      shortLabel: 'People',
      icon: Users,
      allowedRoles: ['IT_Department'],
    },
  ];
  const navItems = allNavItems.filter((item) => item.allowedRoles.includes(user.role));

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF7EE] text-[#2B1D1E]">
      {/* Microsoft Outlook-Style Maroon Top Suite Bar (48px) */}
      <header className="no-print sticky top-0 z-40 h-12 bg-[#6E0D25] text-[#FBF7EE] flex items-center justify-between px-2 sm:px-3 shadow-xs">
        {/* Left: App Launcher + Brand */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setAppMenuOpen((o) => !o)}
              className="h-9 w-9 rounded-[4px] hover:bg-white/15 flex items-center justify-center transition cursor-pointer"
              title="App Launcher"
            >
              <Grid className="h-[18px] w-[18px]" />
            </button>

            {appMenuOpen && (
              <div className="absolute left-0 top-11 w-64 rounded-[6px] bg-[#FFFDF8] text-[#2B1D1E] shadow-xl border border-[#E5DAC3] p-3 z-50">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B5B5E] px-2 pb-2">
                  SSC-R ScanAttend Apps
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setAppMenuOpen(false);
                        }}
                        className="flex flex-col items-start gap-1.5 rounded-[4px] p-2.5 hover:bg-[#FEF5C7] text-left cursor-pointer"
                      >
                        <Icon className="h-4 w-4 text-[#6E0D25]" />
                        <span className="text-xs font-semibold">{item.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <BrandCrest size="sm" />
            <span className="font-heading text-[15px] font-bold tracking-tight whitespace-nowrap">
              ScanAttend
            </span>
            <span className="hidden md:inline-block rounded-[3px] bg-white/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#FEF5C7]">
              SSC-R Manila SAO
            </span>
          </div>
        </div>

        {/* Center: Outlook-Style Global Search Bar (Cream/Light Yellow Tint) */}
        <div className="hidden sm:flex flex-1 max-w-xl mx-4">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E0D25]" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && globalSearch.trim() && isItDept) {
                  setActiveTab('students');
                }
              }}
              placeholder={
                isItDept
                  ? 'Search students or RFID UIDs (Press Enter for People)...'
                  : 'Search events or checked-in attendees...'
              }
              className="w-full h-8 rounded-[4px] bg-[#FEF5C7] focus:bg-[#FFFDF8] pl-9 pr-8 text-xs font-medium text-[#2B1D1E] placeholder:text-[#6E0D25]/75 focus:outline-none focus:ring-1 focus:ring-[#F2D06B] transition"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B5B5E] hover:text-[#2B1D1E] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Direct Student Check-In Button, System Adapter Pill & Account Avatar */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigateTo('/checkin')}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#FEF5C7] hover:bg-[#FDE68A] px-2.5 py-1 text-[11px] font-bold text-[#6E0D25] transition cursor-pointer"
            title="Switch to the RFID Check-In Station (/checkin)"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden xs:inline">Check-In Station</span>
            <span className="xs:hidden">/checkin</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('/checkout')}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-bold text-[#FEF5C7] transition cursor-pointer"
            title="Switch to the RFID Check-Out Station (/checkout)"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden xs:inline">Check-Out Station</span>
            <span className="xs:hidden">/checkout</span>
          </button>

          {systemInfo && (
            <div
              className="hidden lg:flex items-center gap-1.5 rounded-[4px] bg-white/10 px-2.5 py-1 text-[11px] font-medium text-[#FBF7EE]"
              title={systemInfo.description}
            >
              <Database className="h-3.5 w-3.5 text-[#FEF08A]" />
              <span>
                {systemInfo.driver.toUpperCase()} •{' '}
                {systemInfo.source === 'registrar_api' ? 'Registrar API' : 'Local DB'}
              </span>
            </div>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((o) => !o)}
              className="flex items-center gap-2 rounded-full hover:bg-white/15 pl-2 pr-1 py-1 transition cursor-pointer"
            >
              <span className="hidden md:inline text-xs font-medium text-[#FBF7EE] max-w-[160px] truncate">
                {user.full_name}
              </span>
              <span className="h-7 w-7 rounded-full bg-[#FEF5C7] text-[#6E0D25] font-heading text-xs font-bold flex items-center justify-center shadow-xs">
                {getUserInitials(user.full_name)}
              </span>
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 top-11 w-72 rounded-[6px] bg-[#FFFDF8] text-[#2B1D1E] shadow-xl border border-[#E5DAC3] p-4 z-50">
                <div className="flex items-center gap-3 pb-3 border-b border-[#E5DAC3]">
                  <div className="h-10 w-10 rounded-full bg-[#6E0D25] text-[#FEF5C7] font-heading text-sm font-bold flex items-center justify-center shrink-0">
                    {getUserInitials(user.full_name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#2B1D1E] truncate">{user.full_name}</p>
                    <p className="text-[11px] text-[#6B5B5E] truncate">{user.email}</p>
                    <span className="mt-1 inline-block rounded-[2px] bg-[#FEF5C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E0D25]">
                      {isSaoAdmin ? 'SAO Director' : 'IT Department'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-[4px] border border-[#E5DAC3] hover:bg-[#F5ECD8] py-1.5 text-xs font-semibold text-[#2B1D1E] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#A4262C]" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Outlook Shell Body: Left Cream App Rail + Workspace */}
      <div className="flex-1 flex min-h-0">
        {/* Far-Left Cream App Rail */}
        <aside className="no-print w-12 sm:w-14 shrink-0 bg-[#F5ECD8] border-r border-[#E5DAC3] flex flex-col items-center py-2 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={item.label}
                className={`relative w-10 sm:w-11 py-2 rounded-[4px] flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                  active
                    ? 'bg-[#FFFDF8] text-[#6E0D25] shadow-xs'
                    : 'text-[#5C4B4D] hover:bg-[#FEF5C7]/75 hover:text-[#6E0D25]'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#6E0D25]" />
                )}
                <Icon className="h-[18px] w-[18px]" />
                <span className="text-[9px] font-semibold leading-none">{item.shortLabel}</span>
              </button>
            );
          })}
        </aside>

        {/* Active Module Workspace */}
        <main className="flex-1 min-w-0 flex flex-col sscr-campus-bg">
          {activeTab === 'kiosk' && isSaoAdmin && (
            <KioskTerminalView
              events={events}
              selectedEventId={kioskEventId}
              onSelectEvent={setKioskEventId}
              onRefreshEvents={loadEvents}
              globalSearch={globalSearch}
            />
          )}

          {activeTab === 'analytics' && isSaoAdmin && (
            <SaoAnalyticsView
              events={events}
              initialEventId={analyticsEventId}
              currentUser={user}
              globalSearch={globalSearch}
            />
          )}

          {activeTab === 'events' && isSaoAdmin && (
            <EventsManagerView
              events={events}
              onRefresh={loadEvents}
              onLaunchKiosk={(eventId) => {
                setKioskEventId(eventId);
                setActiveTab('kiosk');
              }}
              onOpenAnalytics={(eventId) => {
                setAnalyticsEventId(eventId);
                setActiveTab('analytics');
              }}
              onOpenStudentStation={() => navigateTo('/checkin')}
              globalSearch={globalSearch}
            />
          )}

          {activeTab === 'students' && isItDept && (
            <StudentsDirectoryView globalSearch={globalSearch} />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
