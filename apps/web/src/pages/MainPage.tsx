import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { apiRequest } from '../services/api';
import { ActiveSwitch } from '../components/ActiveSwitch';
import { PoolCard } from '../components/PoolCard';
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
  expires_at: Date;
  created_at: Date;
}

export function MainPage() {
  const { logout } = useAuth();
  const [isActive, setIsActive] = useState(false);
  const [pool, setPool] = useState<PoolUser[]>([]);
  const [outgoing, setOutgoing] = useState<PendingRequest[]>([]);
  const [incoming, setIncoming] = useState<PendingRequest[]>([]);
  const [filters, setFilters] = useState({ dept: '', subject: '', location: '' });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchActive();
    fetchPool();
    fetchPending();
  }, []);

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
          <button onClick={logout} className="text-sm text-brand-600 hover:underline">
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Hero: active switch */}
        <div className="bg-white rounded-2xl p-6 shadow-sm mb-6 border border-slate-200">
          <h2 className="text-xl font-bold mb-4">Ready to study?</h2>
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

        {/* Pending requests strip */}
        {(outgoing.length > 0 || incoming.length > 0) && (
          <div className="bg-white rounded-2xl p-5 shadow-sm mb-6 border border-slate-200">
            <h3 className="text-lg font-bold mb-4">Pending requests</h3>
            {outgoing.length > 0 && (
              <div className="mb-4">
                <h4 className="text-sm font-semibold text-slate-700 mb-2">Outgoing (waiting for response)</h4>
                <div className="space-y-2">
                  {outgoing.map((r) => (
                    <div key={r.id} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg">
                      <div>
                        <span className="text-sm font-medium">{r.full_name}</span>
                        <br />
                        <span className="text-xs text-slate-500">{r.department} • Class of {r.graduation_year}</span>
                      </div>
                      <span className="text-xs text-amber-600 font-medium">
                        Waiting…
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {incoming.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-700 mb-2">Incoming</h4>
                <div className="space-y-2">
                  {incoming.map((r) => (
                    <div key={r.id} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg">
                      <div>
                        <span className="text-sm font-medium">{r.full_name}</span>
                        <br />
                        <span className="text-xs text-slate-500">{r.department} • Class of {r.graduation_year}</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => alert(`Accepted ${r.full_name}`)}
                          className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded hover:bg-green-200"
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => alert(`Declined ${r.full_name}`)}
                          className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded hover:bg-red-200"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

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
      </main>

      <InstallBanner />
    </div>
  );
}
