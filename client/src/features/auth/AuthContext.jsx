import { useCallback, useEffect, useState } from 'react';
import {
  fetchCurrentAuth,
  loginAccount,
  loginWithGoogle,
  logoutAccount,
  registerAccount,
} from '../../api/auth.js';
import { getDefaultRole } from '../../lib/navigation.js';
import { AuthContext } from './useAuth.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeRole, setActiveRole] = useState('STUDENT');

  const syncUser = useCallback((nextUser) => {
    setUser(nextUser);
    if (nextUser?.roles?.length) {
      setActiveRole((prev) =>
        nextUser.roles.includes(prev) ? prev : getDefaultRole(nextUser.roles)
      );
    } else {
      setActiveRole('STUDENT');
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await fetchCurrentAuth();
      syncUser(data.user);
      return data.user;
    } catch {
      syncUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [syncUser]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const register = useCallback(
    async (payload) => {
      const data = await registerAccount(payload);
      syncUser(data.user);
      return data.user;
    },
    [syncUser]
  );

  const login = useCallback(
    async (payload) => {
      const data = await loginAccount(payload);
      syncUser(data.user);
      return data.user;
    },
    [syncUser]
  );

  const googleSignIn = useCallback(
    async (idToken) => {
      const data = await loginWithGoogle(idToken);
      syncUser(data.user);
      return data.user;
    },
    [syncUser]
  );

  const logout = useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      syncUser(null);
    }
  }, [syncUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        activeRole,
        setActiveRole,
        setUser: syncUser,
        refreshUser,
        register,
        login,
        googleSignIn,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
