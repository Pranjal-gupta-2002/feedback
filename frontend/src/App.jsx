import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import CustomerReviewsHub from './pages/CustomerReviewsHub';
import AdminModerationQueue from './pages/AdminModerationQueue';
import AnalyticsInsights from './pages/AnalyticsInsights';
import StaffPasswordModal from './components/StaffPasswordModal';
import StaffGateScreen from './components/StaffGateScreen';
import StaffToolbar from './components/StaffToolbar';
import Toast from './components/Toast';
import StaffAuthProvider from './context/StaffAuthContext';
import { useStaffAuth } from './context/useStaffAuth';
import { APP_CONFIG, ROUTES } from './constants';

function ProtectedStaffRoute({ children, targetPath, showToast }) {
  const { isAuthenticated } = useStaffAuth();

  if (!isAuthenticated) {
    return <StaffGateScreen targetPath={targetPath} showToast={showToast} />;
  }

  return children;
}

function MainAppLayout() {
  const { isAuthenticated } = useStaffAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    document.title = APP_CONFIG.pageTitle;
  }, []);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, APP_CONFIG.toastDurationMs);
  }, []);

  return (
    <div className="min-h-screen bg-[#fcfaff] text-[#1a0f30] flex flex-col selection:bg-[#5122fe] selection:text-white font-sans overflow-x-hidden w-full max-w-[100vw]">
      
      {/* Floating Island Navigation */}
      <Navbar
        onSearch={setSearchQuery}
        searchQuery={searchQuery}
      />

      {/* Main Content Area with Routing */}
      <main className="flex-1 pt-24 sm:pt-28 pb-12 w-full overflow-x-hidden">
        {isAuthenticated && <StaffToolbar pendingCount={pendingCount} />}
        <Routes>
          {/* Public Route: Feed */}
          <Route 
            path={ROUTES.HOME}
            element={
              <CustomerReviewsHub
                showToast={showToast}
                searchQuery={searchQuery}
                onSearch={setSearchQuery}
              />
            } 
          />
          <Route 
            path={ROUTES.FEED}
            element={
              <CustomerReviewsHub
                showToast={showToast}
                searchQuery={searchQuery}
                onSearch={setSearchQuery}
              />
            } 
          />

          {/* Protected Route: Moderation Queue */}
          <Route 
            path={ROUTES.MODERATION}
            element={
              <ProtectedStaffRoute targetPath={ROUTES.MODERATION} showToast={showToast}>
                <AdminModerationQueue
                  showToast={showToast}
                  searchQuery={searchQuery}
                  onSearch={setSearchQuery}
                  onPendingCountChange={setPendingCount}
                />
              </ProtectedStaffRoute>
            } 
          />

          {/* Protected Route: Analytics Dashboard */}
          <Route 
            path={ROUTES.ANALYTICS}
            element={
              <ProtectedStaffRoute targetPath={ROUTES.ANALYTICS} showToast={showToast}>
                <AnalyticsInsights
                  showToast={showToast}
                  onPendingCountChange={setPendingCount}
                />
              </ProtectedStaffRoute>
            } 
          />

          {/* Fallback Catch-all: Redirect to Feed */}
          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Routes>
      </main>

      {/* Global Staff Passcode Prompt Modal */}
      <StaffPasswordModal showToast={showToast} />

      {/* Notification Toast */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <StaffAuthProvider>
        <MainAppLayout />
      </StaffAuthProvider>
    </BrowserRouter>
  );
}
