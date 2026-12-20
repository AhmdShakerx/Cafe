import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  BellRing,
  Clock,
  Coffee,
  CreditCard,
  Gift,
  Heart,
  Loader2,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { fetchAdminDashboard } from '../../api/admin';
import { extractApiError } from '../../api/client';
import { InlineAlertBanner } from '../../components/InlineAlertBanner';
import { AdminDashboardData } from '../../types';

export const AdminOverviewPage: React.FC = () => {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminDashboard();
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'تعذّر تحميل إحصائيات لوحة التحكم.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-walnut">
        <Loader2 className="w-7 h-7 animate-spin text-caramel mb-3" />
        <p className="text-sm font-bold text-espresso">
          جاري تحميل مؤشرات الأداء من الخادم...
        </p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <InlineAlertBanner
          tone="error"
          title="تعذّر تحميل بيانات لوحة التحكم"
          message={error}
          action={
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-espresso text-oat text-xs font-bold hover:bg-espresso-light transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          }
        />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Top Row with Refresh & Inactive Alert */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-espresso">
            مؤشرات الأداء اللحظية
          </h2>
          <p className="text-xs text-walnut mt-0.5">
            البيانات المباشرة من <span className="font-num">/api/v1/admin/dashboard</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {data.kpis.inactive_customers_count > 0 && (
            <Link
              to="/admin/customers/inactive"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-caramel-soft text-caramel text-xs font-bold hover:bg-caramel/20 transition"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>
                {data.kpis.inactive_customers_count} عميل بحاجة لعرض استرجاع
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-espresso text-xs font-bold card-hairline hover:bg-linen/60 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {/* 4 KPI STAT CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-[22px] bg-white p-5 card-hairline shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-walnut">
              الأختام الممسوحة اليوم
            </span>
            <div className="w-10 h-10 rounded-xl bg-caramel-soft text-caramel flex items-center justify-center">
              <Coffee className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-espresso font-num tabular-nums">
            {data.kpis.scans_today}
          </p>
        </div>

        <div className="rounded-[22px] bg-white p-5 card-hairline shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-walnut">
              الكروت النشطة للعملاء
            </span>
            <div className="w-10 h-10 rounded-xl bg-linen text-espresso flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-espresso font-num tabular-nums">
            {data.kpis.active_cards}
          </p>
        </div>

        <div className="rounded-[22px] bg-white p-5 card-hairline shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-walnut">
              المشروبات المجانية المصروفة
            </span>
            <div className="w-10 h-10 rounded-xl bg-sage-soft text-sage flex items-center justify-center">
              <Gift className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-espresso font-num tabular-nums">
            {data.kpis.free_redeemed_today}
          </p>
        </div>

        <div className="rounded-[22px] bg-espresso text-oat p-5 shadow-wallet relative overflow-hidden">
          <div className="grain-overlay pointer-events-none absolute inset-0" />
          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-oat/80">
                معدل عودة العملاء (Retention)
              </span>
              <div className="w-10 h-10 rounded-xl bg-caramel/25 text-caramel flex items-center justify-center">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-oat font-num tabular-nums">
              {data.kpis.retention_rate}%
            </p>
          </div>
        </div>
      </section>

      {/* ANALYTICS CHARTS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Peak Hours */}
        <div className="lg:col-span-7 rounded-[24px] bg-white p-5 sm:p-6 card-hairline shadow-card">
          <div className="mb-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-caramel">
              <Clock className="w-3.5 h-3.5" />
              ساعات الذروة
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-espresso mt-0.5">
              توزيع عمليات المسح على مدار اليوم
            </h3>
          </div>

          {data.peak_hours.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-walnut bg-oat/60 rounded-2xl">
              لا توجد بيانات مسح مسجّلة حتى الآن.
            </div>
          ) : (
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.peak_hours}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="dashCaramel" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C06C3E" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#C06C3E" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(44, 30, 22, 0.07)"
                  />
                  <XAxis
                    dataKey="hour"
                    tick={{ fill: '#6B574B', fontSize: 12, fontFamily: 'Cairo' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{
                      fill: '#6B574B',
                      fontSize: 11,
                      fontFamily: 'Plus Jakarta Sans',
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#2C1E16',
                      border: 'none',
                      borderRadius: '14px',
                      color: '#F8F5F0',
                      fontFamily: 'Cairo',
                      fontSize: '12px',
                      direction: 'rtl',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="scans"
                    name="الأختام"
                    stroke="#C06C3E"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#dashCaramel)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top Favorited / Ordered Drinks */}
        <div className="lg:col-span-5 rounded-[24px] bg-white p-5 sm:p-6 card-hairline shadow-card">
          <div className="mb-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sage">
              <Heart className="w-3.5 h-3.5" />
              تفضيلات العملاء
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-espresso mt-0.5">
              الأصناف الأكثر تفضيلاً ❤️
            </h3>
          </div>

          {data.top_items.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-walnut bg-oat/60 rounded-2xl">
              لا توجد أصناف مفضلة مسجّلة بعد.
            </div>
          ) : (
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.top_items}
                  layout="vertical"
                  margin={{ top: 0, right: 12, left: 10, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="rgba(44, 30, 22, 0.07)"
                  />
                  <XAxis
                    type="number"
                    tick={{
                      fill: '#6B574B',
                      fontSize: 11,
                      fontFamily: 'Plus Jakarta Sans',
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={116}
                    tick={{
                      fill: '#2C1E16',
                      fontSize: 11,
                      fontWeight: 700,
                      fontFamily: 'Cairo',
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#2C1E16',
                      border: 'none',
                      borderRadius: '14px',
                      color: '#F8F5F0',
                      fontFamily: 'Cairo',
                      fontSize: '12px',
                      direction: 'rtl',
                    }}
                  />
                  <Bar
                    dataKey="favorites"
                    name="مفضلة ❤️"
                    fill="#C06C3E"
                    radius={[0, 6, 6, 0]}
                    barSize={14}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* RECENT TRANSACTIONS */}
      {data.recent_transactions.length > 0 && (
        <section className="rounded-[24px] bg-white p-5 sm:p-6 card-hairline shadow-card">
          <h3 className="text-base font-extrabold text-espresso mb-4">
            أحدث حركات الأختام والمكافآت
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[520px]">
              <thead>
                <tr className="text-walnut border-b border-espresso/[0.07]">
                  <th className="pb-2.5">العميل</th>
                  <th className="pb-2.5">كود الكارت</th>
                  <th className="pb-2.5">العملية</th>
                  <th className="pb-2.5">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso/[0.06]">
                {data.recent_transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 font-bold text-espresso">
                      {tx.customer_name || '—'}
                    </td>
                    <td className="py-3 font-num text-walnut">
                      {tx.card_code || '—'}
                    </td>
                    <td className="py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          tx.type === 'redeem'
                            ? 'bg-sage-soft text-sage'
                            : 'bg-caramel-soft text-caramel'
                        }`}
                      >
                        {tx.type === 'redeem' ? 'صرف مشروب مجاني' : '+1 ختم جديد'}
                      </span>
                    </td>
                    <td className="py-3 text-walnut font-num">{tx.created_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
