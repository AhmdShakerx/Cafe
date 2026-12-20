import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { AdminInactiveCustomersPage } from './pages/admin/AdminInactiveCustomersPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminMenuPage } from './pages/admin/AdminMenuPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminSalesPage } from './pages/admin/AdminSalesPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { BaristaPage } from './pages/BaristaPage';
import { LoginPage } from './pages/LoginPage';
import { PublicCardPage } from './pages/PublicCardPage';

const HomeRedirect: React.FC = () => {
  const { user, isInitializing } = useAuth();
  if (isInitializing) return null;
  if (!user) {
    try {
      const lastCard = window.localStorage.getItem('qaf_last_card_code')?.trim();
      if (lastCard) {
        return <Navigate to={`/card/${encodeURIComponent(lastCard)}`} replace />;
      }
    } catch {
      // ignore storage errors
    }
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={user.role === 'owner' ? '/admin' : '/barista'} replace />;
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Default Root Redirect by Role */}
            <Route path="/" element={<HomeRedirect />} />

            {/* Staff Authentication */}
            <Route path="/login" element={<LoginPage />} />

            {/* Public Standalone Customer Card & Interactive Menu */}
            <Route path="/card/:cardCode" element={<PublicCardPage />} />

            {/* Barista QR Camera Scanner & Stamp Station (barista or owner) */}
            <Route
              path="/barista"
              element={
                <ProtectedRoute allowedRoles={['barista', 'owner']}>
                  <BaristaPage />
                </ProtectedRoute>
              }
            />

            {/* Café Owner Admin Command Center (owner only) */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['owner']}>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<AdminOverviewPage />} />
              <Route path="sales" element={<AdminSalesPage />} />
              <Route path="customers" element={<AdminCustomersPage />} />
              <Route
                path="customers/inactive"
                element={<AdminInactiveCustomersPage />}
              />
              <Route path="menu" element={<AdminMenuPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
};

export default App;
