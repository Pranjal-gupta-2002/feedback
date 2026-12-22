import React, { useState } from 'react';
import { STAFF_CONFIG } from '../constants';
import { api } from '../api/client';
import { StaffAuthContext } from './useStaffAuth';

const STORAGE_KEY = STAFF_CONFIG.storageKey;
const TOKEN_KEY = STAFF_CONFIG.tokenKey;

export default function StaffAuthProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEY) === 'true' && Boolean(sessionStorage.getItem(TOKEN_KEY));
    } catch {
      return false;
    }
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState(null);

  const authenticate = async (inputPassword) => {
    const trimmed = String(inputPassword).trim();
    if (!trimmed) {
      return { success: false, error: 'Please enter the staff passcode.' };
    }
    try {
      const res = await api.verifyStaffPasscode(trimmed);
      if (!res?.token) {
        return { success: false, error: 'Authentication succeeded but no session token was returned.' };
      }
      sessionStorage.setItem(TOKEN_KEY, res.token);
      sessionStorage.setItem(STORAGE_KEY, 'true');
      setIsAuthenticated(true);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err.message || 'Invalid passcode. Please enter the valid staff password.',
      };
    }
  };

  const logout = () => {
    setIsAuthenticated(false);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore storage access errors
    }
  };

  const openAuthModal = (targetPath = null) => {
    setPendingPath(targetPath);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
    setPendingPath(null);
  };

  return (
    <StaffAuthContext.Provider
      value={{
        isAuthenticated,
        authenticate,
        logout,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        pendingPath,
      }}
    >
      {children}
    </StaffAuthContext.Provider>
  );
}
