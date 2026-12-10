import { useState, useEffect } from 'react';
import { AuthProvider } from './auth/AuthContext';
import { Login } from './pages/Login';
import { Onboarding } from './pages/Onboarding';
import { MainPage } from './pages/MainPage';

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
        <Onboarding />
      ) : (
        <MainPage />
      )}
    </AuthProvider>
  );
}
