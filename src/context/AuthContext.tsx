import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, ApiError } from '../lib/api';
import { AdminSessionUser } from '../types/admin';

interface AuthContextValue {
  firebaseUser: User | null;
  adminUser: AdminSessionUser | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshAdmin: () => Promise<void>;
  hasPermission: (code: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [adminUser, setAdminUser] = useState<AdminSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const fetchAdminSession = useCallback(async () => {
    try {
      setAuthError(null);
      const data = await apiRequest<{ admin: AdminSessionUser }>('/api/admin/me');
      setAdminUser(data.admin);
    } catch (err) {
      setAdminUser(null);
      if (err instanceof ApiError) {
        setAuthError(err.message);
      } else {
        setAuthError('Unable to verify admin privileges right now.');
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setLoading(true);
        await fetchAdminSession();
        setLoading(false);
      } else {
        setAdminUser(null);
        setAuthError(null);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [fetchAdminSession]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      await fetchAdminSession();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      setAuthError(msg.replace('Firebase: ', ''));
    } finally {
      setLoading(false);
    }
  }, [fetchAdminSession]);

  const logout = useCallback(async () => {
    try {
      if (auth.currentUser) {
        await apiRequest('/api/admin/logout', { method: 'POST' });
      }
    } catch {
      // Proceed cleanly with local sign-out even if server logout fails
    } finally {
      await firebaseSignOut(auth);
      setAdminUser(null);
      setFirebaseUser(null);
      setAuthError(null);
    }
  }, []);

  const hasPermission = useCallback(
    (code: string) => {
      if (!adminUser) return false;
      return adminUser.roleSlug === 'super_admin' || adminUser.permissions.includes(code);
    },
    [adminUser]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        adminUser,
        loading,
        authError,
        signInWithGoogle,
        logout,
        refreshAdmin: fetchAdminSession,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
