import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  Edit3,
  Loader2,
  Plus,
  Save,
  Send,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  createAdminOffer,
  deleteAdminOffer,
  fetchAdminOffers,
  fetchCafeSettings,
  ManualPushResponse,
  sendAdminManualPush,
  updateAdminOffer,
  updateCafeSettings,
} from '../../api/admin';
import { extractApiError } from '../../api/client';
import { InlineAlertBanner } from '../../components/InlineAlertBanner';
import { IPhoneLockScreenPreview } from '../../components/IPhoneLockScreenPreview';
import { useToast } from '../../context/ToastContext';
import { CafeOffer, CafeSettings } from '../../types';
import {
  buildClientPreviewPayload,
  CAFE_NOTIFICATION_TEMPLATES,
  CafeNotificationTemplateKey,
  interpolateTemplate,
} from '../../utils/notificationTemplates';

export const AdminSettingsPage: React.FC = () => {
  const { showToast } = useToast();

  const [settings, setSettings] = useState<CafeSettings | null>(null);
  const [offers, setOffers] = useState<CafeOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Offer modal state
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<CafeOffer | null>(null);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerDesc, setOfferDesc] = useState('');
  const [offerBadge, setOfferBadge] = useState('');
  const [offerCode, setOfferCode] = useState('');
  const [offerValidUntil, setOfferValidUntil] = useState('');
  const [offerActive, setOfferActive] = useState(true);
  const [savingOffer, setSavingOffer] = useState(false);

  // Broadcast Push Notification Modal + Live iPhone Lock Screen Preview
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'inactive'>('all');
  const [broadcastInactiveDays, setBroadcastInactiveDays] = useState(14);
  const [broadcastTemplate, setBroadcastTemplate] =
    useState<CafeNotificationTemplateKey>('general_offer');
  const [broadcastOfferTitle, setBroadcastOfferTitle] =
    useState('لاتيه فستق بالهيل');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastImage, setBroadcastImage] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<ManualPushResponse | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, offersList] = await Promise.all([
        fetchCafeSettings(),
        fetchAdminOffers(),
      ]);
      setSettings(cfg);
      setOffers(offersList);
    } catch (err) {
      setError(extractApiError(err, 'تعذّر تحميل إعدادات الكافيه والعروض.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    setSavingSettings(true);
    try {
      const updated = await updateCafeSettings(settings);
      setSettings(updated);
      showToast(
        'تم حفظ إعدادات الكافيه ☕',
        'انطبقت التعديلات فوراً على بطاقات العملاء ونظام الأختام.',
        'success'
      );
    } catch (err) {
      showToast(
        'تعذّر حفظ الإعدادات',
        extractApiError(err, 'جرّب الحفظ مرة تانية بعد لحظات.'),
        'error'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const openCreateOffer = () => {
    setEditingOffer(null);
    setOfferTitle('');
    setOfferDesc('');
    setOfferBadge('عرض اليوم');
    setOfferCode('');
    setOfferValidUntil('');
    setOfferActive(true);
    setOfferModalOpen(true);
  };

  const openEditOffer = (offer: CafeOffer) => {
    setEditingOffer(offer);
    setOfferTitle(offer.title);
    setOfferDesc(offer.description || '');
    setOfferBadge(offer.badge || '');
    setOfferCode(offer.code || '');
    setOfferValidUntil(offer.valid_until || '');
    setOfferActive(offer.is_active);
    setOfferModalOpen(true);
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim()) return;

    setSavingOffer(true);
    try {
      if (editingOffer) {
        const updated = await updateAdminOffer(editingOffer.id, {
          title: offerTitle.trim(),
          description: offerDesc.trim() || null,
          badge: offerBadge.trim() || null,
          code: offerCode.trim() || null,
          valid_until: offerValidUntil.trim() || null,
          is_active: offerActive,
        });
        setOffers((prev) =>
          prev.map((o) => (o.id === editingOffer.id ? updated : o))
        );
        showToast('تم تحديث العرض ✨', updated.title, 'success');
      } else {
        const created = await createAdminOffer({
          title: offerTitle.trim(),
          description: offerDesc.trim() || undefined,
          badge: offerBadge.trim() || undefined,
          code: offerCode.trim() || undefined,
          valid_until: offerValidUntil.trim() || undefined,
          is_active: offerActive,
        });
        setOffers((prev) => [created, ...prev]);
        showToast('تم إضافة العرض الجديد ✨', created.title, 'success');
      }
      setOfferModalOpen(false);
    } catch (err) {
      showToast('تعذّر حفظ العرض', extractApiError(err), 'error');
    } finally {
      setSavingOffer(false);
    }
  };

  const handleToggleOfferActive = async (offer: CafeOffer) => {
    try {
      const updated = await updateAdminOffer(offer.id, {
        is_active: !offer.is_active,
      });
      setOffers((prev) => prev.map((o) => (o.id === offer.id ? updated : o)));
      showToast(
        updated.is_active ? 'العرض ظاهر لضيوفك الآن ✨' : 'تم إيقاف العرض مؤقتاً',
        updated.title,
        updated.is_active ? 'success' : 'info'
      );
    } catch (err) {
      showToast('تعذّر تحديث حالة العرض', extractApiError(err), 'error');
    }
  };

  const handleDeleteOffer = async (offer: CafeOffer) => {
    if (!window.confirm(`حذف العرض "${offer.title}"؟`)) return;
    try {
      await deleteAdminOffer(offer.id);
      setOffers((prev) => prev.filter((o) => o.id !== offer.id));
      showToast('تم حذف العرض', offer.title, 'info');
    } catch (err) {
      showToast('تعذّر حذف العرض', extractApiError(err), 'error');
    }
  };

  // Broadcast preview computation
  const renderedBroadcast = interpolateTemplate(broadcastTemplate, {
    remaining: 2,
    favoriteDrink: 'سبانيش لاتيه بارد',
    discount: 25,
    offerTitle: broadcastOfferTitle,
  });

  const broadcastPreview = buildClientPreviewPayload({
    templateKey: broadcastTemplate,
    title: broadcastTitle.trim() || renderedBroadcast.title,
    body: broadcastBody.trim() || renderedBroadcast.body,
    cardCode: 'QAF-1001',
    cafeName: settings?.cafe_name,
    image: broadcastImage.trim() || null,
    offerSection:
      broadcastTemplate === 'general_offer' || broadcastTemplate === 'win_back',
  });

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingBroadcast(true);
    setBroadcastResult(null);
    try {
      const finalTitle = broadcastTitle.trim() || renderedBroadcast.title;
      const finalBody = broadcastBody.trim() || renderedBroadcast.body;
      const res = await sendAdminManualPush({
        target: broadcastTarget,
        inactive_days: broadcastTarget === 'inactive' ? broadcastInactiveDays : undefined,
        title: finalTitle,
        body: finalBody,
        image: broadcastImage.trim() || null,
      });
      setBroadcastResult(res);
      const d = res.delivery;
      showToast(
        d.sent > 0 ? 'وصل إشعارك لحاملي الكارت ✨' : 'تم حفظ البث (لا توجد أجهزة مشتركة)',
        `تم التسليم لـ ${d.sent} جهاز (Android: ${d.by_platform.android.sent} · iPhone: ${d.by_platform.ios.sent} · Desktop: ${d.by_platform.desktop.sent})`,
        d.sent > 0 ? 'reward' : 'info'
      );
    } catch (err) {
      showToast(
        'تعذّر إرسال البث',
        extractApiError(err, 'جرّب الإرسال مرة تانية.'),
        'error'
      );
    } finally {
      setSendingBroadcast(false);
    }
  };

  if (loading && !settings) {
    return (
      <div className="py-16 flex flex-col items-center justify-center text-walnut">
        <Loader2 className="w-6 h-6 animate-spin text-caramel mb-2" />
        <span className="text-xs font-bold">جاري تحميل الإعدادات والعروض...</span>
      </div>
    );
  }

  if (error && !settings) {
    return (
      <InlineAlertBanner
        tone="error"
        title="تعذّر تحميل الإعدادات"
        message={error}
        action={
          <button
            type="button"
            onClick={loadAll}
            className="px-4 py-2 rounded-xl bg-espresso text-oat text-xs font-bold"
          >
            إعادة المحاولة
          </button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Broadcast Banner CTA */}
      <div className="rounded-[24px] bg-espresso text-oat p-5 sm:p-6 shadow-wallet relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="grain-overlay pointer-events-none absolute inset-0" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-caramel/25 text-caramel text-[11px] font-bold">
            <Sparkles className="w-3 h-3" />
            قوالب إشعارات شاشة القفل (Apple & Google Wallet + Web Push)
          </span>
          <h2 className="text-lg font-extrabold text-oat mt-1.5">
            بث إشعار دافئ لجميع حاملي الكارت ومعاينة شاشة القفل
          </h2>
          <p className="text-xs text-oat/75 mt-0.5">
            عاين شكل الإشعار على شاشة قفل الآيفون بالصورة والرابط المباشر قبل الإرسال.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setBroadcastOpen(true)}
          className="relative z-10 shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-caramel hover:bg-caramel-dark text-oat text-xs font-extrabold transition shadow-md"
        >
          <BellRing className="w-4 h-4" />
          <span>فتح نافذة البث والمعاينة</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT / PRIMARY: CAFÉ, 10+1 RULE, INACTIVITY & GOOGLE WALLET SETTINGS */}
        {settings && (
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-7 rounded-[24px] bg-white p-5 sm:p-6 card-hairline shadow-card space-y-5"
          >
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-caramel">
                <Sliders className="w-3.5 h-3.5" />
                إعدادات النظام والولاء
              </span>
              <h2 className="text-lg font-extrabold text-espresso mt-0.5">
                قواعد الأختام (10+1)، الغياب، و Google Wallet
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-espresso mb-1">
                  اسم الكافيه
                </label>
                <input
                  type="text"
                  value={settings.cafe_name}
                  onChange={(e) =>
                    setSettings({ ...settings, cafe_name: e.target.value })
                  }
                  className="w-full rounded-xl bg-oat px-3.5 py-2.5 text-xs font-semibold text-espresso card-hairline"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-espresso mb-1">
                  الفرع / العنوان
                </label>
                <input
                  type="text"
                  value={settings.branch_name || ''}
                  onChange={(e) =>
                    setSettings({ ...settings, branch_name: e.target.value })
                  }
                  className="w-full rounded-xl bg-oat px-3.5 py-2.5 text-xs font-semibold text-espresso card-hairline"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-espresso mb-1">
                  عدد الأختام المطلوبة للمكافأة (مثلاً 10 = المشروب الـ 11 مجاناً)
                </label>
                <input
                  type="number"
                  min={3}
                  max={20}
                  value={settings.stamps_target}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      stamps_target: Number(e.target.value) || 10,
                    })
                  }
                  className="w-full rounded-xl bg-oat px-3.5 py-2.5 text-xs font-num font-bold text-espresso card-hairline"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-espresso mb-1">
                  أيام الغياب لتفعيل استرجاع العميل (Inactivity Days)
                </label>
                <input
                  type="number"
                  min={3}
                  max={90}
                  value={settings.inactivity_days}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      inactivity_days: Number(e.target.value) || 14,
                    })
                  }
                  className="w-full rounded-xl bg-oat px-3.5 py-2.5 text-xs font-num font-bold text-espresso card-hairline"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-espresso mb-1">
                عنوان المكافأة في كارت العميل
              </label>
              <input
                type="text"
                value={settings.reward_title}
                onChange={(e) =>
                  setSettings({ ...settings, reward_title: e.target.value })
                }
                className="w-full rounded-xl bg-oat px-3.5 py-2.5 text-xs font-semibold text-espresso card-hairline"
              />
            </div>

            {/* Toggleable Tax Configuration */}
            <div className="p-4 rounded-2xl bg-oat/90 card-hairline space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-extrabold text-espresso block">
                    تفعيل الضريبة على الفواتير (VAT)
                  </span>
                  <span className="text-[11px] text-walnut">
                    عند الإيقاف، تكون الضريبة 0 ج.م ولا يظهر سطر الضريبة في الفاتورة أو سلة العميل.
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.tax_enabled}
                  onClick={() =>
                    setSettings({
                      ...settings,
                      tax_enabled: !settings.tax_enabled,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    settings.tax_enabled ? 'bg-sage' : 'bg-espresso/20'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      settings.tax_enabled ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {settings.tax_enabled && (
                <div className="pt-1">
                  <label className="block text-[11px] font-bold text-walnut mb-1">
                    نسبة الضريبة (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    dir="ltr"
                    value={settings.tax_rate}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        tax_rate: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full sm:w-40 rounded-xl bg-white px-3.5 py-2 text-xs font-num font-bold text-espresso card-hairline text-left"
                  />
                </div>
              )}
            </div>

            {/* Google Wallet Configuration Section */}
            <div className="p-4 rounded-2xl bg-linen/70 card-hairline space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-sage" />
                  <span className="text-xs font-extrabold text-espresso">
                    إعدادات ربط Google Wallet Passes API
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-espresso cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.google_wallet_enabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        google_wallet_enabled: e.target.checked,
                      })
                    }
                    className="rounded accent-sage"
                  />
                  <span>مفعّل</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-walnut mb-1">
                    Issuer ID
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={settings.google_wallet_issuer_id || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        google_wallet_issuer_id: e.target.value,
                      })
                    }
                    placeholder="3388000000022..."
                    className="w-full rounded-xl bg-white px-3 py-2 text-xs font-num text-espresso card-hairline text-left"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-walnut mb-1">
                    Loyalty Class ID
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={settings.google_wallet_class_id || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        google_wallet_class_id: e.target.value,
                      })
                    }
                    placeholder="qaf_loyalty_tier_1"
                    className="w-full rounded-xl bg-white px-3 py-2 text-xs font-num text-espresso card-hairline text-left"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full py-3.5 rounded-2xl bg-espresso hover:bg-espresso-light disabled:opacity-60 text-oat text-xs font-extrabold flex items-center justify-center gap-2 transition shadow-sm"
            >
              {savingSettings ? (
                <Loader2 className="w-4 h-4 animate-spin text-caramel" />
              ) : (
                <Save className="w-4 h-4 text-caramel" />
              )}
              <span>حفظ إعدادات الكافيه</span>
            </button>
          </form>
        )}

        {/* RIGHT: ACTIVE OFFERS MANAGER */}
        <div className="lg:col-span-5 rounded-[24px] bg-white p-5 sm:p-6 card-hairline shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-sage">
                <Tag className="w-3.5 h-3.5" />
                العروض الترويجية
              </span>
              <h3 className="text-lg font-extrabold text-espresso mt-0.5">
                عروض صفحة كارت العميل
              </h3>
            </div>

            <button
              type="button"
              onClick={openCreateOffer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-espresso text-oat text-xs font-bold hover:bg-espresso-light transition"
            >
              <Plus className="w-3.5 h-3.5 text-caramel" />
              <span>عرض جديد</span>
            </button>
          </div>

          {offers.length === 0 ? (
            <div className="py-12 text-center bg-oat/60 rounded-2xl">
              <p className="text-xs font-bold text-walnut">
                لا توجد عروض مسجّلة حالياً
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {offers.map((offer) => (
                <div
                  key={offer.id}
                  className={`p-4 rounded-2xl card-hairline transition ${
                    offer.is_active ? 'bg-oat/60' : 'bg-linen/50 opacity-70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {offer.badge && (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-caramel-soft text-caramel text-[10px] font-bold mb-1">
                          {offer.badge}
                        </span>
                      )}
                      <h4 className="text-xs font-extrabold text-espresso">
                        {offer.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleOfferActive(offer)}
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        offer.is_active
                          ? 'bg-sage-soft text-sage'
                          : 'bg-linen text-walnut'
                      }`}
                    >
                      {offer.is_active ? 'نشط' : 'متوقف'}
                    </button>
                  </div>

                  {offer.description && (
                    <p className="text-[11px] text-walnut mt-1 leading-relaxed">
                      {offer.description}
                    </p>
                  )}

                  <div className="mt-3 pt-2.5 border-t border-espresso/[0.06] flex items-center justify-between">
                    <span className="text-[10px] font-num font-bold text-walnut">
                      {offer.code ? `CODE: ${offer.code}` : offer.valid_until || ''}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditOffer(offer)}
                        className="p-1.5 rounded-lg bg-white text-espresso card-hairline"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOffer(offer)}
                        className="p-1.5 rounded-lg bg-white text-[#B4533C] card-hairline"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BROADCAST MODAL WITH LIVE IPHONE LOCK SCREEN PREVIEW */}
      <AnimatePresence>
        {broadcastOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setBroadcastOpen(false)}
            className="fixed inset-0 z-50 bg-espresso/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl rounded-t-[24px] sm:rounded-[24px] bg-oat p-5 sm:p-6 max-h-[90vh] overflow-y-auto card-hairline shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <span className="text-[11px] font-bold text-caramel">
                    بث إشعار فوري لجميع المحافظ (Web Push · Apple · Google)
                  </span>
                  <h3 className="text-lg font-extrabold text-espresso">
                    معاينة وإرسال إشعار شاشة القفل
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBroadcastOpen(false)}
                  className="w-9 h-9 rounded-full bg-linen text-walnut hover:text-espresso flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <form
                  onSubmit={handleSendBroadcast}
                  className="lg:col-span-6 space-y-3.5"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBroadcastTarget('all')}
                      className={`py-2 px-3 rounded-xl text-xs font-extrabold transition ${
                        broadcastTarget === 'all'
                          ? 'bg-espresso text-oat'
                          : 'bg-white text-walnut card-hairline'
                      }`}
                    >
                      كل المشتركين
                    </button>
                    <button
                      type="button"
                      onClick={() => setBroadcastTarget('inactive')}
                      className={`py-2 px-3 rounded-xl text-xs font-extrabold transition ${
                        broadcastTarget === 'inactive'
                          ? 'bg-espresso text-oat'
                          : 'bg-white text-walnut card-hairline'
                      }`}
                    >
                      الغائبين (+{broadcastInactiveDays} يوم)
                    </button>
                  </div>

                  {broadcastTarget === 'inactive' && (
                    <div>
                      <label className="block text-xs font-bold text-espresso mb-1">
                        عدد أيام الغياب
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={broadcastInactiveDays}
                        onChange={(e) =>
                          setBroadcastInactiveDays(Math.max(1, Number(e.target.value) || 14))
                        }
                        className="w-full rounded-xl bg-white px-3.5 py-2 text-xs font-num font-bold text-espresso card-hairline"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1.5">
                      اختر القالب الدافئ
                    </label>
                    <select
                      value={broadcastTemplate}
                      onChange={(e) => {
                        setBroadcastTemplate(
                          e.target.value as CafeNotificationTemplateKey
                        );
                        setBroadcastTitle('');
                        setBroadcastBody('');
                      }}
                      className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-espresso card-hairline"
                    >
                      {Object.values(CAFE_NOTIFICATION_TEMPLATES).map((tpl) => (
                        <option key={tpl.key} value={tpl.key}>
                          {tpl.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {broadcastTemplate === 'general_offer' && (
                    <div>
                      <label className="block text-xs font-bold text-espresso mb-1">
                        اسم العرض أو المشروب الجديد ({'{offerTitle}'})
                      </label>
                      <input
                        type="text"
                        value={broadcastOfferTitle}
                        onChange={(e) => setBroadcastOfferTitle(e.target.value)}
                        className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-espresso card-hairline"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      عنوان الإشعار (اختياري للتعديل)
                    </label>
                    <input
                      type="text"
                      value={broadcastTitle}
                      onChange={(e) => setBroadcastTitle(e.target.value)}
                      placeholder={renderedBroadcast.title}
                      className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-espresso card-hairline"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      نص الإشعار (أقل من 90 حرفاً لشاشة القفل)
                    </label>
                    <textarea
                      rows={2}
                      value={broadcastBody}
                      onChange={(e) => setBroadcastBody(e.target.value)}
                      placeholder={renderedBroadcast.body}
                      className="w-full rounded-xl bg-white px-3.5 py-2 text-xs text-espresso card-hairline resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      رابط صورة للعرض (اختياري)
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={broadcastImage}
                      onChange={(e) => setBroadcastImage(e.target.value)}
                      placeholder="https://images.unsplash.com/photo-1572442388796-11668a67e53d?w=400"
                      className="w-full rounded-xl bg-white px-3.5 py-2 text-xs font-num text-espresso card-hairline text-left"
                    />
                  </div>

                  {broadcastResult && (
                    <div className="rounded-xl bg-white p-3 card-hairline text-[11px] space-y-1.5">
                      <div className="flex items-center justify-between font-bold text-espresso">
                        <span>تقرير التسليم ({broadcastResult.customers_matched} عميل):</span>
                        <span className="font-num text-sage">
                          وصل {broadcastResult.delivery.sent} · فشل {broadcastResult.delivery.failed}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 text-center font-num text-[10px]">
                        <div className="rounded-lg bg-oat py-1">
                          <span className="text-walnut block">Android</span>
                          <span className="font-extrabold text-espresso">
                            {broadcastResult.delivery.by_platform.android.sent}
                          </span>
                        </div>
                        <div className="rounded-lg bg-oat py-1">
                          <span className="text-walnut block">iPhone</span>
                          <span className="font-extrabold text-espresso">
                            {broadcastResult.delivery.by_platform.ios.sent}
                          </span>
                        </div>
                        <div className="rounded-lg bg-oat py-1">
                          <span className="text-walnut block">Desktop</span>
                          <span className="font-extrabold text-espresso">
                            {broadcastResult.delivery.by_platform.desktop.sent}
                          </span>
                        </div>
                        <div className="rounded-lg bg-oat py-1">
                          <span className="text-walnut block">حُذف</span>
                          <span className="font-extrabold text-caramel">
                            {broadcastResult.delivery.expired_cleaned}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={sendingBroadcast}
                    className="w-full py-3.5 rounded-2xl bg-espresso hover:bg-espresso-light disabled:opacity-60 text-oat text-xs font-extrabold flex items-center justify-center gap-2 transition shadow-sm"
                  >
                    {sendingBroadcast ? (
                      <Loader2 className="w-4 h-4 animate-spin text-caramel" />
                    ) : (
                      <Send className="w-4 h-4 text-caramel" />
                    )}
                    <span>
                      {broadcastTarget === 'inactive'
                        ? `إرسال للعملاء الغائبين (+${broadcastInactiveDays} يوم)`
                        : 'إرسال الإشعار لجميع المشتركين (Android + iPhone)'}
                    </span>
                  </button>
                </form>

                <div className="lg:col-span-6">
                  <IPhoneLockScreenPreview preview={broadcastPreview} />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* OFFER CREATE / EDIT MODAL */}
      <AnimatePresence>
        {offerModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOfferModalOpen(false)}
            className="fixed inset-0 z-50 bg-espresso/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[24px] bg-oat p-6 card-hairline shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-extrabold text-espresso">
                  {editingOffer ? 'تعديل العرض' : 'إضافة عرض جديد'}
                </h3>
                <button
                  type="button"
                  onClick={() => setOfferModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveOffer} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    عنوان العرض *
                  </label>
                  <input
                    type="text"
                    required
                    value={offerTitle}
                    onChange={(e) => setOfferTitle(e.target.value)}
                    placeholder="خصم 20% على أي كيك مع قهوتك اليوم"
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-espresso card-hairline"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    تفاصيل العرض
                  </label>
                  <textarea
                    rows={2}
                    value={offerDesc}
                    onChange={(e) => setOfferDesc(e.target.value)}
                    className="w-full rounded-xl bg-white px-3.5 py-2 text-xs text-espresso card-hairline resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      شارة العرض
                    </label>
                    <input
                      type="text"
                      value={offerBadge}
                      onChange={(e) => setOfferBadge(e.target.value)}
                      placeholder="عرض اليوم"
                      className="w-full rounded-xl bg-white px-3 py-2 text-xs text-espresso card-hairline"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      كود العرض (اختياري)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={offerCode}
                      onChange={(e) => setOfferCode(e.target.value)}
                      placeholder="SWEET20"
                      className="w-full rounded-xl bg-white px-3 py-2 text-xs font-num text-espresso card-hairline text-left"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    صلاحية العرض (اختياري)
                  </label>
                  <input
                    type="text"
                    value={offerValidUntil}
                    onChange={(e) => setOfferValidUntil(e.target.value)}
                    placeholder="حتى الساعة 6 مساءً"
                    className="w-full rounded-xl bg-white px-3.5 py-2 text-xs text-espresso card-hairline"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-espresso cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offerActive}
                    onChange={(e) => setOfferActive(e.target.checked)}
                    className="rounded accent-sage"
                  />
                  <span>تفعيل العرض فوراً</span>
                </label>

                <button
                  type="submit"
                  disabled={savingOffer}
                  className="w-full py-3 rounded-2xl bg-espresso text-oat text-xs font-extrabold flex items-center justify-center gap-2"
                >
                  {savingOffer && (
                    <Loader2 className="w-4 h-4 animate-spin text-caramel" />
                  )}
                  <span>حفظ العرض</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
