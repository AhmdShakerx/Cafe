import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Banknote,
  CreditCard,
  Gift,
  Image as ImageIcon,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Smartphone,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { extractApiError, resolveMediaUrl } from '../../api/client';
import { fetchAdminSales, refundAdminOrder } from '../../api/pos';
import { InlineAlertBanner } from '../../components/InlineAlertBanner';
import {
  PAYMENT_LABELS,
  ThermalReceiptModal,
} from '../../components/ThermalReceiptModal';
import { useToast } from '../../context/ToastContext';
import { AdminSalesReport, PosOrder, PosPaymentMethod } from '../../types';

const METHOD_ICONS: Record<PosPaymentMethod, React.FC<{ className?: string }>> = {
  cash: Banknote,
  card: CreditCard,
  instapay: Smartphone,
  wallet: Wallet,
};

export const AdminSalesPage: React.FC = () => {
  const { showToast } = useToast();

  const [range, setRange] = useState<'today' | '7d' | '30d' | 'all'>('today');
  const [report, setReport] = useState<AdminSalesReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reprint Receipt modal
  const [reprintOrder, setReprintOrder] = useState<PosOrder | null>(null);

  // Refund / Cancel modal
  const [refundTarget, setRefundTarget] = useState<PosOrder | null>(null);
  const [refundAction, setRefundAction] = useState<'refunded' | 'cancelled'>(
    'refunded'
  );
  const [refundReason, setRefundReason] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);

  const loadSales = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminSales(range);
      setReport(data);
    } catch (err) {
      setError(extractApiError(err, 'تعذّر تحميل تقرير المبيعات و الـ Z-Report.'));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleConfirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    if (!refundReason.trim()) {
      showToast('سبب الإجراء مطلوب', 'اكتب سبب الاسترداد أو الإلغاء لتوثيقه.', 'error');
      return;
    }

    setRefundSubmitting(true);
    try {
      await refundAdminOrder(refundTarget.id, {
        action: refundAction,
        reason: refundReason.trim(),
      });
      showToast(
        refundAction === 'refunded'
          ? 'تم تسجيل استرداد الفاتورة'
          : 'تم تسجيل إلغاء الفاتورة',
        `فاتورة ${refundTarget.invoice_number} — تم تحديث أرقام الـ Z-Report.`,
        'info'
      );
      setRefundTarget(null);
      setRefundReason('');
      loadSales();
    } catch (err) {
      showToast(
        'تعذّر تنفيذ الإجراء',
        extractApiError(err, 'يرجى المحاولة مرة أخرى.'),
        'error'
      );
    } finally {
      setRefundSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Range Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-caramel-soft text-caramel text-[11px] font-bold">
            <Receipt className="w-3 h-3" />
            تقرير المبيعات اليومي (Z-Report)
          </span>
          <h2 className="text-xl font-extrabold text-espresso mt-1">
            المبيعات، طرق الدفع، وسجل الفواتير
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-xl bg-white p-1 card-hairline">
            {(
              [
                { id: 'today', label: 'اليوم (Z-Report)' },
                { id: '7d', label: '7 أيام' },
                { id: '30d', label: '30 يوماً' },
                { id: 'all', label: 'الكل' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  range === opt.id
                    ? 'bg-espresso text-oat'
                    : 'text-walnut hover:text-espresso'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadSales}
            disabled={loading}
            className="p-2.5 rounded-xl bg-white text-espresso card-hairline hover:bg-linen transition"
            title="تحديث التقرير"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error ? (
        <InlineAlertBanner
          tone="error"
          title="تعذّر تحميل تقرير المبيعات"
          message={error}
          action={
            <button
              type="button"
              onClick={loadSales}
              className="px-3.5 py-2 rounded-xl bg-espresso text-oat text-xs font-bold"
            >
              إعادة المحاولة
            </button>
          }
        />
      ) : loading && !report ? (
        <div className="py-16 flex flex-col items-center justify-center text-walnut">
          <Loader2 className="w-7 h-7 animate-spin text-caramel mb-2" />
          <span className="text-xs font-bold">جاري احتساب تقرير الـ Z-Report...</span>
        </div>
      ) : report ? (
        <>
          {/* 4 KPI CARDS */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[22px] bg-espresso text-oat p-5 shadow-wallet relative overflow-hidden">
              <div className="grain-overlay pointer-events-none absolute inset-0" />
              <div className="relative z-10">
                <span className="text-xs font-bold text-oat/75">
                  صافي المبيعات (Net Revenue)
                </span>
                <p className="mt-2.5 text-3xl font-extrabold font-num tabular-nums">
                  {report.summary.daily_revenue.toFixed(2)}
                  <span className="text-xs font-bold text-caramel mr-1.5">ج.م</span>
                </p>
                <p className="mt-1.5 text-[11px] text-oat/65">
                  الضريبة المحصّلة: {report.summary.tax_collected.toFixed(2)} ج.م · الخدمة:{' '}
                  {report.summary.service_collected.toFixed(2)} ج.م
                </p>
              </div>
            </div>

            <div className="rounded-[22px] bg-white p-5 card-hairline shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-walnut">
                  عدد الطلبات المكتملة
                </span>
                <div className="w-9 h-9 rounded-xl bg-linen text-espresso flex items-center justify-center">
                  <Receipt className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-2.5 text-3xl font-extrabold text-espresso font-num tabular-nums">
                {report.summary.order_count}
              </p>
              <p className="mt-1.5 text-[11px] text-walnut">
                مسترد/ملغي: {report.summary.refunded_count} ({report.summary.refunded_total.toFixed(2)} ج.م)
              </p>
            </div>

            <div className="rounded-[22px] bg-white p-5 card-hairline shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-walnut">
                  متوسط قيمة الفاتورة (AOV)
                </span>
                <div className="w-9 h-9 rounded-xl bg-caramel-soft text-caramel flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-2.5 text-3xl font-extrabold text-espresso font-num tabular-nums">
                {report.summary.average_order_value.toFixed(2)}
                <span className="text-xs font-bold text-walnut mr-1">ج.م</span>
              </p>
              <p className="mt-1.5 text-[11px] text-walnut">
                إجمالي الخصومات: {report.summary.discounts_total.toFixed(2)} ج.م
              </p>
            </div>

            <div className="rounded-[22px] bg-white p-5 card-hairline shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-walnut">
                  المشروبات المجانية المصروفة
                </span>
                <div className="w-9 h-9 rounded-xl bg-sage-soft text-sage flex items-center justify-center">
                  <Gift className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-2.5 text-3xl font-extrabold text-espresso font-num tabular-nums">
                {report.summary.redeemed_free_drinks}
              </p>
              <p className="mt-1.5 text-[11px] text-walnut">
                هدايا الولاء الـ 11 المطبّقة في الفواتير
              </p>
            </div>
          </section>

          {/* PAYMENT METHOD SPLIT */}
          <section className="rounded-[24px] bg-white p-5 sm:p-6 card-hairline shadow-card">
            <h3 className="text-base font-extrabold text-espresso mb-4">
              توزيع المبيعات حسب طريقة الدفع (Payment Split)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {report.payment_split.map((row) => {
                const Icon = METHOD_ICONS[row.method];
                return (
                  <div
                    key={row.method}
                    className="rounded-2xl bg-oat/75 p-4 card-hairline space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-espresso">
                        <Icon className="w-4 h-4 text-caramel" />
                        {PAYMENT_LABELS[row.method]}
                      </span>
                      <span className="text-[11px] font-bold font-num text-walnut">
                        {row.count} طلب
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-lg font-extrabold font-num text-espresso">
                        {row.amount.toFixed(2)} ج.م
                      </span>
                      <span className="text-xs font-bold font-num text-caramel">
                        {row.percentage}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-espresso/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-caramel transition-all"
                        style={{ width: `${row.percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ORDER HISTORY TABLE WITH REPRINT & REFUND/CANCEL */}
          <section className="rounded-[24px] bg-white p-5 sm:p-6 card-hairline shadow-card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-espresso">
                سجل الفواتير ({report.orders.length})
              </h3>
            </div>

            {report.orders.length === 0 ? (
              <div className="py-12 text-center bg-oat/60 rounded-2xl text-xs font-bold text-walnut">
                لا توجد فواتير مسجّلة في هذه الفترة بعد. أتمم طلباً من شاشة الباريستا POS ليظهر هنا فوراً.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs min-w-[760px]">
                  <thead>
                    <tr className="text-walnut border-b border-espresso/[0.07]">
                      <th className="pb-3 pr-2">رقم الفاتورة</th>
                      <th className="pb-3">العميل / الكارت</th>
                      <th className="pb-3">الباريستا</th>
                      <th className="pb-3">الدفع</th>
                      <th className="pb-3">الإجمالي</th>
                      <th className="pb-3">الحالة</th>
                      <th className="pb-3 text-left pl-2">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-espresso/[0.06]">
                    {report.orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-oat/50 transition">
                        <td className="py-3.5 pr-2">
                          <p className="font-num font-extrabold text-espresso">
                            {ord.invoice_number}
                          </p>
                          <p className="text-[10.5px] font-num text-walnut" dir="ltr">
                            {ord.created_at}
                          </p>
                        </td>

                        <td className="py-3.5">
                          {ord.card_code ? (
                            <div>
                              <p className="font-bold text-espresso">
                                {ord.customer_name}
                              </p>
                              <p className="text-[10.5px] font-num text-caramel">
                                {ord.card_code}
                                {ord.free_reward_applied ? ' · 🎁 هدية' : ''}
                              </p>
                            </div>
                          ) : (
                            <span className="text-walnut">Walk-in / عابر</span>
                          )}
                        </td>

                        <td className="py-3.5 text-walnut font-semibold">
                          {ord.barista_name}
                        </td>

                        <td className="py-3.5 font-semibold text-espresso">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{PAYMENT_LABELS[ord.payment_method]}</span>
                            {ord.payment_proof_url && (
                              <a
                                href={resolveMediaUrl(ord.payment_proof_url) || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sage-soft text-sage text-[10px] font-bold hover:bg-sage/20 transition"
                              >
                                <ImageIcon className="w-3 h-3" />
                                <span>إيصال</span>
                              </a>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 font-num font-extrabold text-espresso">
                          {ord.total.toFixed(2)} ج.م
                        </td>

                        <td className="py-3.5">
                          {ord.status === 'completed' || ord.status === 'paid' ? (
                            <span className="px-2.5 py-1 rounded-full bg-sage-soft text-sage font-bold text-[10.5px]">
                              مكتملة ومدفوعة
                            </span>
                          ) : ord.status === 'refunded' || ord.status === 'cancelled' ? (
                            <div>
                              <span className="px-2.5 py-0.5 rounded-full bg-[#FCEFE9] text-[#B4533C] font-bold text-[10.5px]">
                                {ord.status === 'refunded' ? 'مستردة' : 'ملغاة'}
                              </span>
                              {ord.refund_reason && (
                                <p className="text-[10px] text-walnut mt-1 max-w-[180px] truncate">
                                  السبب: {ord.refund_reason}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-caramel-soft text-caramel font-bold text-[10.5px]">
                              قيد التجهيز
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 text-left pl-2">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setReprintOrder(ord)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-espresso text-oat text-[11px] font-bold hover:bg-espresso-light transition"
                            >
                              <Printer className="w-3 h-3 text-caramel" />
                              <span>طباعة</span>
                            </button>

                            {(ord.status === 'completed' || ord.status === 'paid') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRefundTarget(ord);
                                  setRefundAction('refunded');
                                  setRefundReason('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FCEFE9] text-[#B4533C] text-[11px] font-bold hover:bg-[#F7DDD3] transition"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>استرداد/إلغاء</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {/* REPRINT THERMAL RECEIPT MODAL */}
      <ThermalReceiptModal
        order={reprintOrder}
        onClose={() => setReprintOrder(null)}
        isReprint
      />

      {/* REFUND / CANCEL WITH REASON MODAL */}
      <AnimatePresence>
        {refundTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setRefundTarget(null)}
            className="fixed inset-0 z-50 bg-espresso/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[24px] bg-oat p-6 card-hairline shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-espresso">
                    توثيق استرداد أو إلغاء فاتورة
                  </h3>
                  <p className="text-xs font-num text-walnut mt-0.5">
                    {refundTarget.invoice_number} · {refundTarget.total.toFixed(2)} ج.م
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRefundTarget(null)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmRefund} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRefundAction('refunded')}
                    className={`py-2.5 rounded-xl text-xs font-bold card-hairline ${
                      refundAction === 'refunded'
                        ? 'bg-espresso text-oat'
                        : 'bg-white text-walnut'
                    }`}
                  >
                    استرداد (Refund)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefundAction('cancelled')}
                    className={`py-2.5 rounded-xl text-xs font-bold card-hairline ${
                      refundAction === 'cancelled'
                        ? 'bg-espresso text-oat'
                        : 'bg-white text-walnut'
                    }`}
                  >
                    إلغاء (Cancel)
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    سبب الاسترداد / الإلغاء (مطلوب لسجل الـ Z-Report) *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="مثال: خطأ في تسجيل الطلب، تغيير طلب العميل، أو طلب مكرر..."
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs text-espresso card-hairline resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={refundSubmitting}
                  className="w-full py-3 rounded-2xl bg-[#B4533C] hover:bg-[#9B432E] disabled:opacity-60 text-oat text-xs font-extrabold flex items-center justify-center gap-2 transition"
                >
                  {refundSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>تأكيد وتسجيل السبب</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
