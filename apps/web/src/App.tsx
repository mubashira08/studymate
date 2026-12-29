import { useState, useEffect } from 'react';
import { AuthProvider } from './auth/AuthContext';
import { Login } from './pages/Login';
import { Onboarding } from './pages/Onboarding';
import { MainPage } from './pages/MainPage';
import { SessionScreen } from './pages/SessionScreen';
import { ConversationsList } from './pages/ConversationsList';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  const [path, setPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const handlePopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return (
    <AuthProvider>
      <ErrorBoundary>
        {path === '/login' ? (
          <Login />
        ) : path === '/onboarding' ? (
          <Onboarding />
        ) : path.startsWith('/session/') ? (
          <SessionScreen sessionId={path.slice('/session/'.length)} />
        ) : path === '/conversations' ? (
          <ConversationsList />
        ) : (
          <MainPage />
        )}
      </ErrorBoundary>
    </AuthProvider>
  );
}
