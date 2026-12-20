import React from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BellRing,
  Coffee,
  LayoutDashboard,
  LogOut,
  QrCode,
  Receipt,
  ScanLine,
  Sliders,
} from 'lucide-react';
import { QafBrandMark } from '../../components/BrandIcons';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const ADMIN_TABS = [
  {
    to: '/admin',
    end: true,
    label: 'نظرة عامة',
    icon: LayoutDashboard,
  },
  {
    to: '/admin/sales',
    end: false,
    label: 'المبيعات و Z-Report',
    icon: Receipt,
  },
  {
    to: '/admin/customers',
    end: true,
    label: 'العملاء وأكواد QR',
    icon: QrCode,
  },
  {
    to: '/admin/customers/inactive',
    end: false,
    label: 'استرجاع الغائبين',
    icon: BellRing,
  },
  {
    to: '/admin/menu',
    end: false,
    label: 'المنيو والتصنيفات',
    icon: Coffee,
  },
  {
    to: '/admin/settings',
    end: false,
    label: 'العروض والإعدادات',
    icon: Sliders,
  },
];

export const AdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    showToast('نراك قريباً ☕', 'تم تسجيل الخروج من حسابك بأمان.', 'info');
    navigate('/login', { replace: true });
  };

  return (
    <div dir="rtl" className="min-h-screen bg-oat text-espresso overflow-x-hidden">
      {/* Top Sticky Brand & Navigation Bar */}
      <header className="sticky top-0 z-30 bg-oat/95 backdrop-blur-md border-b border-espresso/[0.08]">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <QafBrandMark className="w-10 h-10 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-extrabold text-espresso truncate">
                    لوحة إدارة الكافيه والولاء
                  </h1>
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-sage-soft text-sage text-[10px] font-bold">
                    Owner
                  </span>
                </div>
                <p className="text-[11px] text-walnut truncate">
                  {user?.name} · <span className="font-num">{user?.email}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/barista"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-espresso text-oat text-xs font-bold hover:bg-espresso-light transition"
              >
                <ScanLine className="w-3.5 h-3.5 text-caramel" />
                <span className="hidden sm:inline">شاشة الباريستا</span>
                <span className="sm:hidden">الباريستا</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                title="تسجيل الخروج"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-linen hover:bg-linen/70 text-walnut hover:text-espresso text-xs font-bold transition card-hairline"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">خروج</span>
              </button>
            </div>
          </div>

          {/* Sub-Navigation Pills */}
          <nav
            aria-label="أقسام الإدارة"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-3"
          >
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) =>
                    `shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition ${
                      isActive
                        ? 'bg-espresso text-oat shadow-sm'
                        : 'bg-white text-walnut hover:text-espresso card-hairline'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`w-3.5 h-3.5 ${
                          isActive ? 'text-caramel' : 'text-walnut'
                        }`}
                      />
                      <span>{tab.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
};
