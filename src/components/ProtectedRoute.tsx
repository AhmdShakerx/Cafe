import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { QafBrandMark } from './BrandIcons';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  children,
}) => {
  const { user, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-oat flex flex-col items-center justify-center p-6 text-center">
        <QafBrandMark className="w-12 h-12 mb-4" />
        <div className="inline-flex items-center gap-2 text-sm font-bold text-espresso">
          <Loader2 className="w-4 h-4 animate-spin text-caramel" />
          <span>جاري التحقق من جلسة المصادقة...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const fallbackRoute = user.role === 'owner' ? '/admin' : '/barista';
    return <Navigate to={fallbackRoute} replace />;
  }

  return <>{children}</>;
};
