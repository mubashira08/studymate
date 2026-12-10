import { createContext, useContext, useEffect, useState } from 'react';
import { getAccessToken, clearTokens } from '../services/api';

interface AuthContextType {
  user: { id: string; email: string } | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        setUser({ id: payload.sub, email: payload.email });
      } catch {
        clearTokens();
      }
    }
    setIsLoading(false);
  }, []);

  const logout = () => {
    clearTokens();
    setUser(null);
    window.location.href = '/login';
  };

  if (!AuthContext) return null as unknown as React.ReactElement;

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
