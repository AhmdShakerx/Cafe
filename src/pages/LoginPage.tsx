import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, Coffee, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { API_BASE_URL, extractApiError } from '../api/client';
import { QafBrandMark } from '../components/BrandIcons';
import { InlineAlertBanner } from '../components/InlineAlertBanner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const LoginPage: React.FC = () => {
  const { user, isInitializing, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isInitializing && user) {
    return <Navigate to={user.role === 'owner' ? '/admin' : '/barista'} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }

    setSubmitting(true);
    try {
      const authedUser = await login({
        email: email.trim(),
        password,
      });
      showToast(
        `أهلاً بك يا ${authedUser.name} ☕`,
        authedUser.role === 'owner'
          ? 'لوحة إدارة الكافيه جاهزة لمتابعة يومك.'
          : 'شاشة مسح الكروت جاهزة لاستقبال ضيوفنا.',
        'success'
      );
      navigate(authedUser.role === 'owner' ? '/admin' : '/barista', {
        replace: true,
      });
    } catch (err) {
      setErrorMsg(extractApiError(err, 'فشل تسجيل الدخول، تحقق من البيانات.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-oat text-espresso flex flex-col justify-center px-4 py-10 relative overflow-hidden"
    >
      {/* Subtle warm radial glow */}
      <div
        className="pointer-events-none fixed -top-32 -left-24 w-96 h-96 rounded-full opacity-20 blur-3xl"
        style={{ background: 'radial-gradient(circle, #C06C3E 0%, transparent 70%)' }}
      />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 26 }}
        className="mx-auto w-full max-w-md"
      >
        {/* Brand Header */}
        <div className="text-center mb-6">
          <QafBrandMark className="w-14 h-14 mx-auto mb-3.5 shadow-md" />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-linen text-walnut text-[11px] font-bold card-hairline">
            <Coffee className="w-3.5 h-3.5 text-caramel" />
            منصة الولاء الرقمي والمنيو التفاعلي
          </span>
          <h1 className="text-2xl font-extrabold text-espresso mt-2.5">
            تسجيل دخول الإدارة والباريستا
          </h1>
          <p className="text-xs text-walnut mt-1">
            سجّل الدخول بحساب المالك (Owner) أو الباريستا (Barista) للمتابعة
          </p>
        </div>

        {/* Form Card */}
        <div className="rounded-[24px] bg-white p-6 sm:p-7 card-hairline shadow-card">
          {errorMsg && (
            <InlineAlertBanner
              tone="error"
              title="تعذّر تسجيل الدخول"
              message={errorMsg}
              className="mb-4"
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-bold text-espresso mb-1.5"
              >
                البريد الإلكتروني
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-walnut/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  dir="ltr"
                  placeholder="owner@cafe.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-2xl bg-oat pr-10 pl-4 py-3 text-sm font-num text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/40 text-left"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-bold text-espresso mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-walnut/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  dir="ltr"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-2xl bg-oat pr-10 pl-10 py-3 text-sm font-num text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/40 text-left"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label="إظهار أو إخفاء كلمة المرور"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-walnut hover:text-espresso p-1"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-5 rounded-2xl bg-espresso hover:bg-espresso-light disabled:opacity-60 text-oat font-extrabold text-sm flex items-center justify-center gap-2 transition shadow-md active:scale-[0.99]"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-caramel" />
                  <span>جاري المصادقة عبر Sanctum...</span>
                </>
              ) : (
                <span>تسجيل الدخول</span>
              )}
            </button>
          </form>
        </div>

        {/* Subtle API connection indicator */}
        <p className="mt-5 text-center text-[11px] text-walnut/80 font-num" dir="ltr">
          API: {API_BASE_URL}
        </p>
      </motion.div>
    </div>
  );
};
