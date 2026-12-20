import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Award,
  Check,
  Coffee,
  Flame,
  Gift,
  Heart,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Tag,
  X,
} from 'lucide-react';
import { extractApiError } from '../api/client';
import {
  fetchPublicCardPage,
  requestGoogleWalletPassUrl,
  togglePublicCardFavorite,
} from '../api/publicCard';
import {
  CoffeeInkStampIcon,
  GoogleWalletBadgeIcon,
  QafBrandMark,
} from '../components/BrandIcons';
import { useToast } from '../context/ToastContext';
import { MenuItem, PublicCardPayload } from '../types';

const MILK_OPTIONS = [
  { id: 'whole', label: 'حليب طازج كامل الدسم', extra: 0 },
  { id: 'oat', label: 'حليب شوفان باريستا (Oat)', extra: 25 },
  { id: 'almond', label: 'حليب لوز محمّص', extra: 25 },
  { id: 'skim', label: 'حليب خالي الدسم', extra: 0 },
];

const SUGAR_OPTIONS = [
  { id: 'none', label: 'بدون سكر' },
  { id: 'light', label: 'سكر خفيف' },
  { id: 'balanced', label: 'مضبوط (توصية الباريستا)' },
  { id: 'sweet', label: 'حلو زيادة' },
];

export const PublicCardPage: React.FC = () => {
  const { cardCode = '' } = useParams<{ cardCode: string }>();
  const { showToast } = useToast();

  const [data, setData] = useState<PublicCardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);

  // Interactive Menu state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [togglingFavId, setTogglingFavId] = useState<number | string | null>(null);

  // Customization Preview Drawer state
  const [previewItem, setPreviewItem] = useState<MenuItem | null>(null);
  const [selectedSizeIdx, setSelectedSizeIdx] = useState<number>(0);
  const [selectedMilk, setSelectedMilk] = useState<string>('whole');
  const [selectedSugar, setSelectedSugar] = useState<string>('balanced');
  const [extraShot, setExtraShot] = useState<boolean>(false);

  const loadCardData = useCallback(
    async (silent = false) => {
      if (!cardCode) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const payload = await fetchPublicCardPage(cardCode);
        setData(payload);
      } catch (err) {
        setError(
          extractApiError(err, 'لم نتمكن من العثور على بيانات كارت الولاء.')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cardCode]
  );

  useEffect(() => {
    loadCardData(false);
  }, [loadCardData]);

  const handleGoogleWalletClick = async () => {
    if (!data) return;
    if (data.card.google_wallet_url) {
      window.open(data.card.google_wallet_url, '_blank', 'noopener,noreferrer');
      return;
    }

    setWalletLoading(true);
    try {
      const saveUrl = await requestGoogleWalletPassUrl(data.card.card_code);
      if (saveUrl) {
        window.open(saveUrl, '_blank', 'noopener,noreferrer');
      } else {
        showToast(
          'رابط Google Wallet غير مفعّل بعد في إعدادات الخادم',
          undefined,
          'error'
        );
      }
    } catch (err) {
      showToast(
        extractApiError(err, 'تعذّر إنشاء بطاقة Google Wallet.'),
        undefined,
        'error'
      );
    } finally {
      setWalletLoading(false);
    }
  };

  const isItemFavorited = (itemId: number | string): boolean => {
    if (!data) return false;
    if (
      data.card.favorite_menu_item_id !== null &&
      data.card.favorite_menu_item_id !== undefined &&
      String(data.card.favorite_menu_item_id) === String(itemId)
    ) {
      return true;
    }
    return (data.card.favorite_item_ids || []).some(
      (id) => String(id) === String(itemId)
    );
  };

  const handleToggleFavorite = async (item: MenuItem) => {
    if (!data || togglingFavId !== null) return;

    const currentlyFav = isItemFavorited(item.id);
    const prevCard = data.card;

    // Optimistic UI update
    const nextFavIds = currentlyFav
      ? (prevCard.favorite_item_ids || []).filter(
          (id) => String(id) !== String(item.id)
        )
      : [...(prevCard.favorite_item_ids || []), item.id];

    setData({
      ...data,
      card: {
        ...prevCard,
        favorite_menu_item_id: currentlyFav
          ? nextFavIds[0] ?? null
          : item.id,
        favorite_item_ids: nextFavIds,
      },
    });
    setTogglingFavId(item.id);

    try {
      const res = await togglePublicCardFavorite(data.card.card_code, item.id);
      setData((current) => {
        if (!current) return current;
        return {
          ...current,
          card: {
            ...current.card,
            favorite_menu_item_id:
              res.favorite_menu_item_id !== undefined
                ? res.favorite_menu_item_id
                : current.card.favorite_menu_item_id,
            favorite_item_ids: Array.isArray(res.favorite_item_ids)
              ? res.favorite_item_ids
              : current.card.favorite_item_ids,
          },
        };
      });
      showToast(
        !currentlyFav
          ? 'تم حفظ مشروبك المفضل 🤍'
          : 'تمت الإزالة من المفضلة',
        !currentlyFav
          ? `حفظنا "${item.name}" عشان الباريستا يعرف ذوقك أول ما تنوّرنا.`
          : `أزلنا "${item.name}" من قائمتك المفضلة.`,
        !currentlyFav ? 'reward' : 'info'
      );
    } catch (err) {
      // Revert optimistic state on failure
      setData((current) => (current ? { ...current, card: prevCard } : current));
      showToast(
        extractApiError(err, 'تعذّر حفظ التفضيل على الخادم.'),
        undefined,
        'error'
      );
    } finally {
      setTogglingFavId(null);
    }
  };

  const openCustomizationPreview = (item: MenuItem) => {
    setPreviewItem(item);
    setSelectedSizeIdx(0);
    setSelectedMilk('whole');
    setSelectedSugar('balanced');
    setExtraShot(false);
  };

  const computePreviewPrice = (item: MenuItem): number => {
    const sizeDelta = item.sizes?.[selectedSizeIdx]?.price_delta || 0;
    const milkExtra = item.is_drink
      ? MILK_OPTIONS.find((m) => m.id === selectedMilk)?.extra || 0
      : 0;
    const shotExtra = item.is_drink && extraShot ? 25 : 0;
    return item.price + sizeDelta + milkExtra + shotExtra;
  };

  if (loading) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-oat flex flex-col items-center justify-center p-6 text-center"
      >
        <QafBrandMark className="w-12 h-12 mb-4" />
        <Loader2 className="w-6 h-6 animate-spin text-caramel mb-2" />
        <p className="text-sm font-bold text-espresso">
          جاري تحميل كارت الولاء والمنيو...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-oat flex flex-col items-center justify-center p-6 text-center"
      >
        <div className="max-w-sm w-full rounded-[24px] bg-white p-7 card-hairline shadow-card">
          <AlertCircle className="w-11 h-11 text-caramel mx-auto mb-3" />
          <h1 className="text-lg font-extrabold text-espresso">
            تعذّر فتح كارت الولاء
          </h1>
          <p className="text-xs text-walnut mt-1.5 leading-relaxed">
            {error || 'تأكد من صحة رابط الكارت أو تواصل مع الكافيه.'}
          </p>
          <button
            type="button"
            onClick={() => loadCardData(false)}
            className="mt-5 w-full py-3 rounded-2xl bg-espresso text-oat text-xs font-extrabold hover:bg-espresso-light transition"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  const { card, cafe, categories, menu_items, offers } = data;
  const stampsTarget = cafe.stamps_target || card.stamps_target || 10;
  const stamps = Math.min(card.stamps_count, stampsTarget);
  const remaining = Math.max(0, stampsTarget - stamps);
  const freeUnlocked = stamps >= stampsTarget || card.can_redeem;
  const progressPct = Math.min(100, Math.round((stamps / stampsTarget) * 100));

  const firstName = card.name.split(' ')[0] || card.name;
  const qrScanValue = `${window.location.origin}/card/${encodeURIComponent(card.card_code)}`;

  const activeOffers = offers.filter((o) => o.is_active);
  const activeCategories = categories.filter((c) => c.is_active !== false);
  const filteredMenu =
    selectedCategory === 'all'
      ? menu_items
      : menu_items.filter(
          (m) => String(m.category_id) === selectedCategory
        );

  const getProgressCopy = () => {
    if (freeUnlocked) {
      return `مبروك! مشروبك الـ ${stampsTarget + 1} المجاني جاهز للصرف الآن 🎉`;
    }
    if (remaining === 1) {
      return 'باقي لك مشروب واحد فقط على مشروبك المجاني!';
    }
    if (remaining === 2) {
      return 'باقي لك مشروبان فقط على مشروبك المجاني!';
    }
    return `باقي لك ${remaining} مشروبات على مشروبك المجاني!`;
  };

  return (
    <div dir="rtl" className="min-h-screen bg-oat text-espresso pb-14 overflow-x-hidden">
      <div className="mx-auto w-full max-w-[480px] px-4 pt-5 sm:pt-8">
        {/* 1. HEADER */}
        <header className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <QafBrandMark className="w-11 h-11 shrink-0" />
            <div className="min-w-0">
              <p className="text-base sm:text-lg font-extrabold text-espresso truncate">
                أهلاً يا {firstName} ☕
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-walnut">
                <MapPin className="w-3 h-3 text-caramel shrink-0" />
                <span className="truncate">
                  {cafe.branch_name ? `${cafe.name} · ${cafe.branch_name}` : cafe.name}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {card.tier && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-linen card-hairline text-[11px] font-bold text-espresso">
                <Award className="w-3.5 h-3.5 text-caramel" />
                {card.tier}
              </span>
            )}
            <button
              type="button"
              onClick={() => loadCardData(true)}
              title="تحديث رصيد الأختام"
              className="w-9 h-9 rounded-full bg-white card-hairline flex items-center justify-center text-walnut hover:text-espresso transition"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-caramel' : ''}`}
              />
            </button>
          </div>
        </header>

        {/* 2. HERO 10-STAMP + 11TH-FREE LOYALTY CARD */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          className="relative overflow-hidden rounded-[24px] bg-espresso text-oat shadow-wallet select-none"
        >
          <div
            className="pointer-events-none absolute -top-24 -left-20 h-64 w-64 rounded-full opacity-25 blur-3xl"
            style={{ background: 'radial-gradient(circle, #C06C3E 0%, transparent 70%)' }}
          />
          <div className="grain-overlay pointer-events-none absolute inset-0" />
          <div className="pointer-events-none absolute inset-[6px] rounded-[19px] border border-oat/[0.08]" />

          <div className="relative z-10 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-num font-bold uppercase tracking-widest text-caramel">
                  DIGITAL LOYALTY PASS
                </span>
                <h1 className="text-base sm:text-lg font-extrabold text-oat mt-0.5">
                  {cafe.name}
                </h1>
              </div>

              <div className="text-left">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-oat/[0.08] border border-oat/15">
                  <span className="text-xs font-bold text-caramel font-num tabular-nums">
                    {stamps}/{stampsTarget}
                  </span>
                  <span className="text-[11px] text-oat/80">أختام</span>
                </div>
                <p className="text-[10px] text-oat/45 font-num mt-1 tracking-wider">
                  {card.card_code}
                </p>
              </div>
            </div>

            {/* 10 Stamp Grid + 11th Free Finale */}
            <div className="mt-5 p-3.5 sm:p-4 rounded-2xl bg-espresso-deep/65 border border-oat/[0.09]">
              <div className="grid grid-cols-5 gap-2.5">
                {Array.from({ length: stampsTarget }).map((_, idx) => {
                  const isFilled = idx < stamps;
                  return (
                    <div
                      key={idx}
                      className="aspect-square flex items-center justify-center"
                    >
                      {isFilled ? (
                        <motion.div
                          initial={{ scale: 0.85, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{
                            delay: idx * 0.03,
                            type: 'spring',
                            stiffness: 360,
                            damping: 20,
                          }}
                          className="w-full h-full rounded-2xl bg-gradient-to-br from-caramel to-caramel-dark text-oat flex flex-col items-center justify-center shadow-md border border-oat/20"
                        >
                          <CoffeeInkStampIcon className="w-5 h-5 sm:w-6 sm:h-6 text-oat" />
                          <span className="text-[9px] font-bold font-num text-oat/85 mt-0.5">
                            {idx + 1}
                          </span>
                        </motion.div>
                      ) : (
                        <div className="w-full h-full rounded-2xl border border-dashed border-oat/25 bg-oat/[0.03] flex items-center justify-center text-oat/35">
                          <span className="text-xs font-semibold font-num">
                            {idx + 1}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 11th Free Finale Slot */}
              <div
                className={`mt-3 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 transition ${
                  freeUnlocked
                    ? 'bg-sage text-oat border border-oat/30 shadow-lg'
                    : 'bg-oat/[0.06] text-oat/80 border border-dashed border-caramel/45'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      freeUnlocked
                        ? 'bg-oat text-sage'
                        : 'bg-caramel/20 text-caramel border border-caramel/30'
                    }`}
                  >
                    <Gift className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-oat">
                        {cafe.reward_title || `المشروب الـ ${stampsTarget + 1} مجاناً`}
                      </span>
                      {freeUnlocked && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-oat text-sage">
                          <Sparkles className="w-3 h-3" />
                          جاهز للاستلام
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-oat/75 truncate mt-0.5">
                      {freeUnlocked
                        ? 'أظهر رمز الـ QR للباريستا لاستلام مشروبك المجاني'
                        : `اجمع ${stampsTarget} أختام واحصل على مشروبك القادم هدية`}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold font-num text-caramel">
                  #{stampsTarget + 1}
                </span>
              </div>
            </div>

            {/* Progress Indicator */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-oat/95">{getProgressCopy()}</span>
                <span className="text-[11px] text-caramel font-bold font-num tabular-nums">
                  {progressPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-oat/10 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ type: 'spring', stiffness: 140, damping: 22 }}
                  className={`h-full rounded-full ${
                    freeUnlocked ? 'bg-sage' : 'bg-caramel'
                  }`}
                />
              </div>
            </div>

            {/* Show QR CTA */}
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="mt-5 w-full py-3.5 px-4 rounded-2xl bg-oat hover:bg-linen text-espresso font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.99] transition"
            >
              <QrCode className="w-4 h-4 text-caramel" />
              <span>إظهار الـ QR للباريستا</span>
            </button>
          </div>
        </motion.section>

        {/* GOOGLE WALLET ACTION BUTTON */}
        {cafe.google_wallet_enabled !== false && (
          <div className="mt-3">
            <button
              type="button"
              disabled={walletLoading}
              onClick={handleGoogleWalletClick}
              className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-linen/70 text-espresso text-xs font-extrabold card-hairline shadow-card flex items-center justify-center gap-2.5 transition active:scale-[0.99]"
            >
              {walletLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-caramel" />
              ) : (
                <GoogleWalletBadgeIcon className="w-5 h-4 shrink-0" />
              )}
              <span>إضافة الكارت إلى Google Wallet</span>
            </button>
          </div>
        )}

        {/* 3. ACTIVE OFFERS SECTION */}
        {activeOffers.length > 0 && (
          <section id="offers" className="mt-6 scroll-mt-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <span className="text-[11px] font-bold text-caramel">
                  مزايا حاملي الكارت
                </span>
                <h2 className="text-base font-extrabold text-espresso">
                  العروض الفعّالة اليوم
                </h2>
              </div>
            </div>

            <div className="space-y-2.5">
              {activeOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="rounded-2xl bg-white p-4 card-hairline shadow-card"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    {offer.badge && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-caramel-soft text-caramel text-[10px] font-bold">
                        <Tag className="w-3 h-3" />
                        {offer.badge}
                      </span>
                    )}
                    {offer.valid_until && (
                      <span className="text-[10px] text-walnut">
                        {offer.valid_until}
                      </span>
                    )}
                  </div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-espresso">
                    {offer.title}
                  </h3>
                  {offer.description && (
                    <p className="text-xs text-walnut mt-1 leading-relaxed">
                      {offer.description}
                    </p>
                  )}
                  {offer.code && (
                    <div className="mt-2.5 inline-block px-2.5 py-1 rounded-lg bg-linen text-[11px] font-num font-bold text-espresso">
                      CODE: {offer.code}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. INTERACTIVE CAFÉ MENU */}
        <section className="mt-6">
          <div className="mb-3.5">
            <span className="text-[11px] font-bold text-caramel">
              المنيو التفاعلي
            </span>
            <h2 className="text-lg font-extrabold text-espresso">
              اكتشف مشروباتنا وحدّد مفضلتك ❤️
            </h2>
          </div>

          {/* Category Filter Pills */}
          {activeCategories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`relative shrink-0 px-4 py-2 rounded-full text-xs font-bold transition ${
                  selectedCategory === 'all'
                    ? 'text-oat'
                    : 'bg-white text-walnut hover:text-espresso card-hairline'
                }`}
              >
                {selectedCategory === 'all' && (
                  <motion.span
                    layoutId="publicMenuCatPill"
                    className="absolute inset-0 rounded-full bg-espresso"
                  />
                )}
                <span className="relative z-10">الكل</span>
              </button>

              {activeCategories.map((cat) => {
                const isActive = selectedCategory === String(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(String(cat.id))}
                    className={`relative shrink-0 px-4 py-2 rounded-full text-xs font-bold transition ${
                      isActive
                        ? 'text-oat'
                        : 'bg-white text-walnut hover:text-espresso card-hairline'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="publicMenuCatPill"
                        className="absolute inset-0 rounded-full bg-espresso"
                      />
                    )}
                    <span className="relative z-10">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Menu Items Cards */}
          {filteredMenu.length === 0 ? (
            <div className="mt-3 rounded-[22px] bg-white p-10 card-hairline text-center">
              <Coffee className="w-8 h-8 text-walnut/40 mx-auto mb-2" />
              <p className="text-xs font-bold text-walnut">
                لا توجد أصناف معروضة في هذا القسم حالياً.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-3.5">
              {filteredMenu.map((item) => {
                const isFav = isItemFavorited(item.id);
                return (
                  <motion.article
                    layout
                    key={item.id}
                    className={`rounded-[22px] bg-white p-3.5 card-hairline shadow-card ${
                      !item.is_available ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex gap-3.5">
                      <div className="relative w-28 h-28 rounded-2xl overflow-hidden bg-linen shrink-0 flex items-center justify-center">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Coffee className="w-8 h-8 text-caramel/75" />
                        )}
                        {!item.is_available ? (
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-espresso/90 text-oat text-[10px] font-bold">
                            نفد اليوم
                          </span>
                        ) : (
                          item.badge && (
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-oat/95 text-espresso text-[10px] font-bold shadow-sm">
                              {item.badge}
                            </span>
                          )
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-extrabold text-espresso truncate">
                              {item.name}
                            </h3>
                            {item.name_en && (
                              <p className="text-[10px] font-num text-walnut/80">
                                {item.name_en}
                              </p>
                            )}
                          </div>
                          <div className="text-left shrink-0">
                            <span className="text-sm sm:text-base font-extrabold text-espresso font-num tabular-nums">
                              {item.price}
                            </span>
                            <span className="text-[11px] font-bold text-walnut mr-1">
                              ج.م
                            </span>
                          </div>
                        </div>

                        {item.tasting_notes && (
                          <p className="mt-1 text-[11px] font-semibold text-caramel leading-snug">
                            {item.tasting_notes}
                          </p>
                        )}

                        {item.description && (
                          <p className="mt-1 text-[11px] text-walnut line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        )}

                        {item.calories !== null && item.calories !== undefined && (
                          <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-num font-semibold text-walnut">
                            <Flame className="w-3 h-3 text-caramel" />
                            {item.calories} kcal
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Persistent ❤️ Favorite Toggle + Customization Preview */}
                    <div className="mt-3 pt-2.5 border-t border-espresso/[0.06] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={togglingFavId === item.id}
                        onClick={() => handleToggleFavorite(item)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition active:scale-95 ${
                          isFav
                            ? 'bg-caramel-soft text-caramel border border-caramel/30'
                            : 'bg-linen/70 text-walnut hover:text-espresso'
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            isFav ? 'fill-caramel text-caramel' : ''
                          }`}
                        />
                        <span>{isFav ? 'مشروبي المفضل' : 'مفضلتي'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!item.is_available}
                        onClick={() => openCustomizationPreview(item)}
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                          item.is_available
                            ? 'bg-espresso text-oat hover:bg-espresso-light'
                            : 'bg-linen text-walnut/50 cursor-not-allowed'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-caramel" />
                        <span>
                          {item.is_available ? 'معاينة وتخصيص المشروب' : 'غير متوفر'}
                        </span>
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* BARISTA QR SCAN MODAL */}
      <AnimatePresence>
        {qrModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setQrModalOpen(false)}
            className="fixed inset-0 z-50 bg-espresso/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ y: 40, scale: 0.96, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[24px] bg-oat p-6 card-hairline shadow-2xl text-center"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="text-right">
                  <h3 className="text-sm font-extrabold text-espresso">
                    امسح الكود لدى الباريستا
                  </h3>
                  <p className="text-[11px] text-walnut">{card.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setQrModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-full bg-linen text-walnut text-[11px] font-medium mb-4">
                <Sun className="w-3.5 h-3.5 text-caramel" />
                <span>أظهر هذا الرمز لإضافة الختم أو استلام هديتك</span>
              </div>

              <div className="mx-auto w-fit p-4 rounded-3xl bg-white card-hairline shadow-inner">
                <QRCodeSVG
                  value={qrScanValue}
                  size={200}
                  bgColor="#FFFFFF"
                  fgColor="#2C1E16"
                  level="H"
                />
              </div>

              <p className="mt-3 text-sm font-num font-extrabold tracking-widest text-espresso">
                {card.card_code}
              </p>
              <p className="mt-1 text-xs font-bold text-caramel">
                {freeUnlocked
                  ? 'مستحق لمشروب مجاني الآن!'
                  : `الرصيد الحالي: ${stamps} / ${stampsTarget}`}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DRINK CUSTOMIZATION PREVIEW DRAWER */}
      <AnimatePresence>
        {previewItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewItem(null)}
            className="fixed inset-0 z-50 bg-espresso/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[24px] sm:rounded-[24px] bg-oat p-5 sm:p-6 max-h-[88vh] overflow-y-auto card-hairline shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold text-caramel">
                    معاينة تخصيص الطلب
                  </span>
                  <h3 className="text-xl font-extrabold text-espresso mt-0.5">
                    {previewItem.name}
                  </h3>
                  {previewItem.description && (
                    <p className="text-xs text-walnut mt-1 leading-relaxed">
                      {previewItem.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="w-9 h-9 rounded-full bg-linen text-walnut flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Sizes if provided by API */}
              {previewItem.sizes && previewItem.sizes.length > 0 && (
                <div className="mt-4">
                  <label className="block text-xs font-bold text-espresso mb-2">
                    الحجم
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {previewItem.sizes.map((sz, idx) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => setSelectedSizeIdx(idx)}
                        className={`p-3 rounded-xl text-xs font-bold card-hairline text-right ${
                          selectedSizeIdx === idx
                            ? 'bg-espresso text-oat'
                            : 'bg-white text-espresso'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>{sz.label}</span>
                          {sz.price_delta > 0 && (
                            <span className="font-num text-[11px] text-caramel">
                              +{sz.price_delta}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {previewItem.is_drink && (
                <>
                  <div className="mt-4">
                    <label className="block text-xs font-bold text-espresso mb-2">
                      نوع اللبن
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {MILK_OPTIONS.map((milk) => (
                        <button
                          key={milk.id}
                          type="button"
                          onClick={() => setSelectedMilk(milk.id)}
                          className={`p-2.5 rounded-xl text-xs font-semibold card-hairline flex items-center justify-between ${
                            selectedMilk === milk.id
                              ? 'bg-caramel-soft text-espresso border-caramel/40'
                              : 'bg-white text-walnut'
                          }`}
                        >
                          <span className="truncate">{milk.label}</span>
                          {milk.extra > 0 && (
                            <span className="text-[10px] font-num font-bold text-caramel">
                              +{milk.extra}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4">
                    <label className="block text-xs font-bold text-espresso mb-2">
                      مستوى السكر
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {SUGAR_OPTIONS.map((sugar) => (
                        <button
                          key={sugar.id}
                          type="button"
                          onClick={() => setSelectedSugar(sugar.id)}
                          className={`py-2.5 px-3 rounded-xl text-xs font-semibold card-hairline text-right ${
                            selectedSugar === sugar.id
                              ? 'bg-espresso text-oat'
                              : 'bg-white text-walnut'
                          }`}
                        >
                          {sugar.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => setExtraShot((v) => !v)}
                      className={`w-full p-3.5 rounded-2xl card-hairline flex items-center justify-between ${
                        extraShot
                          ? 'bg-sage-soft border-sage/40 text-espresso'
                          : 'bg-white text-espresso'
                      }`}
                    >
                      <span className="text-xs font-bold">
                        إضافة إكسترا شوت إسبريسو (+25 ج.م)
                      </span>
                      <div
                        className={`w-5 h-5 rounded-lg flex items-center justify-center ${
                          extraShot ? 'bg-sage text-oat' : 'border border-walnut/30'
                        }`}
                      >
                        {extraShot && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  </div>
                </>
              )}

              <div className="mt-5 p-4 rounded-2xl bg-espresso text-oat flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-oat/70 block">
                    الإجمالي التقديري عند الطلب
                  </span>
                  <span className="text-lg font-extrabold font-num">
                    {computePreviewPrice(previewItem)} ج.م
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewItem(null);
                    setQrModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-caramel hover:bg-caramel-dark text-oat text-xs font-extrabold transition"
                >
                  إظهار الـ QR للباريستا
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
