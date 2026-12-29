import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { apiRequest } from '../services/api';
import { ActiveSwitch } from '../components/ActiveSwitch';
import { PoolCard } from '../components/PoolCard';
import { RequestStrip } from '../components/RequestStrip';
import { InstallBanner } from '../components/InstallBanner';

interface PoolUser {
  id: string;
  email: string;
  full_name: string;
  department: string;
  graduation_year: number;
  gender: string | null;
  bio: string | null;
  accountability_score: number;
  preferred_departments: string[];
  subjects_need_help: string[];
  subjects_can_teach: string[];
  study_style_pref: string[];
  group_size_pref: number[];
  time_slots: string[];
}

interface PendingRequest {
  id: string;
  sender_id?: string;
  receiver_id?: string;
  full_name: string;
  department: string;
  graduation_year: number;
  message: string | null;
  status: string;
  session_id: string | null;
  expires_at: Date;
  created_at: Date;
}

interface ScoreEvent {
  id: string;
  event_type: string;
  points_delta: number;
  session_id: string | null;
  created_at: string;
}

const EVENT_LABELS: Record<string, string> = {
  session_completed: 'Session completed',
  no_show: 'No-show',
  focus_completed: 'Focus block completed',
  focus_abandoned: 'Focus block abandoned',
};

export function MainPage() {
  const { logout } = useAuth();
  const [isActive, setIsActive] = useState(false);
  const [pool, setPool] = useState<PoolUser[]>([]);
  const [outgoing, setOutgoing] = useState<PendingRequest[]>([]);
  const [incoming, setIncoming] = useState<PendingRequest[]>([]);
  const [filters, setFilters] = useState({ dept: '', subject: '', location: '' });
  const [loading, setLoading] = useState(true);
  const [myScore, setMyScore] = useState<{
    score: number;
    reliability: number;
    focus_ratio: number;
  } | null>(null);
  const [myEvents, setMyEvents] = useState<ScoreEvent[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    fetchActive();
    fetchPool();
    fetchPending();
    fetchMyScore();
    fetchMyEvents();
    fetchConversations();
  }, []);

  // Auto-refresh pool & pending requests every 5s (MVP polling)
  useEffect(() => {
    const interval = setInterval(() => {
      fetchPool();
      fetchPending();
      fetchConversations();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchConversations = async () => {
    try {
      const res = await apiRequest('/conversations');
      if (!res.ok) return;
      const data = await res.json();
      const total = (data.conversations || []).reduce(
        (sum: number, c: { unread_count: number }) => sum + c.unread_count,
        0
      );
      setUnreadCount(total);
    } catch {
      // ignore
    }
  };

  const fetchActive = async () => {
    try {
      const res = await apiRequest('/auth/me');
      const data = await res.json();
      setIsActive(!!data.user?.is_active);
    } catch {
      // ignore
    }
  };

  const fetchPool = async () => {
    const params = new URLSearchParams();
    if (filters.dept) params.set('dept', filters.dept);
    if (filters.subject) params.set('subject', filters.subject);
    if (filters.location) params.set('location', filters.location);

    try {
      const res = await apiRequest(`/pool?${params}`);
      const data = await res.json();
      setPool(data.pool || []);
    } catch {
      setPool([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchPending = async () => {
    try {
      const res = await apiRequest('/match-requests/pending');
      const data = await res.json();
      setOutgoing(data.outgoing || []);
      setIncoming(data.incoming || []);
    } catch {
      setOutgoing([]);
      setIncoming([]);
    }
  };

  const fetchMyScore = async () => {
    try {
      const res = await apiRequest('/score/me');
      if (!res.ok) {
        setMyScore(null); // 404 — no score computed yet
        return;
      }
      const data = await res.json();
      setMyScore({
        score: data.score,
        reliability: data.reliability,
        focus_ratio: Number(data.focus_ratio),
      });
    } catch {
      setMyScore(null);
    }
  };

  const fetchMyEvents = async () => {
    try {
      const res = await apiRequest('/score/me/events');
      if (!res.ok) {
        setMyEvents([]);
        return;
      }
      const data = await res.json();
      setMyEvents(data.events || []);
    } catch {
      setMyEvents([]);
    }
  };

  const handleToggle = (active: boolean) => {
    setIsActive(active);
    fetchPool();
    fetchPending();
  };

  const handleMatch = (receiverId: string) => {
    setPool(pool.filter((u) => u.id !== receiverId));
    fetchPending();
  };

  const departments = [...new Set(pool.map((u) => u.department))];
  const subjects = [...new Set(pool.flatMap((u) => [...u.subjects_need_help, ...u.subjects_can_teach]))];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <span className="font-bold text-brand-600 tracking-tight">StudyMate</span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                window.location.href = '/conversations';
              }}
              className={`relative p-2 text-slate-600 hover:text-brand-600 ${
                unreadCount > 0 ? 'text-brand-600' : ''
              }`}
              title="Conversations"
            >
              <span className="text-xl">💬</span>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            <button onClick={logout} className="text-sm text-brand-600 hover:underline">
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Hero: active switch */}
        <div className="bg-white rounded-2xl p-6 shadow-sm mb-6 border border-slate-200">
          <div className="flex items-start justify-between mb-4">
            <h2 className="text-xl font-bold">Ready to study?</h2>
            <div className="flex gap-2">
              {myScore && (
                <div
                  className={`text-right px-3 py-2 rounded-xl border ${
                    myScore.score >= 80
                      ? 'bg-green-50 border-green-200'
                      : myScore.score >= 60
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-red-50 border-red-200'
                  }`}
                  title={`Reliability ${myScore.reliability} · Focus ${Math.round(myScore.focus_ratio * 100)}%`}
                >
                  <span className="block text-2xl font-bold text-slate-900">{myScore.score}</span>
                  <span className="block text-xs text-slate-500">
                    Reliability {myScore.reliability} · Focus {Math.round(myScore.focus_ratio * 100)}%
                  </span>
                </div>
              )}
              <button
                onClick={() => {
                  window.location.href = '/conversations';
                }}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white font-medium hover:bg-brand-700 transition"
              >
                Conversations
              </button>
            </div>
          </div>
          <ActiveSwitch isActive={isActive} onToggle={handleToggle} />
          {isActive && (
            <p className="text-sm text-slate-500 mt-3">
              You&apos;re visible in the pool. Flip the switch to go idle.
            </p>
          )}
        </div>

        {/* Filter chips */}
        <div className="flex flex-wrap gap-2 mb-6">
          <button
            onClick={() => setFilters({ ...filters, dept: '' })}
            className={`px-3 py-1.5 rounded-full text-sm border ${
              !filters.dept ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            All depts
          </button>
          {departments.map((d) => (
            <button
              key={d}
              onClick={() => setFilters({ ...filters, dept: d })}
              className={`px-3 py-1.5 rounded-full text-sm border ${
                filters.dept === d ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {d}
            </button>
          ))}
          <button
            onClick={() => setFilters({ ...filters, subject: '' })}
            className={`px-3 py-1.5 rounded-full text-sm border ${
              !filters.subject ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            All subjects
          </button>
          {subjects.slice(0, 6).map((s) => (
            <button
              key={s}
              onClick={() => setFilters({ ...filters, subject: s })}
              className={`px-3 py-1.5 rounded-full text-sm border ${
                filters.subject === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {s}
            </button>
          ))}
          <button
            onClick={fetchPool}
            className="ml-auto px-3 py-1.5 rounded-full text-sm border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        <RequestStrip
          outgoing={outgoing}
          incoming={incoming}
          onRefresh={fetchPending}
        />

        {/* Pool cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="col-span-3 text-center py-20 text-slate-400">Loading pool…</div>
          ) : pool.length === 0 ? (
            <div className="col-span-3 text-center py-20">
              <p className="text-slate-500">No available students right now.</p>
              {isActive && (
                <p className="text-sm text-slate-400 mt-2">Flip your switch on and check back soon.</p>
              )}
            </div>
          ) : (
            pool.map((u) => (
              <PoolCard key={u.id} user={u} onMatch={handleMatch} />
            ))
          )}
        </div>

        {/* Score history */}
        {myEvents.length > 0 && (
          <div className="mt-8 bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <h3 className="font-bold text-slate-900 mb-4">Recent activity</h3>
            <ul className="divide-y divide-slate-100">
              {myEvents.map((ev) => (
                <li key={ev.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-700">
                      {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                    </p>
                    <p className="text-xs text-slate-400">
                      {new Date(ev.created_at).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold ${
                      ev.points_delta > 0 ? 'text-green-600' : ev.points_delta < 0 ? 'text-red-600' : 'text-slate-400'
                    }`}
                  >
                    {ev.points_delta > 0 ? '+' : ''}
                    {ev.points_delta}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>

      <InstallBanner />
    </div>
  );
}
