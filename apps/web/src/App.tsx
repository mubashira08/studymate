import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { Login } from './pages/Login';
import { InstallBanner } from './components/InstallBanner';

function MainPage() {
  const { logout } = useAuth();
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <span className="font-bold text-brand-600 tracking-tight">StudyMate</span>
          <button
            onClick={logout}
            className="text-sm text-brand-600 hover:underline"
          >
            Logout
          </button>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-semibold">Main Page</h1>
        <p className="text-slate-500">Active switch, pool, and matching coming in Phase 4.</p>
      </main>
      <InstallBanner />
    </div>
  );
}

function OnboardingPlaceholder() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center">
      <h1 className="text-2xl font-bold text-slate-900">Onboarding</h1>
      <p className="text-slate-500 mt-2">Profile setup coming in Phase 3, Task 15.</p>
      <button
        onClick={() => (window.location.href = '/')}
        className="mt-6 bg-brand-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-brand-700"
      >
        Go to Main Page
      </button>
    </div>
  );
}

export default function App() {
  const [path, setPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const handlePopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return (
    <AuthProvider>
      {path === '/login' ? (
        <Login />
      ) : path === '/onboarding' ? (
        <OnboardingPlaceholder />
      ) : (
        <MainPage />
      )}
    </AuthProvider>
  );
}
