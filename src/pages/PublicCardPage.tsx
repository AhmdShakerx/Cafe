import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Award,
  Banknote,
  Check,
  Clock,
  Coffee,
  Copy,
  Flame,
  Gift,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { extractApiError } from '../api/client';
import {
  createPublicCardOrder,
  fetchPublicCardActiveOrders,
  fetchPublicCardPage,
  requestGoogleWalletPassUrl,
  togglePublicCardFavorite,
} from '../api/publicCard';
import {
  CoffeeInkStampIcon,
  GoogleWalletBadgeIcon,
  QafBrandMark,
} from '../components/BrandIcons';
import { PushNotificationCard } from '../components/PushNotificationCard';
import { useToast } from '../context/ToastContext';
import { MenuItem, PosOrder, PosOrderItemModifiers, PublicCardPayload } from '../types';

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

interface ClientCartLine {
  key: string;
  item: MenuItem;
  quantity: number;
  modifiers: PosOrderItemModifiers;
  unitPriceEstimate: number;
}

export const PublicCardPage: React.FC = () => {
  const { cardCode = '' } = useParams<{ cardCode: string }>();
  const { showToast } = useToast();

  const [data, setData] = useState<PublicCardPayload | null>(null);
  const [activeOrders, setActiveOrders] = useState<PosOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);

  // Interactive Menu state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [togglingFavId, setTogglingFavId] = useState<number | string | null>(null);

  // Customization Drawer state
  const [previewItem, setPreviewItem] = useState<MenuItem | null>(null);
  const [selectedSizeIdx, setSelectedSizeIdx] = useState<number>(0);
  const [selectedMilk, setSelectedMilk] = useState<string>('whole');
  const [selectedSugar, setSelectedSugar] = useState<string>('balanced');
  const [extraShot, setExtraShot] = useState<boolean>(false);
  const [itemNotes, setItemNotes] = useState<string>('');

  // Client Self-Order Cart & Submit Drawer
  const [cart, setCart] = useState<ClientCartLine[]>([]);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [orderType, setOrderType] = useState<'takeaway' | 'hall'>('takeaway');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'instapay' | 'wallet'>('cash');
  const [paymentScreenshot, setPaymentScreenshot] = useState<File | null>(null);
  const [paymentPreviewUrl, setPaymentPreviewUrl] = useState<string | null>(null);
  const [pickupNote, setPickupNote] = useState('');
  const [redeemFree, setRedeemFree] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [activeOrderNumber, setActiveOrderNumber] = useState<string | null>(null);

  const loadActiveOrders = useCallback(async () => {
    if (!cardCode) return;
    try {
      const list = await fetchPublicCardActiveOrders(cardCode);
      setActiveOrders(list);
    } catch {
      // silent background poll
    }
  }, [cardCode]);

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
        const [payload, activeList] = await Promise.all([
          fetchPublicCardPage(cardCode),
          fetchPublicCardActiveOrders(cardCode).catch(() => []),
        ]);
        setData(payload);
        setActiveOrders(activeList);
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
    if (!cardCode) return;
    const cleanCode = cardCode.trim();
    try {
      window.localStorage.setItem('qaf_last_card_code', cleanCode);
    } catch {
      // ignore storage restrictions
    }

    // Point iOS/Android PWA manifest to this exact customer card so "Add to Home Screen"
    // always opens `/card/{cardCode}` instead of `/login`.
    const dynamicManifestHref = `/api/manifest?card=${encodeURIComponent(cleanCode)}`;
    let link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'manifest';
      document.head.appendChild(link);
    }
    link.href = dynamicManifestHref;

    return () => {
      const current = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
      if (current) {
        current.href = '/manifest.webmanifest';
      }
    };
  }, [cardCode]);

  useEffect(() => {
    loadCardData(false);
  }, [loadCardData]);

  // Live poll active orders every 7s so status updates automatically from Barista Queue
  useEffect(() => {
    if (!cardCode || (activeOrders.length === 0 && !activeOrderNumber)) return;
    const id = window.setInterval(() => {
      loadActiveOrders();
    }, 7000);
    return () => window.clearInterval(id);
  }, [cardCode, activeOrders.length, activeOrderNumber, loadActiveOrders]);

  const handleGoogleWalletClick = async () => {
    if (!data) return;
    if (data.card.google_wallet_url) {
      window.location.href = data.card.google_wallet_url;
      return;
    }

    setWalletLoading(true);
    try {
      const res = await requestGoogleWalletPassUrl(data.card.card_code);
      if (res.configured && res.save_url) {
        window.location.href = res.save_url;
      } else {
        showToast(
          'بطاقة Google Wallet غير متاحة مؤقتاً',
          res.message ||
            'يمكنك استخدام رمز الـ QR المباشر على الكارت لدى الباريستا.',
          'info'
        );
      }
    } catch (err) {
      showToast(
        'تعذّر تجهيز بطاقة Google Wallet',
        extractApiError(err, 'جرّب مرة أخرى بعد لحظات أو استخدم رمز الـ QR.'),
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

    const nextFavIds = currentlyFav
      ? (prevCard.favorite_item_ids || []).filter(
          (id) => String(id) !== String(item.id)
        )
      : [...(prevCard.favorite_item_ids || []), item.id];

    setData({
      ...data,
      card: {
        ...prevCard,
        favorite_menu_item_id: currentlyFav ? nextFavIds[0] ?? null : item.id,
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
        !currentlyFav ? 'تم حفظ مشروبك المفضل 🤍' : 'تمت الإزالة من المفضلة',
        !currentlyFav
          ? `حفظنا "${item.name}" عشان الباريستا يعرف ذوقك أول ما تنوّرنا.`
          : `أزلنا "${item.name}" من قائمتك المفضلة.`,
        !currentlyFav ? 'reward' : 'info'
      );
    } catch (err) {
      setData((current) => (current ? { ...current, card: prevCard } : current));
      showToast(
        'تعذّر حفظ التفضيل',
        extractApiError(err, 'جرّب مرة أخرى بعد لحظات.'),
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
    setItemNotes('');
  };

  const computePreviewPrice = (item: MenuItem): number => {
    const sizeDelta = item.sizes?.[selectedSizeIdx]?.price_delta || 0;
    const milkExtra = item.is_drink
      ? MILK_OPTIONS.find((m) => m.id === selectedMilk)?.extra || 0
      : 0;
    const shotExtra = item.is_drink && extraShot ? 25 : 0;
    return item.price + sizeDelta + milkExtra + shotExtra;
  };

  const handleAddPreviewToCart = () => {
    if (!previewItem) return;
    const sizeObj = previewItem.sizes?.[selectedSizeIdx];
    const milkObj = MILK_OPTIONS.find((m) => m.id === selectedMilk);
    const sugarObj = SUGAR_OPTIONS.find((s) => s.id === selectedSugar);

    const modifiers: PosOrderItemModifiers = {
      size: sizeObj?.label || null,
      milk: previewItem.is_drink ? milkObj?.label || null : null,
      sugar: previewItem.is_drink ? sugarObj?.label || null : null,
      extra_shot: previewItem.is_drink ? extraShot : false,
      notes: itemNotes.trim() || null,
    };

    const key = JSON.stringify([previewItem.id, modifiers]);
    const unitPriceEstimate = computePreviewPrice(previewItem);

    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) =>
          l.key === key ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...prev, { key, item: previewItem, quantity: 1, modifiers, unitPriceEstimate }];
    });

    showToast(
      `أضفنا "${previewItem.name}" لطلبك ☕`,
      'أكمل اختيارك أو أرسل الطلب مباشرة للباريستا.',
      'success'
    );
    setPreviewItem(null);
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    );
  };

  const handleScreenshotChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPaymentScreenshot(file);
    setPaymentPreviewUrl(URL.createObjectURL(file));
  };

  const handleCopyTransferAccount = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast('تم نسخ بيانات التحويل ☕', value, 'success');
    } catch {
      showToast('تعذّر النسخ التلقائي', value, 'info');
    }
  };

  const handleSubmitClientOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || cart.length === 0) return;

    const isOnline = paymentMethod === 'instapay' || paymentMethod === 'wallet';
    if (isOnline && !paymentScreenshot) {
      showToast(
        'مطلوب سكرين شوت التحويل 📸',
        'يرجى إرفاق صورة إيصال التحويل لإتمام الطلب أونلاين.',
        'error'
      );
      return;
    }

    setSubmittingOrder(true);
    try {
      const created = await createPublicCardOrder(data.card.card_code, {
        items: cart.map((l) => ({
          menu_item_id: l.item.id,
          quantity: l.quantity,
          modifiers_json: l.modifiers,
        })),
        order_type: orderType,
        payment_method: paymentMethod,
        payment_screenshot: isOnline ? paymentScreenshot : null,
        redeem_free_reward: redeemFree,
        notes: pickupNote.trim() || null,
      });

      const orderNo = created.order_number || created.invoice_number;
      setCart([]);
      setPickupNote('');
      setRedeemFree(false);
      setPaymentMethod('cash');
      setPaymentScreenshot(null);
      setPaymentPreviewUrl(null);
      setCartDrawerOpen(false);
      setActiveOrderNumber(orderNo);
      setActiveOrders((prev) => [
        created,
        ...prev.filter((o) => String(o.id) !== String(created.id)),
      ]);

      // Immediately re-sync active orders from server
      loadActiveOrders();

      showToast(
        `تم إرسال طلبك للباريستا (${orderNo}) ☕`,
        isOnline
          ? 'تم إرفاق إيصال التحويل للباريستا للمراجعة والبدء في التحضير.'
          : 'تابع حالة التحضير مباشرة أسفل كارت الولاء.',
        'success'
      );
    } catch (err) {
      showToast(
        'تعذّر إرسال الطلب للباريستا',
        extractApiError(err, 'يرجى التحقق من الاتصال والمحاولة مرة أخرى.'),
        'error'
      );
    } finally {
      setSubmittingOrder(false);
    }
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
      : menu_items.filter((m) => String(m.category_id) === selectedCategory);

  const totalCartItems = cart.reduce((sum, l) => sum + l.quantity, 0);
  const totalCartEstimate = cart.reduce(
    (sum, l) => sum + l.unitPriceEstimate * l.quantity,
    0
  );

  const getProgressCopy = () => {
    if (freeUnlocked) {
      return `مبروك! مشروبك الـ ${stampsTarget + 1} المجاني جاهز للصرف الآن 🎉`;
    }
    if (remaining === 1) {
      return 'باقي لك مشروب واحد فقط على مشروبك المجاني!';
    }
    if (remaining === 2) {
      return 'باقي لك مشروبين فقط على مشروبك المجاني!';
    }
    return `باقي لك ${remaining} مشروبات على مشروبك المجاني!`;
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-oat text-espresso pb-28 overflow-x-hidden"
    >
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
              title="تحديث رصيد الأختام والطلبات"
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
                        ? 'أظهر رمز الـ QR أو اطلب من المنيو وفعّل هديتك المجانية'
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
              <span>
                {walletLoading
                  ? 'جاري تجهيز بطاقة Google Wallet...'
                  : 'إضافة الكارت إلى Google Wallet'}
              </span>
            </button>
          </div>
        )}

        {/* WEB PUSH NOTIFICATIONS (ANDROID + IPHONE PWA) */}
        <PushNotificationCard cardCode={card.card_code} />

        {/* COMPACT WARM ESPRESSO LIVE ORDER TRACKER BANNER (right under Loyalty Card) */}
        <AnimatePresence>
          {activeOrders.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3.5 space-y-2.5"
            >
              {activeOrders.map((ord) => {
                const step =
                  ord.status === 'ready'
                    ? 3
                    : ord.status === 'preparing'
                    ? 2
                    : 1;
                const isReady = ord.status === 'ready';

                return (
                  <div
                    key={ord.id}
                    className={`relative overflow-hidden rounded-[22px] p-4 text-oat shadow-wallet ${
                      isReady
                        ? 'bg-sage border border-oat/25'
                        : 'bg-espresso border border-oat/10'
                    }`}
                  >
                    <div className="grain-overlay pointer-events-none absolute inset-0" />
                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-oat/15 text-oat text-[10.5px] font-num font-extrabold">
                            <Clock className="w-3 h-3 text-caramel" />
                            {ord.order_number || ord.invoice_number}
                          </span>
                          <span className="text-xs font-extrabold text-oat">
                            {isReady
                              ? 'طلبك جاهز للاستلام ✨'
                              : step === 2
                              ? 'الباريستا بيحضّره ☕'
                              : 'تم إرسال الطلب'}
                          </span>
                        </div>
                        <span className="text-xs font-extrabold font-num text-caramel">
                          {ord.total.toFixed(2)} ج.م
                        </span>
                      </div>

                      {/* Animated 3-Step Timeline */}
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {[
                          { idx: 1, label: 'تم إرسال الطلب' },
                          { idx: 2, label: 'الباريستا بيحضّره ☕' },
                          { idx: 3, label: 'طلبك جاهز للاستلام ✨' },
                        ].map((s) => (
                          <div key={s.idx} className="space-y-1.5">
                            <div className="h-1.5 rounded-full bg-oat/15 overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: step >= s.idx ? '100%' : '0%' }}
                                transition={{ duration: 0.4 }}
                                className={`h-full rounded-full ${
                                  isReady ? 'bg-oat' : 'bg-caramel'
                                }`}
                              />
                            </div>
                            <span
                              className={`block text-[9.5px] font-bold text-center leading-tight ${
                                step >= s.idx ? 'text-oat' : 'text-oat/45'
                              }`}
                            >
                              {s.label}
                            </span>
                          </div>
                        ))}
                      </div>

                      <p className="mt-2.5 text-[11px] text-oat/75 truncate">
                        {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(' · ')}
                      </p>
                    </div>
                  </div>
                );
              })}
            </motion.section>
          )}
        </AnimatePresence>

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

        {/* 4. INTERACTIVE CAFÉ MENU (With Direct Self-Ordering!) */}
        <section className="mt-6">
          <div className="mb-3.5">
            <span className="text-[11px] font-bold text-caramel">
              المنيو التفاعلي والطلب المسبق
            </span>
            <h2 className="text-lg font-extrabold text-espresso">
              اطلب قهوتك للباريستا مباشرة ☕
            </h2>
          </div>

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
                        <Plus className="w-3.5 h-3.5 text-caramel" />
                        <span>
                          {item.is_available ? '+ أضف للطلب' : 'غير متوفر'}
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

      {/* FLOATING SELF-ORDER CART BAR */}
      <AnimatePresence>
        {totalCartItems > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-4 inset-x-0 z-40 flex justify-center px-4 pointer-events-none"
          >
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="pointer-events-auto w-full max-w-[448px] py-3.5 px-4 rounded-2xl bg-espresso text-oat shadow-float border border-oat/15 flex items-center justify-between gap-3 hover:bg-espresso-light transition"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-xl bg-caramel text-oat font-num font-extrabold text-xs flex items-center justify-center">
                  {totalCartItems}
                </span>
                <span className="text-xs sm:text-sm font-extrabold">
                  مراجعة وإرسال الطلب للباريستا
                </span>
              </div>
              <span className="text-xs font-num font-extrabold text-caramel">
                ~{totalCartEstimate.toFixed(0)} ج.م
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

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

      {/* DRINK CUSTOMIZATION & ADD-TO-CART DRAWER */}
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
              className="w-full max-w-md rounded-t-[24px] sm:rounded-[24px] bg-oat p-5 sm:p-6 max-h-[88vh] overflow-y-auto card-hairline shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold text-caramel">
                    تخصيص وإضافة إلى طلبك
                  </span>
                  <h3 className="text-xl font-extrabold text-espresso mt-0.5">
                    {previewItem.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="w-9 h-9 rounded-full bg-linen text-walnut flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {previewItem.sizes && previewItem.sizes.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-espresso mb-2">
                    الحجم
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {previewItem.sizes.map((sz, idx) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => setSelectedSizeIdx(idx)}
                        className={`p-3 rounded-xl text-xs font-bold card-hairline text-right flex items-center justify-between ${
                          selectedSizeIdx === idx
                            ? 'bg-espresso text-oat'
                            : 'bg-white text-espresso'
                        }`}
                      >
                        <span>{sz.label}</span>
                        {sz.price_delta > 0 && (
                          <span className="font-num text-[11px] text-caramel">
                            +{sz.price_delta}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {previewItem.is_drink && (
                <>
                  <div>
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

                  <div>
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
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-espresso mb-1">
                  ملاحظة للباريستا (اختياري)
                </label>
                <input
                  type="text"
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder="مثال: ثلج أقل أو بدون كريمة"
                  className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs text-espresso card-hairline"
                />
              </div>

              <button
                type="button"
                onClick={handleAddPreviewToCart}
                className="w-full py-3.5 px-5 rounded-2xl bg-espresso hover:bg-espresso-light text-oat text-xs font-extrabold flex items-center justify-between transition shadow-md"
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-caramel" />
                  إضافة إلى سلة الطلب
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-caramel text-oat font-num">
                  {computePreviewPrice(previewItem)} ج.م
                </span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SUBMIT CLIENT ORDER DRAWER */}
      <AnimatePresence>
        {cartDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCartDrawerOpen(false)}
            className="fixed inset-0 z-50 bg-espresso/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[24px] sm:rounded-[24px] bg-oat p-5 sm:p-6 max-h-[90vh] overflow-y-auto card-hairline shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-extrabold text-espresso">
                    تأكيد وإرسال الطلب للباريستا
                  </h3>
                  <p className="text-[11px] text-walnut">
                    الدفع وإضافة الختم عند الاستلام على الكاشير
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(false)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Cart Lines */}
              <div className="space-y-2 mb-4">
                {cart.map((line) => (
                  <div
                    key={line.key}
                    className="p-3 rounded-2xl bg-white card-hairline flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-espresso truncate">
                        {line.item.name}
                      </p>
                      <p className="text-[10.5px] text-walnut font-num">
                        {line.unitPriceEstimate} ج.م × {line.quantity}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.key, -1)}
                        className="w-7 h-7 rounded-lg bg-oat flex items-center justify-center text-espresso"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-4 text-center text-xs font-bold font-num">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.key, 1)}
                        className="w-7 h-7 rounded-lg bg-oat flex items-center justify-center text-espresso"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.key, -line.quantity)}
                        className="p-1.5 text-[#B4533C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSubmitClientOrder} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1.5">
                    نوع الطلب
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'takeaway', label: 'تيك أواي' },
                        { id: 'hall', label: 'صالة' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setOrderType(opt.id)}
                        className={`py-2.5 px-3 rounded-xl text-xs font-extrabold card-hairline transition ${
                          orderType === opt.id
                            ? 'bg-espresso text-oat shadow-sm'
                            : 'bg-white text-walnut hover:text-espresso'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1.5">
                    طريقة الدفع
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'cash', label: 'كاش', icon: Banknote },
                        { id: 'instapay', label: 'إنستاباي', icon: Smartphone },
                        { id: 'wallet', label: 'محفظة', icon: Wallet },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = paymentMethod === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(opt.id);
                            if (opt.id === 'cash') {
                              setPaymentScreenshot(null);
                              setPaymentPreviewUrl(null);
                            }
                          }}
                          className={`py-2.5 px-2 rounded-xl text-xs font-extrabold card-hairline flex flex-col items-center gap-1 transition ${
                            active
                              ? 'bg-espresso text-oat shadow-sm'
                              : 'bg-white text-walnut hover:text-espresso'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 ${
                              active ? 'text-caramel' : 'text-walnut'
                            }`}
                          />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Online Payment Transfer Details + Required Screenshot Upload */}
                {(paymentMethod === 'instapay' || paymentMethod === 'wallet') && (
                  <div className="rounded-2xl bg-linen/80 p-3.5 card-hairline space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10.5px] font-bold text-caramel block">
                          {paymentMethod === 'instapay'
                            ? 'حساب إنستاباي الكافيه (InstaPay)'
                            : 'رقم المحفظة الإلكترونية (Vodafone / Orange / Etisalat)'}
                        </span>
                        <p
                          dir="ltr"
                          className="text-xs font-num font-extrabold text-espresso text-right mt-0.5 truncate"
                        >
                          {paymentMethod === 'instapay'
                            ? cafe.instapay_handle || 'qaf.coffee@instapay'
                            : cafe.wallet_number || '01004829130'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyTransferAccount(
                            paymentMethod === 'instapay'
                              ? cafe.instapay_handle || 'qaf.coffee@instapay'
                              : cafe.wallet_number || '01004829130'
                          )
                        }
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white text-espresso text-[11px] font-bold card-hairline hover:bg-oat transition"
                      >
                        <Copy className="w-3 h-3 text-caramel" />
                        <span>نسخ</span>
                      </button>
                    </div>

                    {/* Screenshot File Picker */}
                    <div>
                      <label className="block text-[11px] font-bold text-espresso mb-1.5">
                        أرفق سكرين شوت إيصال التحويل *
                      </label>

                      {paymentPreviewUrl ? (
                        <div className="relative rounded-2xl overflow-hidden bg-white card-hairline p-2 flex items-center gap-3">
                          <img
                            src={paymentPreviewUrl}
                            alt="معاينة إيصال التحويل"
                            className="w-16 h-16 rounded-xl object-cover shrink-0 border border-espresso/10"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-sage truncate">
                              تم إرفاق إيصال التحويل ✓
                            </p>
                            <p className="text-[10.5px] text-walnut truncate mt-0.5">
                              {paymentScreenshot?.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentScreenshot(null);
                              setPaymentPreviewUrl(null);
                            }}
                            className="p-1.5 rounded-lg bg-[#FCEFE9] text-[#B4533C] shrink-0"
                            title="حذف الصورة"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center gap-2.5 p-3.5 rounded-2xl bg-white border border-dashed border-caramel/50 hover:bg-oat cursor-pointer transition">
                          <ImagePlus className="w-5 h-5 text-caramel shrink-0" />
                          <span className="text-xs font-bold text-espresso">
                            اضغط لاختيار صورة السكرين شوت من هاتفك
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleScreenshotChange}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    ملاحظة للباريستا أو وقت الوصول (اختياري)
                  </label>
                  <input
                    type="text"
                    value={pickupNote}
                    onChange={(e) => setPickupNote(e.target.value)}
                    placeholder="مثال: وصول خلال 10 دقائق"
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs text-espresso card-hairline"
                  />
                </div>

                {/* Live Price & Conditional Tax Summary */}
                <div className="rounded-2xl bg-white p-3.5 card-hairline space-y-1.5 text-xs">
                  <div className="flex justify-between text-walnut">
                    <span>المجموع الفرعي</span>
                    <span className="font-num font-bold">
                      {totalCartEstimate.toFixed(2)} ج.م
                    </span>
                  </div>
                  {cafe.tax_enabled && (cafe.tax_rate || 0) > 0 && (
                    <div className="flex justify-between text-walnut">
                      <span>الضريبة ({cafe.tax_rate}%)</span>
                      <span className="font-num font-bold">
                        {(totalCartEstimate * ((cafe.tax_rate || 0) / 100)).toFixed(2)} ج.م
                      </span>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-espresso/10 flex justify-between font-extrabold text-espresso">
                    <span>الإجمالي التقديري</span>
                    <span className="font-num text-caramel">
                      {(
                        totalCartEstimate +
                        (cafe.tax_enabled
                          ? totalCartEstimate * ((cafe.tax_rate || 0) / 100)
                          : 0)
                      ).toFixed(2)}{' '}
                      ج.م
                    </span>
                  </div>
                </div>

                {freeUnlocked && (
                  <button
                    type="button"
                    onClick={() => setRedeemFree((v) => !v)}
                    className={`w-full p-3.5 rounded-2xl card-hairline flex items-center justify-between text-xs font-extrabold transition ${
                      redeemFree
                        ? 'bg-sage text-oat shadow-md ring-2 ring-[#E9B97A]/55'
                        : 'bg-[#FDF6E9] text-espresso border-caramel/35 hover:bg-sage-soft'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Gift className={`w-4 h-4 ${redeemFree ? 'text-oat' : 'text-caramel'}`} />
                      <span>استخدم مشروبك الـ {stampsTarget + 1} المجاني في هذا الطلب 🎁</span>
                    </span>
                    <span className="shrink-0 mr-2">{redeemFree ? 'مفعّل ✓' : 'تفعيل'}</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={submittingOrder || cart.length === 0}
                  className="w-full py-3.5 px-5 rounded-2xl bg-caramel hover:bg-caramel-dark disabled:opacity-50 text-oat text-xs font-extrabold flex items-center justify-center gap-2 shadow-md transition"
                >
                  {submittingOrder ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>إرسال الطلب للباريستا</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
