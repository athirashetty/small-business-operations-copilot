import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, clearStoredTokens, getStoredTokens, setStoredTokens } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [shop, setShop] = useState(null);
  const [customerProfile, setCustomerProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((data) => {
    if (data.access_token) {
      setStoredTokens(data.access_token, data.refresh_token);
    }
    setUser(data.user);
    setShop(data.shop);
    setCustomerProfile(data.customer_profile || null);
  }, []);

  const refreshMe = useCallback(async () => {
    const { access } = getStoredTokens();
    if (!access) {
      setLoading(false);
      return null;
    }
    try {
      const data = await api.get('/api/auth/me');
      setUser(data.user);
      setShop(data.shop);
      setCustomerProfile(data.customer_profile || null);
      return data;
    } catch {
      clearStoredTokens();
      setUser(null);
      setShop(null);
      setCustomerProfile(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = useCallback(async ({ identifier, password, expected_role }) => {
    const data = await api.post('/api/auth/login', { identifier, password, expected_role });
    applySession(data);
    return data;
  }, [applySession]);

  const registerOwner = useCallback(async (payload) => {
    const data = await api.post('/api/auth/register/owner', payload);
    applySession(data);
    return data;
  }, [applySession]);

  const registerCustomer = useCallback(async (payload) => {
    const data = await api.post('/api/auth/register/customer', payload);
    applySession(data);
    return data;
  }, [applySession]);

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // Ignore network errors on stateless JWT logout
    }
    clearStoredTokens();
    setUser(null);
    setShop(null);
    setCustomerProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        shop,
        customerProfile,
        setShop,
        loading,
        isAuthenticated: Boolean(user),
        login,
        registerOwner,
        registerCustomer,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
