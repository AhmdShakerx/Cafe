import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchMeRequest, LoginCredentials, loginRequest, logoutRequest } from '../api/auth';
import { AUTH_UNAUTHORIZED_EVENT, authSession } from '../api/client';
import { AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  isInitializing: boolean;
  login: (credentials: LoginCredentials) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => authSession.getUser());
  const [isInitializing, setIsInitializing] = useState<boolean>(() =>
    Boolean(authSession.getToken())
  );

  // Verify stored Sanctum token on boot
  useEffect(() => {
    const token = authSession.getToken();
    if (!token) {
      setUser(null);
      setIsInitializing(false);
      return;
    }

    let cancelled = false;
    fetchMeRequest()
      .then((verifiedUser) => {
        if (!cancelled) {
          setUser(verifiedUser);
        }
      })
      .catch(() => {
        if (!cancelled) {
          authSession.clear();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for 401 responses intercepted by Axios
  useEffect(() => {
    const handleUnauthorized = () => {
      authSession.clear();
      setUser(null);
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  const login = useCallback(async (credentials: LoginCredentials): Promise<AuthUser> => {
    const { user: loggedInUser } = await loginRequest(credentials);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    await logoutRequest();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isInitializing, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
