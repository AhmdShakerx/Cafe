import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Banknote,
  BellRing,
  CheckCircle2,
  Clock,
  Coffee,
  CreditCard,
  Gift,
  Image as ImageIcon,
  Loader2,
  Receipt,
  RefreshCw,
  Smartphone,
  Volume2,
  VolumeX,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { extractApiError, resolveMediaUrl } from '../api/client';
import {
  checkoutBaristaQueuedOrder,
  updateBaristaOrderStatus,
} from '../api/pos';
import { useToast } from '../context/ToastContext';
import { PosOrder, PosPaymentMethod } from '../types';
import { InlineAlertBanner } from './InlineAlertBanner';
import { PAYMENT_LABELS } from './ThermalReceiptModal';

/** Synthesize a gentle, warm specialty-coffeehouse 2-note bell chime (no external audio file needed) */
export function playSoftIncomingChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq: number, startOffset: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur);
    };

    playNote(587.33, 0, 0.28); // D5
    playNote(880.0, 0.14, 0.42); // A5
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

interface BaristaIncomingQueueProps {
  orders: PosOrder[];
  loading: boolean;
  error: string | null;
  lastSyncedAt: string | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRefresh: () => void;
  onOrderUpdated: (order: PosOrder) => void;
  onOrderRemoved: (orderId: number | string) => void;
  onOrderCheckedOut: (order: PosOrder) => void;
}

const PAY_OPTIONS: {
  id: PosPaymentMethod;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'instapay', label: 'InstaPay', icon: Smartphone },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
];

export const BaristaIncomingQueue: React.FC<BaristaIncomingQueueProps> = ({
  orders,
  loading,
  error,
  lastSyncedAt,
  soundEnabled,
  onToggleSound,
  onRefresh,
  onOrderUpdated,
  onOrderRemoved,
  onOrderCheckedOut,
}) => {
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState<number | string | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<PosOrder | null>(null);
  const [checkoutPayMethod, setCheckoutPayMethod] =
    useState<PosPaymentMethod>('cash');
  const [checkingOut, setCheckingOut] = useState(false);
  const [proofLightboxUrl, setProofLightboxUrl] = useState<string | null>(null);

  const handleTransition = async (
    order: PosOrder,
    nextStatus: 'preparing' | 'ready' | 'cancelled'
  ) => {
    let reason: string | undefined;
    if (nextStatus === 'cancelled') {
      const prompted = window.prompt('اكتب سبب إلغاء الطلب:');
      if (!prompted || !prompted.trim()) return;
      reason = prompted.trim();
    }

    setBusyId(order.id);
    try {
      const { order: updated } = await updateBaristaOrderStatus(order.id, {
        status: nextStatus,
        reason,
      });

      if (nextStatus === 'cancelled') {
        onOrderRemoved(order.id);
        showToast('تم إلغاء الطلب', `${order.order_number} · ${reason}`, 'info');
      } else {
        onOrderUpdated(updated);
        if (nextStatus === 'ready') {
          showToast(
            'طلبك جاهز ☕ (تم إشعار العميل)',
            `وصل تنبيه "مشروبك مستنيك على البار الآن" لـ ${order.customer_name}.`,
            'reward'
          );
        } else {
          showToast(
            'بدأت تحضير الطلب ☕',
            `طلب ${order.customer_name} (${order.order_number}) قيد التحضير الآن.`,
            'success'
          );
        }
      }
    } catch (err) {
      showToast('تعذّر تحديث حالة الطلب', extractApiError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCheckout = async () => {
    if (!checkoutTarget) return;
    setCheckingOut(true);
    try {
      const { order: paidOrder } = await checkoutBaristaQueuedOrder(
        checkoutTarget.id,
        { payment_method: checkoutPayMethod }
      );
      onOrderRemoved(checkoutTarget.id);
      setCheckoutTarget(null);
      onOrderCheckedOut(paidOrder);
      showToast(
        paidOrder.free_reward_applied
          ? 'بالهنا والشفا ☕ (صُرفت الهدية)'
          : 'تم التحصيل وإضافة الختم ☕',
        `فاتورة ${paidOrder.invoice_number} · ${paidOrder.total.toFixed(2)} ج.م`,
        paidOrder.free_reward_applied ? 'reward' : 'success'
      );
    } catch (err) {
      showToast('تعذّر إتمام التحصيل', extractApiError(err), 'error');
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <section className="rounded-[24px] bg-white p-4 sm:p-6 card-hairline shadow-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-espresso/[0.07]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-caramel-soft text-caramel shrink-0">
            <BellRing className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-espresso">
              طلبات الكلاينت الواردة ({orders.length})
            </h2>
            <p className="text-xs text-walnut">
              تحديث تلقائي كل 6 ثوانٍ
              {lastSyncedAt ? (
                <span className="mr-2 font-num font-bold text-espresso">
                  · آخر تحديث: {lastSyncedAt}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold card-hairline transition ${
              soundEnabled
                ? 'bg-sage-soft text-sage'
                : 'bg-oat text-walnut'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>{soundEnabled ? 'جرس التنبيه مفعّل' : 'صامت'}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-oat text-espresso text-xs font-bold card-hairline hover:bg-linen transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {error && (
        <InlineAlertBanner
          tone="error"
          title="تعذّر مزامنة الطلبات الواردة"
          message={error}
          className="mt-4"
          action={
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-xl bg-espresso text-oat text-xs font-bold"
            >
              إعادة المحاولة
            </button>
          }
        />
      )}

      {loading && orders.length === 0 ? (
        <div className="py-16 flex flex-col items-center justify-center text-walnut">
          <Loader2 className="w-6 h-6 animate-spin text-caramel mb-2" />
          <span className="text-xs font-bold">جاري فحص الطلبات الواردة...</span>
        </div>
      ) : orders.length === 0 ? (
        <div className="py-16 text-center">
          <Coffee className="w-10 h-10 text-walnut/35 mx-auto mb-2.5" />
          <p className="text-sm font-extrabold text-espresso">
            لا توجد طلبات واردة في الطابور حالياً ☕
          </p>
          <p className="text-xs text-walnut mt-1">
            أي طلب يرسله العميل من صفحته (`/card/cardCode`) سيظهر هنا فوراً مع صوت تنبيه لطيف.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <AnimatePresence mode="popLayout">
            {orders.map((ord) => {
              const isBusy = busyId === ord.id;
              const isDineIn =
                ord.order_type === 'hall' ||
                ord.order_type === 'dine_in' ||
                ord.order_type === 'table';

              return (
                <motion.article
                  layout
                  key={ord.id}
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className={`rounded-[22px] p-4 card-hairline flex flex-col justify-between gap-3 transition ${
                    ord.status === 'ready'
                      ? 'bg-[#EEF4EF]/80 border-[#4A6B53]/30'
                      : ord.status === 'preparing'
                      ? 'bg-[#FDF6E9]/80 border-[#C06C3E]/30'
                      : 'bg-oat/85'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top Meta */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-num font-extrabold text-sm text-espresso">
                            {ord.order_number || ord.invoice_number}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              ord.status === 'ready'
                                ? 'bg-sage text-oat'
                                : ord.status === 'preparing'
                                ? 'bg-caramel text-oat'
                                : 'bg-espresso text-oat'
                            }`}
                          >
                            {ord.status === 'ready'
                              ? 'الطلب جاهز ✨'
                              : ord.status === 'preparing'
                              ? 'قيد التحضير ☕'
                              : 'طلب جديد'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white text-espresso text-[10px] font-bold card-hairline">
                            {isDineIn ? 'صالة' : 'تيك أواي'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-caramel-soft text-caramel text-[10px] font-bold">
                            {PAYMENT_LABELS[ord.payment_method] || ord.payment_method}
                          </span>
                        </div>

                        <p className="text-xs font-extrabold text-espresso mt-1.5 truncate">
                          {ord.customer_name || 'عميل'} ·{' '}
                          <span className="font-num text-walnut">{ord.card_code}</span>
                        </p>
                      </div>

                      <span className="font-num font-extrabold text-base text-caramel shrink-0">
                        {ord.total.toFixed(2)} ج.م
                      </span>
                    </div>

                    {/* Free Reward Applied Badge */}
                    {ord.free_reward_applied && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sage text-oat text-[10.5px] font-extrabold">
                        <Gift className="w-3.5 h-3.5" />
                        <span>Free Reward Applied · مشروب الولاء المجاني</span>
                      </div>
                    )}

                    {/* Online Payment Screenshot Preview */}
                    {ord.payment_proof_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setProofLightboxUrl(resolveMediaUrl(ord.payment_proof_url))
                        }
                        className="w-full rounded-xl bg-white p-2 card-hairline hover:bg-linen/60 transition flex items-center gap-2.5 text-right"
                      >
                        <img
                          src={resolveMediaUrl(ord.payment_proof_url) || ''}
                          alt="سكرين شوت التحويل"
                          className="w-11 h-11 rounded-lg object-cover shrink-0 border border-espresso/10"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-sage">
                            <ImageIcon className="w-3.5 h-3.5" />
                            مرفق سكرين شوت التحويل
                          </span>
                          <span className="block text-[10px] text-walnut">
                            اضغط لعرض الإيصال بالحجم الكامل للتأكيد
                          </span>
                        </div>
                      </button>
                    )}

                    {/* Pickup / Table Note */}
                    {ord.client_pickup_note && (
                      <div className="rounded-xl bg-white/90 px-3 py-2 text-[11px] font-semibold text-espresso card-hairline flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-caramel shrink-0" />
                        <span>{ord.client_pickup_note}</span>
                      </div>
                    )}

                    {/* Items & Modifiers */}
                    <div className="space-y-1.5 border-t border-espresso/[0.07] pt-2.5 text-xs">
                      {ord.items.map((it) => {
                        const mods = [
                          it.modifiers?.size,
                          it.modifiers?.milk,
                          it.modifiers?.sugar,
                          it.modifiers?.extra_shot ? 'إكسترا شوت' : null,
                          it.modifiers?.notes,
                        ].filter(Boolean);
                        return (
                          <div key={it.id}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-espresso">
                                {it.quantity}× {it.name}
                              </span>
                              {it.is_free_reward ? (
                                <span className="text-[10px] font-num font-extrabold text-sage">
                                  0.00 EGP
                                </span>
                              ) : (
                                <span className="text-[11px] font-num font-bold text-walnut">
                                  {it.line_total.toFixed(2)} ج.م
                                </span>
                              )}
                            </div>
                            {mods.length > 0 && (
                              <p className="text-[10.5px] text-walnut pr-2 mt-0.5">
                                {mods.join(' · ')}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* One-Tap Workflow Buttons */}
                  <div className="pt-3 border-t border-espresso/[0.07] space-y-2">
                    <div className="flex items-center gap-1.5">
                      {ord.status === 'pending_barista' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTransition(ord, 'preparing')}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-espresso hover:bg-espresso-light text-oat text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Coffee className="w-3.5 h-3.5 text-caramel" />
                          )}
                          <span>بدء التحضير</span>
                        </button>
                      )}

                      {ord.status === 'preparing' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTransition(ord, 'ready')}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-sage hover:bg-sage-dark text-oat text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>الطلب جاهز</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleTransition(ord, 'cancelled')}
                        title="إلغاء الطلب"
                        className="p-2.5 rounded-xl bg-[#FCEFE9] text-[#B4533C] hover:bg-[#F7DDD3] transition shrink-0"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setCheckoutTarget(ord);
                        setCheckoutPayMethod(ord.payment_method || 'cash');
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-caramel hover:bg-caramel-dark text-oat text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>تحصيل وإصدار الفاتورة</span>
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* PAYMENT & CHECKOUT MODAL FOR INCOMING ORDER */}
      <AnimatePresence>
        {checkoutTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCheckoutTarget(null)}
            className="fixed inset-0 z-50 bg-espresso/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[24px] bg-oat p-5 sm:p-6 card-hairline shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold text-caramel">
                    تحصيل وإغلاق الطلب
                  </span>
                  <h3 className="text-base font-extrabold text-espresso">
                    {checkoutTarget.order_number} · {checkoutTarget.customer_name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckoutTarget(null)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl bg-white p-3.5 card-hairline flex items-center justify-between">
                <span className="text-xs font-bold text-walnut">
                  المبلغ المطلوب تحصيله
                </span>
                <span className="text-lg font-extrabold font-num text-espresso">
                  {checkoutTarget.total.toFixed(2)} ج.م
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-espresso mb-2">
                  اختر طريقة الدفع
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PAY_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = checkoutPayMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCheckoutPayMethod(opt.id)}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold font-num flex items-center justify-center gap-1.5 card-hairline transition ${
                          active
                            ? 'bg-espresso text-oat'
                            : 'bg-white text-walnut hover:text-espresso'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            active ? 'text-caramel' : 'text-walnut'
                          }`}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={checkingOut}
                onClick={handleConfirmCheckout}
                className="w-full py-3.5 rounded-2xl bg-caramel hover:bg-caramel-dark disabled:opacity-60 text-oat text-xs font-extrabold flex items-center justify-center gap-2 shadow-md transition"
              >
                {checkingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Receipt className="w-4 h-4" />
                )}
                <span>تأكيد الدفع وطباعة الفاتورة</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* PAYMENT SCREENSHOT LIGHTBOX MODAL */}
      <AnimatePresence>
        {proofLightboxUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setProofLightboxUrl(null)}
            className="fixed inset-0 z-[60] bg-espresso/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-md w-full rounded-[24px] bg-oat p-4 card-hairline shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold text-espresso">
                  إيصال التحويل الأونلاين (سكرين شوت العميل)
                </span>
                <button
                  type="button"
                  onClick={() => setProofLightboxUrl(null)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut hover:text-espresso flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-2xl overflow-hidden bg-white card-hairline max-h-[72vh] flex items-center justify-center">
                <img
                  src={proofLightboxUrl}
                  alt="إيصال التحويل"
                  className="max-h-[70vh] w-auto object-contain"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
