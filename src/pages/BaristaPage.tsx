import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Gift,
  Heart,
  Keyboard,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  addBaristaStamp,
  extractCardCodeFromQr,
  fetchBaristaCard,
  redeemBaristaFreeDrink,
} from '../api/barista';
import { extractApiError } from '../api/client';
import { CoffeeInkStampIcon, QafBrandMark } from '../components/BrandIcons';
import { InlineAlertBanner } from '../components/InlineAlertBanner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CustomerCard } from '../types';

const QR_READER_ELEMENT_ID = 'barista-html5-qr-reader';

export const BaristaPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [loadingCard, setLoadingCard] = useState(false);
  const [actionLoading, setActionLoading] = useState<'stamp' | 'redeem' | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [customer, setCustomer] = useState<CustomerCard | null>(null);
  const [justStampedSlot, setJustStampedSlot] = useState<number | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scanningLockRef = useRef<boolean>(false);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore cleanup errors
      }
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const loadCustomerByCode = useCallback(
    async (rawInput: string) => {
      const code = extractCardCodeFromQr(rawInput);
      if (!code) return;

      setLoadingCard(true);
      setLookupError(null);
      setJustStampedSlot(null);

      try {
        const card = await fetchBaristaCard(code);
        setCustomer(card);
        setManualCode(card.card_code);
        await stopCamera();
      } catch (err) {
        setLookupError(extractApiError(err, `لم يتم العثور على الكارت (${code}).`));
      } finally {
        setLoadingCard(false);
        scanningLockRef.current = false;
      }
    },
    [stopCamera]
  );

  const startCamera = async () => {
    setCameraError(null);
    setLookupError(null);
    setCameraActive(true);

    // Allow container div to mount before starting Html5Qrcode
    window.setTimeout(async () => {
      try {
        const qr = new Html5Qrcode(QR_READER_ELEMENT_ID);
        scannerRef.current = qr;
        await qr.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 220, height: 220 },
          },
          (decodedText) => {
            if (scanningLockRef.current) return;
            scanningLockRef.current = true;
            loadCustomerByCode(decodedText);
          },
          () => {
            // Frame without QR - ignore
          }
        );
      } catch {
        setCameraActive(false);
        setCameraError(
          'تعذّر تشغيل الكاميرا (تأكد من منح صلاحية الكاميرا للمتصفح أو استخدم الإدخال اليدوي أدناه).'
        );
      }
    }, 80);
  };

  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    loadCustomerByCode(manualCode);
  };

  const stampsTarget = customer?.stamps_target || 10;
  const isAtMaxStamps =
    customer !== null &&
    (customer.stamps_count >= stampsTarget || customer.can_redeem);

  const handleAddStamp = async () => {
    if (!customer || isAtMaxStamps) return;
    setActionLoading('stamp');
    try {
      const updated = await addBaristaStamp(customer.card_code);
      setCustomer(updated);
      setJustStampedSlot(Math.max(0, updated.stamps_count - 1));

      const target = updated.stamps_target || 10;
      const remaining = Math.max(0, target - updated.stamps_count);

      if (updated.stamps_count >= target || updated.can_redeem) {
        showToast(
          'مبروك! مشروبك الجاي علينا 🤍',
          `كملت الـ ${target} أختام لـ ${updated.name} والمشروب المجاني جاهز للصرف.`,
          'reward'
        );
      } else if (remaining === 1) {
        showToast(
          'باقي خطوة واحدة ✨',
          `كأس واحد كمان ومشروب ${updated.name} الجاي علينا هدية!`,
          'reward'
        );
      } else {
        const remainingCopy =
          remaining === 2
            ? `باقي لـ ${updated.name} مشروبين على مشروبه المجاني!`
            : `باقي لـ ${updated.name} ${remaining} مشروبات على مشروبه المجاني!`;
        showToast('تمت إضافة الختم ☕', remainingCopy, 'success');
      }
    } catch (err) {
      showToast(
        'تعذّرت إضافة الختم',
        extractApiError(err, 'جرّب المسح مرة تانية بعد لحظات.'),
        'error'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleRedeemFree = async () => {
    if (!customer || !isAtMaxStamps) return;
    setActionLoading('redeem');
    try {
      const updated = await redeemBaristaFreeDrink(customer.card_code);
      setCustomer(updated);
      setJustStampedSlot(null);
      showToast(
        'بالهنا والشفا ☕',
        `تم صرف المشروب المجاني لـ ${updated.name} وبدأنا كارت جديد.`,
        'reward'
      );
    } catch (err) {
      showToast(
        'تعذّر صرف المشروب المجاني',
        extractApiError(err, 'حاول مرة تانية بعد لحظات.'),
        'error'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleResetScan = () => {
    setCustomer(null);
    setManualCode('');
    setLookupError(null);
    setJustStampedSlot(null);
  };

  const handleLogout = async () => {
    await stopCamera();
    await logout();
    navigate('/login', { replace: true });
  };

  const lastFiveTransactions = (customer?.transactions || []).slice(0, 5);

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-espresso-deep text-oat pb-12 relative overflow-x-hidden"
    >
      <div className="grain-overlay pointer-events-none fixed inset-0" />

      <div className="relative z-10 mx-auto w-full max-w-xl px-4 pt-5 sm:pt-7">
        {/* TOP HEADER */}
        <header className="flex items-center justify-between gap-3 pb-4 border-b border-oat/10">
          <div className="flex items-center gap-3 min-w-0">
            <QafBrandMark light className="w-11 h-11 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sage/25 text-[#9CC5A6] text-[10px] font-bold border border-sage/40">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#9CC5A6] animate-pulse" />
                  نقطة مسح الباريستا
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-extrabold text-oat truncate mt-0.5">
                {user?.name || 'الباريستا'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user?.role === 'owner' && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-espresso text-oat text-xs font-bold dark-hairline hover:bg-espresso-light transition"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-caramel" />
                <span>لوحة المالك</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-oat/10 hover:bg-oat/15 text-oat text-xs font-bold transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </header>

        {/* SCANNER + MANUAL FALLBACK SECTION */}
        {!customer && (
          <div className="mt-5 space-y-4">
            <div className="rounded-[24px] bg-espresso p-5 sm:p-6 dark-hairline shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-extrabold text-oat">
                    مسح QR كارت العميل
                  </h2>
                  <p className="text-xs text-oat/60 mt-0.5">
                    امسح كود الكارت بالكاميرا أو أدخل كود الكارت يدوياً
                  </p>
                </div>

                {cameraActive ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-oat/10 text-oat text-xs font-bold hover:bg-oat/20 transition"
                  >
                    <CameraOff className="w-3.5 h-3.5 text-caramel" />
                    <span>إيقاف الكاميرا</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-caramel text-oat text-xs font-extrabold hover:bg-caramel-dark transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>تشغيل الكاميرا</span>
                  </button>
                )}
              </div>

              {/* Camera Viewport */}
              {cameraActive ? (
                <div className="rounded-2xl overflow-hidden bg-espresso-deep border border-caramel/40 min-h-[260px] flex items-center justify-center">
                  <div id={QR_READER_ELEMENT_ID} className="w-full" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  className="w-full py-10 px-4 rounded-2xl bg-espresso-deep/80 border border-dashed border-oat/20 hover:border-caramel/60 flex flex-col items-center justify-center gap-2.5 transition"
                >
                  <div className="w-14 h-14 rounded-2xl bg-caramel/20 text-caramel flex items-center justify-center">
                    <Camera className="w-7 h-7" />
                  </div>
                  <span className="text-sm font-extrabold text-oat">
                    اضغط لفتح كاميرا مسح الـ QR
                  </span>
                  <span className="text-[11px] text-oat/55">
                    يدعم قراءة رابط الكارت الكامل أو كود الكارت مباشرة
                  </span>
                </button>
              )}

              {cameraError && (
                <InlineAlertBanner
                  darkSurface
                  tone="error"
                  title="الكاميرا غير متاحة حالياً"
                  message={cameraError}
                  className="mt-3"
                />
              )}

              {/* Manual card_code Input Fallback */}
              <form onSubmit={handleManualLookup} className="mt-5 pt-5 border-t border-oat/10">
                <label className="flex items-center gap-1.5 text-xs font-bold text-oat/80 mb-2">
                  <Keyboard className="w-3.5 h-3.5 text-caramel" />
                  <span>إدخال كود الكارت يدوياً (card_code)</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="QAF-XXXX"
                    className="flex-1 rounded-xl bg-espresso-deep px-4 py-3 text-sm font-num font-bold text-oat dark-hairline focus:outline-none focus:ring-2 focus:ring-caramel text-left uppercase"
                  />
                  <button
                    type="submit"
                    disabled={loadingCard || !manualCode.trim()}
                    className="shrink-0 px-5 py-3 rounded-xl bg-caramel hover:bg-caramel-dark disabled:opacity-50 text-oat text-xs font-extrabold flex items-center gap-1.5 transition"
                  >
                    {loadingCard ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    <span>بحث</span>
                  </button>
                </div>
              </form>

              {lookupError && (
                <InlineAlertBanner
                  darkSurface
                  tone="error"
                  title="لم نجد هذا الكارت"
                  message={lookupError}
                  className="mt-3"
                />
              )}
            </div>
          </div>
        )}

        {/* SCANNED CUSTOMER PROFILE, STAMPS, ACTIONS & LAST 5 TRANSACTIONS */}
        <AnimatePresence mode="wait">
          {customer && (
            <motion.div
              key={customer.card_code}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className="mt-5 rounded-[24px] bg-espresso p-5 sm:p-6 dark-hairline shadow-2xl space-y-5"
            >
              {/* Customer Header */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9CC5A6]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      كارت عميل موثّق
                    </span>
                    <span className="text-[11px] font-num text-oat/55 bg-oat/10 px-2 py-0.5 rounded-md">
                      {customer.card_code}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold text-oat mt-1">
                    {customer.name}
                  </h2>
                  <p className="text-xs text-oat/65 font-num mt-0.5">
                    {customer.phone}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetScan}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-oat/10 hover:bg-oat/15 text-xs font-bold text-oat transition"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-caramel" />
                  <span>مسح عميل آخر</span>
                </button>
              </div>

              {/* 10/10 Max Stamp Alert */}
              {isAtMaxStamps && (
                <InlineAlertBanner
                  darkSurface
                  tone="reward"
                  title="مبروك! المشروب الجاي علينا 🤍"
                  message={`اكتملت الـ ${stampsTarget} أختام. اضغط على "صرف المشروب المجاني" أدناه لبدء كارت جديد.`}
                />
              )}

              {/* Stamp Grid */}
              <div className="p-4 rounded-2xl bg-espresso-deep/85 dark-hairline">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-oat/80">
                    رصيد الأختام الحالي
                  </span>
                  <span
                    className={`text-2xl font-extrabold font-num tabular-nums ${
                      isAtMaxStamps ? 'text-[#9CC5A6]' : 'text-caramel'
                    }`}
                  >
                    {customer.stamps_count} / {stampsTarget}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {Array.from({ length: stampsTarget }).map((_, idx) => {
                    const filled = idx < customer.stamps_count;
                    const animateNow = justStampedSlot === idx;
                    return (
                      <div
                        key={idx}
                        className="relative h-12 rounded-xl flex items-center justify-center"
                      >
                        {filled ? (
                          <motion.div
                            initial={
                              animateNow
                                ? { scale: 1.75, rotate: -14, opacity: 0 }
                                : false
                            }
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            transition={{
                              type: 'spring',
                              stiffness: 420,
                              damping: 18,
                            }}
                            className="w-full h-full rounded-xl bg-caramel text-oat flex items-center justify-center gap-1 border border-oat/20 shadow-sm"
                          >
                            <CoffeeInkStampIcon className="w-4 h-4" />
                            <span className="text-[11px] font-bold font-num">
                              {idx + 1}
                            </span>
                          </motion.div>
                        ) : (
                          <div className="w-full h-full rounded-xl border border-dashed border-oat/20 bg-oat/[0.03] flex items-center justify-center text-xs font-num text-oat/35">
                            {idx + 1}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Favorite Drink Strip */}
              <div className="p-3.5 rounded-2xl bg-oat/[0.06] dark-hairline flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-caramel/20 text-caramel flex items-center justify-center shrink-0">
                  <Heart className="w-4 h-4 fill-caramel" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-oat/60 block">
                    المشروب المفضل للعميل
                  </span>
                  <p className="text-sm font-bold text-oat truncate">
                    {customer.favorite_drink_name || 'لم يحدد مشروباً مفضلاً بعد'}
                  </p>
                </div>
              </div>

              {/* HUGE ACTION BUTTONS (+1 Stamp & Redeem 11th Free) */}
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={isAtMaxStamps || actionLoading !== null}
                  onClick={handleAddStamp}
                  className={`w-full py-4 px-5 rounded-2xl font-extrabold text-base flex items-center justify-center gap-2.5 transition shadow-lg ${
                    isAtMaxStamps
                      ? 'bg-oat/10 text-oat/35 cursor-not-allowed dark-hairline'
                      : 'bg-caramel hover:bg-caramel-dark text-oat active:scale-[0.99]'
                  }`}
                >
                  {actionLoading === 'stamp' ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Plus className="w-5 h-5" />
                  )}
                  <span>
                    {isAtMaxStamps
                      ? `مكتمل (${stampsTarget}/${stampsTarget}) — اصرف المكافأة أولاً`
                      : '+1 إضافة ختم (مشروب جديد)'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isAtMaxStamps || actionLoading !== null}
                  onClick={handleRedeemFree}
                  className={`w-full py-4 px-5 rounded-2xl font-extrabold text-base flex items-center justify-center gap-2.5 transition ${
                    isAtMaxStamps
                      ? 'bg-sage hover:bg-sage-dark text-oat shadow-lg ring-2 ring-[#9CC5A6]/40 active:scale-[0.99]'
                      : 'bg-espresso-deep/70 text-oat/35 cursor-not-allowed border border-oat/10'
                  }`}
                >
                  {actionLoading === 'redeem' ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Gift className="w-5 h-5" />
                  )}
                  <span>
                    صرف المشروب الـ {stampsTarget + 1} المجاني (Redeem Free)
                  </span>
                </button>
              </div>

              {/* Last 5 Transactions */}
              <div className="pt-4 border-t border-oat/10">
                <div className="flex items-center gap-1.5 text-xs font-bold text-oat/75 mb-3">
                  <Clock className="w-3.5 h-3.5 text-caramel" />
                  <span>آخر 5 حركات على الكارت</span>
                </div>

                {lastFiveTransactions.length === 0 ? (
                  <p className="text-xs text-oat/45 py-3 text-center bg-espresso-deep/50 rounded-xl">
                    لا توجد حركات مسجلة سابقة لهذا الكارت.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {lastFiveTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="px-3.5 py-2.5 rounded-xl bg-espresso-deep/70 dark-hairline flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              tx.type === 'redeem'
                                ? 'bg-sage/30 text-[#A9D6B4]'
                                : 'bg-caramel/25 text-caramel'
                            }`}
                          >
                            {tx.type === 'redeem' ? 'استبدال مجاني' : '+1 ختم'}
                          </span>
                          {tx.performed_by && (
                            <span className="text-oat/60 text-[11px]">
                              بواسطة {tx.performed_by}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-num text-oat/55">
                          {tx.created_at}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
