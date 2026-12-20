import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Banknote,
  BellRing,
  Camera,
  CameraOff,
  Check,
  Coffee,
  CreditCard,
  Gift,
  Heart,
  LayoutDashboard,
  Loader2,
  LogOut,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  UserX,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { extractCardCodeFromQr, fetchBaristaCard } from '../api/barista';
import { extractApiError } from '../api/client';
import {
  createBaristaOrder,
  fetchBaristaMenu,
  fetchIncomingBaristaOrders,
} from '../api/pos';
import { QafBrandMark } from '../components/BrandIcons';
import {
  BaristaIncomingQueue,
  playSoftIncomingChime,
} from '../components/BaristaIncomingQueue';
import { InlineAlertBanner } from '../components/InlineAlertBanner';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CustomerCard,
  MenuCategory,
  MenuItem,
  PosOrder,
  PosOrderType,
  PosPaymentMethod,
} from '../types';

const QR_READER_ID = 'barista-pos-qr-reader';

const MILK_OPTIONS = [
  { id: 'whole', label: 'حليب طازج كامل الدسم', extra: 0 },
  { id: 'oat', label: 'حليب شوفان باريستا (Oat)', extra: 25 },
  { id: 'almond', label: 'حليب لوز محمّص', extra: 25 },
  { id: 'skim', label: 'حليب خالي الدسم', extra: 0 },
];

const SUGAR_OPTIONS = ['بدون سكر', 'سكر خفيف', 'مضبوط', 'حلو زيادة'];

const PAYMENT_OPTIONS: {
  id: PosPaymentMethod;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'instapay', label: 'InstaPay', icon: Smartphone },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
];

interface CartLineItem {
  key: string;
  item: MenuItem;
  quantity: number;
  size_label?: string | null;
  size_price_delta: number;
  milk?: string | null;
  milk_extra: number;
  sugar?: string | null;
  extra_shot: boolean;
  notes?: string;
}

export const BaristaPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Menu & Tax settings from API
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRate, setTaxRate] = useState(14);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Customer link state (Walk-in vs Loyalty Card)
  const [customerMode, setCustomerMode] = useState<'walkin' | 'card'>('card');
  const [manualCode, setManualCode] = useState('');
  const [linkedCustomer, setLinkedCustomer] = useState<CustomerCard | null>(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);
  const [applyFreeReward, setApplyFreeReward] = useState(false);

  // Camera QR modal state
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scanLockRef = useRef(false);

  // Order builder & modifiers drawer
  const [orderType, setOrderType] = useState<'takeaway' | 'hall'>('takeaway');
  const [modifierItem, setModifierItem] = useState<MenuItem | null>(null);
  const [modSizeIdx, setModSizeIdx] = useState(0);
  const [modMilkId, setModMilkId] = useState('whole');
  const [modSugar, setModSugar] = useState('مضبوط');
  const [modExtraShot, setModExtraShot] = useState(false);
  const [modNotes, setModNotes] = useState('');

  // Live Ticket / Cart
  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [promoCode, setPromoCode] = useState('');
  const [manualDiscount, setManualDiscount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('cash');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Issued Receipt Modal
  const [issuedReceipt, setIssuedReceipt] = useState<PosOrder | null>(null);

  // Barista Top Tab (POS vs Incoming Client Orders) + Live Polling & Soft Chime
  const [baristaTab, setBaristaTab] = useState<'pos' | 'incoming'>('pos');
  const [incomingOrders, setIncomingOrders] = useState<PosOrder[]>([]);
  const [incomingLoading, setIncomingLoading] = useState(true);
  const [incomingError, setIncomingError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const knownPendingIdsRef = useRef<Set<string>>(new Set());
  const firstPollDoneRef = useRef(false);

  const loadIncomingOrders = useCallback(
    async (silent = false) => {
      if (!silent) setIncomingLoading(true);
      try {
        const list = await fetchIncomingBaristaOrders();
        setIncomingOrders(list);
        setIncomingError(null);
        setLastSyncedAt(
          new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );

        const pendingIds = list
          .filter((o) => o.status === 'pending_barista')
          .map((o) => String(o.id));

        if (firstPollDoneRef.current) {
          const hasBrandNew = pendingIds.some(
            (id) => !knownPendingIdsRef.current.has(id)
          );
          if (hasBrandNew && soundEnabled) {
            playSoftIncomingChime();
            showToast(
              'طلب جديد وارد من عميل ☕',
              'افتح تبويب "طلبات الكلاينت الواردة" لبدء التحضير.',
              'reward'
            );
          }
        }
        knownPendingIdsRef.current = new Set(pendingIds);
        firstPollDoneRef.current = true;
      } catch (err) {
        setIncomingError(
          extractApiError(
            err,
            'تعذّر جلب الطلبات الواردة من الخادم (تحقق من الاتصال أو الصلاحيات).'
          )
        );
      } finally {
        if (!silent) setIncomingLoading(false);
      }
    },
    [soundEnabled, showToast]
  );

  useEffect(() => {
    loadIncomingOrders(false);
    const id = window.setInterval(() => loadIncomingOrders(true), 6000);
    return () => window.clearInterval(id);
  }, [loadIncomingOrders]);

  const unreadIncomingCount = incomingOrders.filter(
    (o) => o.status === 'pending_barista'
  ).length;

  const loadPosMenu = useCallback(async () => {
    setMenuLoading(true);
    setMenuError(null);
    try {
      const res = await fetchBaristaMenu();
      setCategories(res.categories);
      setMenuItems(res.menu_items);
      setTaxEnabled(res.tax_enabled);
      setTaxRate(res.tax_rate);
    } catch (err) {
      setMenuError(extractApiError(err, 'تعذّر تحميل منيو نقطة البيع.'));
    } finally {
      setMenuLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosMenu();
  }, [loadPosMenu]);

  // Camera QR scanner lifecycle
  const stopQrCamera = useCallback(async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        if (inst.isScanning) await inst.stop();
        inst.clear();
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      stopQrCamera();
    };
  }, [stopQrCamera]);

  const lookupCustomer = useCallback(
    async (raw: string) => {
      const code = extractCardCodeFromQr(raw);
      if (!code) return;
      setCardLoading(true);
      setCardError(null);
      try {
        const cust = await fetchBaristaCard(code);
        setLinkedCustomer(cust);
        setCustomerMode('card');
        setManualCode(cust.card_code);
        const canFree =
          cust.stamps_count >= (cust.stamps_target || 10) || cust.can_redeem;
        setApplyFreeReward(canFree);
        setQrModalOpen(false);
        await stopQrCamera();
        showToast(
          `تم ربط كارت ${cust.name} ☕`,
          canFree
            ? 'المشروب الـ 11 المجاني متاح ويمكنك تفعيله على الفاتورة!'
            : `الرصيد الحالي: ${cust.stamps_count}/${cust.stamps_target || 10} أختام.`,
          canFree ? 'reward' : 'success'
        );
      } catch (err) {
        setCardError(extractApiError(err, `لم نجد كارت بالكود (${code}).`));
      } finally {
        setCardLoading(false);
        scanLockRef.current = false;
      }
    },
    [showToast, stopQrCamera]
  );

  const openQrScannerModal = () => {
    setCameraError(null);
    setQrModalOpen(true);
    window.setTimeout(async () => {
      try {
        const qr = new Html5Qrcode(QR_READER_ID);
        scannerRef.current = qr;
        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 210, height: 210 } },
          (decoded) => {
            if (scanLockRef.current) return;
            scanLockRef.current = true;
            lookupCustomer(decoded);
          },
          () => {}
        );
      } catch {
        setCameraError(
          'تعذّر تشغيل الكاميرا — يمكنك إغلاق النافذة وإدخال كود الكارت يدوياً.'
        );
      }
    }, 100);
  };

  const closeQrScannerModal = async () => {
    await stopQrCamera();
    setQrModalOpen(false);
  };

  // Menu filtering
  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesCat =
        selectedCategory === 'all' ||
        String(item.category_id) === selectedCategory;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.name_en || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  // Modifiers Drawer helpers
  const openModifiers = (item: MenuItem) => {
    setModifierItem(item);
    setModSizeIdx(0);
    setModMilkId('whole');
    setModSugar('مضبوط');
    setModExtraShot(false);
    setModNotes('');
  };

  const quickAddToCart = (item: MenuItem) => {
    const defaultSize = item.sizes?.[0];
    const lineKey = `${item.id}-default`;
    setCart((prev) => {
      const existing = prev.find((l) => l.key === lineKey);
      if (existing) {
        return prev.map((l) =>
          l.key === lineKey ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [
        ...prev,
        {
          key: lineKey,
          item,
          quantity: 1,
          size_label: defaultSize?.label || null,
          size_price_delta: defaultSize?.price_delta || 0,
          milk: item.is_drink ? 'حليب طازج كامل الدسم' : null,
          milk_extra: 0,
          sugar: item.is_drink ? 'مضبوط' : null,
          extra_shot: false,
          notes: '',
        },
      ];
    });
  };

  const addModifiedItemToCart = () => {
    if (!modifierItem) return;
    const sizeObj = modifierItem.sizes?.[modSizeIdx];
    const milkObj = MILK_OPTIONS.find((m) => m.id === modMilkId) || MILK_OPTIONS[0];
    const lineKey = [
      modifierItem.id,
      sizeObj?.id || 'std',
      modifierItem.is_drink ? milkObj.id : 'food',
      modifierItem.is_drink ? modSugar : '',
      modExtraShot ? 'xshot' : '',
      modNotes.trim(),
    ].join('|');

    setCart((prev) => {
      const existing = prev.find((l) => l.key === lineKey);
      if (existing) {
        return prev.map((l) =>
          l.key === lineKey ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [
        ...prev,
        {
          key: lineKey,
          item: modifierItem,
          quantity: 1,
          size_label: sizeObj?.label || null,
          size_price_delta: sizeObj?.price_delta || 0,
          milk: modifierItem.is_drink ? milkObj.label : null,
          milk_extra: modifierItem.is_drink ? milkObj.extra : 0,
          sugar: modifierItem.is_drink ? modSugar : null,
          extra_shot: modifierItem.is_drink ? modExtraShot : false,
          notes: modNotes.trim(),
        },
      ];
    });
    setModifierItem(null);
  };

  const updateLineQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    );
  };

  // Loyalty reward eligibility
  const stampsTarget = linkedCustomer?.stamps_target || 10;
  const freeRewardEligible =
    customerMode === 'card' &&
    linkedCustomer !== null &&
    (linkedCustomer.stamps_count >= stampsTarget || linkedCustomer.can_redeem);

  // Preview calculation matching server rules (server remains authoritative on checkout)
  const freeLineKey = useMemo(() => {
    if (!freeRewardEligible || !applyFreeReward || cart.length === 0) return null;
    const drinks = cart.filter((l) => l.item.is_drink);
    const pool = drinks.length > 0 ? drinks : cart;
    let best = pool[0];
    for (const l of pool) {
      if (l.item.price > best.item.price) best = l;
    }
    return best.key;
  }, [freeRewardEligible, applyFreeReward, cart]);

  const ticketPreview = useMemo(() => {
    let subtotal = 0;
    for (const line of cart) {
      const unitWithMods =
        line.item.price +
        line.size_price_delta +
        line.milk_extra +
        (line.extra_shot ? 25 : 0);
      if (line.key === freeLineKey) {
        subtotal += unitWithMods * Math.max(0, line.quantity - 1);
      } else {
        subtotal += unitWithMods * line.quantity;
      }
    }

    const codeUpper = promoCode.trim().toUpperCase();
    let discount = Math.max(0, Number(manualDiscount) || 0);
    if (codeUpper === 'SWEET20') {
      discount = Math.max(discount, Number((subtotal * 0.2).toFixed(2)));
    } else if (codeUpper === 'WINBACK25') {
      discount = Math.max(discount, Number((subtotal * 0.25).toFixed(2)));
    }
    discount = Math.min(subtotal, Number(discount.toFixed(2)));

    const taxableBase = Math.max(0, subtotal - discount);
    const tax =
      taxEnabled && taxRate > 0
        ? Number((taxableBase * (taxRate / 100)).toFixed(2))
        : 0;
    const total = Number((taxableBase + tax).toFixed(2));

    return { subtotal, discount, tax, total };
  }, [cart, freeLineKey, promoCode, manualDiscount, taxEnabled, taxRate]);

  const handleCheckout = async () => {
    if (cart.length === 0) {
      showToast('السلة فارغة ☕', 'أضف مشروباً أو صنفاً أولاً لإصدار الفاتورة.', 'info');
      return;
    }

    setSubmittingOrder(true);
    try {
      const { order, customer } = await createBaristaOrder({
        card_code:
          customerMode === 'card' && linkedCustomer
            ? linkedCustomer.card_code
            : null,
        order_type: orderType,
        items: cart.map((l) => ({
          menu_item_id: l.item.id,
          quantity: l.quantity,
          size_label: l.size_label,
          size_price_delta: l.size_price_delta,
          milk: l.milk,
          sugar: l.sugar,
          extra_shot: l.extra_shot,
          notes: l.notes,
        })),
        discount_code: promoCode.trim() || null,
        discount_amount: Number(manualDiscount) || 0,
        payment_method: paymentMethod,
        apply_free_reward: freeRewardEligible && applyFreeReward,
      });

      if (customer) {
        setLinkedCustomer(customer);
      }
      setIssuedReceipt(order);

      if (order.free_reward_applied) {
        showToast(
          'بالهنا والشفا ☕',
          `تم إصدار الفاتورة ${order.invoice_number} وصرف المشروب الـ 11 المجاني!`,
          'reward'
        );
      } else if (
        typeof order.stamps_before === 'number' &&
        typeof order.stamps_after === 'number' &&
        order.stamps_after > order.stamps_before
      ) {
        const target = order.stamps_target || 10;
        const rem = Math.max(0, target - order.stamps_after);
        showToast(
          rem === 0 ? 'مبروك! مشروبك الجاي علينا 🤍' : 'تمت إضافة الختم وإصدار الفاتورة ☕',
          rem === 0
            ? `وصل ${order.customer_name} إلى ${target}/${target} أختام!`
            : `رصيد الأختام الآن ${order.stamps_after}/${target} · الفاتورة ${order.invoice_number}`,
          rem === 0 ? 'reward' : 'success'
        );
      } else {
        showToast(
          'تم إتمام الدفع وإصدار الفاتورة ☕',
          `فاتورة رقم ${order.invoice_number} · الإجمالي ${order.total.toFixed(2)} ج.م`,
          'success'
        );
      }
    } catch (err) {
      showToast(
        'تعذّر إتمام الفاتورة',
        extractApiError(err, 'يرجى المحاولة مرة أخرى.'),
        'error'
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  const resetForNewOrder = () => {
    setIssuedReceipt(null);
    setCart([]);
    setPromoCode('');
    setManualDiscount('');
    setApplyFreeReward(false);
    setLinkedCustomer(null);
    setManualCode('');
    setCardError(null);
  };

  const handleLogout = async () => {
    await stopQrCamera();
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div dir="rtl" className="min-h-screen bg-oat text-espresso overflow-x-hidden">
      {/* TOP BARISTA POS HEADER */}
      <header className="sticky top-0 z-30 bg-espresso text-oat border-b border-oat/10 shadow-sm">
        <div className="mx-auto w-full max-w-[1440px] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <QafBrandMark light className="w-10 h-10 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sage/30 text-[#A7D6B2] text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A7D6B2] animate-pulse" />
                  كاشير ونقطة بيع POS
                </span>
              </div>
              <h1 className="text-sm sm:text-base font-extrabold text-oat truncate">
                {user?.name || 'الباريستا'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user?.role === 'owner' && (
              <Link
                to="/admin/sales"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-oat/10 hover:bg-oat/15 text-oat text-xs font-bold transition"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-caramel" />
                <span className="hidden sm:inline">تقارير المبيعات والإدارة</span>
                <span className="sm:hidden">الإدارة</span>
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
        </div>
      </header>

      {/* 3-PANEL POS WORKSTATION & INCOMING CLIENT ORDERS TAB */}
      <main className="mx-auto w-full max-w-[1440px] px-3 sm:px-5 py-4 sm:py-5 space-y-4">
        {/* Prominent Barista Mode Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setBaristaTab('pos')}
            className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition card-hairline ${
              baristaTab === 'pos'
                ? 'bg-espresso text-oat shadow-sm'
                : 'bg-white text-walnut hover:text-espresso'
            }`}
          >
            <Receipt
              className={`w-4 h-4 ${
                baristaTab === 'pos' ? 'text-caramel' : 'text-walnut'
              }`}
            />
            <span>نقطة البيع المباشر (POS)</span>
          </button>

          <button
            type="button"
            onClick={() => setBaristaTab('incoming')}
            className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition card-hairline ${
              baristaTab === 'incoming'
                ? 'bg-espresso text-oat shadow-sm'
                : 'bg-white text-walnut hover:text-espresso'
            }`}
          >
            <BellRing
              className={`w-4 h-4 ${
                baristaTab === 'incoming' ? 'text-caramel' : 'text-walnut'
              }`}
            />
            <span>طلبات الكلاينت الواردة (Incoming)</span>
            {incomingOrders.length > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-num font-extrabold ${
                  unreadIncomingCount > 0
                    ? 'bg-caramel text-oat animate-pulse'
                    : 'bg-sage text-oat'
                }`}
              >
                {unreadIncomingCount > 0
                  ? `${unreadIncomingCount} جديد`
                  : incomingOrders.length}
              </span>
            )}
          </button>
        </div>

        {baristaTab === 'incoming' ? (
          <BaristaIncomingQueue
            orders={incomingOrders}
            loading={incomingLoading}
            error={incomingError}
            lastSyncedAt={lastSyncedAt}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((s) => !s)}
            onRefresh={() => loadIncomingOrders(false)}
            onOrderUpdated={(updated) =>
              setIncomingOrders((prev) =>
                prev.map((o) => (o.id === updated.id ? updated : o))
              )
            }
            onOrderRemoved={(id) =>
              setIncomingOrders((prev) => prev.filter((o) => o.id !== id))
            }
            onOrderCheckedOut={(paidOrder) => setIssuedReceipt(paidOrder)}
          />
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* PANEL 1 (Customer & Loyalty Card Link — 3 cols on desktop) */}
          <section className="lg:col-span-3 space-y-3.5">
            <div className="rounded-[22px] bg-espresso text-oat p-4 shadow-wallet relative overflow-hidden">
              <div className="grain-overlay pointer-events-none absolute inset-0" />
              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-oat">
                    ١. ربط العميل وكارت الولاء
                  </span>
                </div>

                {/* Walk-in vs Card Toggle */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-espresso-deep/80">
                  <button
                    type="button"
                    onClick={() => setCustomerMode('card')}
                    className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                      customerMode === 'card'
                        ? 'bg-caramel text-oat shadow-sm'
                        : 'text-oat/65 hover:text-oat'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>كارت ولاء</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerMode('walkin');
                      setApplyFreeReward(false);
                    }}
                    className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                      customerMode === 'walkin'
                        ? 'bg-oat text-espresso shadow-sm'
                        : 'text-oat/65 hover:text-oat'
                    }`}
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Walk-in / بدون كارت</span>
                  </button>
                </div>

                {customerMode === 'walkin' ? (
                  <div className="rounded-xl bg-oat/[0.07] p-3 text-center">
                    <p className="text-xs font-bold text-oat">
                      طلب عميل عابر (Walk-in)
                    </p>
                    <p className="text-[11px] text-oat/60 mt-0.5">
                      سيتم إصدار الفاتورة مباشرة بدون تسجيل أختام ولاء.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* QR Scan Button + Manual card_code Lookup */}
                    <div className="flex gap-1.5">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          lookupCustomer(manualCode);
                        }}
                        className="flex-1 flex gap-1.5"
                      >
                        <input
                          type="text"
                          dir="ltr"
                          value={manualCode}
                          onChange={(e) => setManualCode(e.target.value)}
                          placeholder="QAF-1001"
                          className="w-full min-w-0 rounded-xl bg-espresso-deep px-3 py-2 text-xs font-num font-bold text-oat dark-hairline focus:outline-none focus:ring-2 focus:ring-caramel text-left uppercase"
                        />
                        <button
                          type="submit"
                          disabled={cardLoading || !manualCode.trim()}
                          className="px-3 py-2 rounded-xl bg-caramel hover:bg-caramel-dark disabled:opacity-50 text-oat text-xs font-bold shrink-0"
                        >
                          {cardLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Search className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </form>

                      <button
                        type="button"
                        onClick={openQrScannerModal}
                        title="مسح كود QR بالكاميرا"
                        className="px-3 py-2 rounded-xl bg-oat/10 hover:bg-oat/20 text-caramel shrink-0 transition"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    </div>

                    {cardError && (
                      <InlineAlertBanner
                        darkSurface
                        tone="error"
                        message={cardError}
                      />
                    )}

                    {/* Linked Customer Details */}
                    {linkedCustomer ? (
                      <div className="rounded-2xl bg-espresso-deep/85 p-3.5 dark-hairline space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#9CC5A6]">
                              <UserCheck className="w-3 h-3" />
                              {linkedCustomer.card_code}
                            </span>
                            <p className="text-sm font-extrabold text-oat truncate">
                              {linkedCustomer.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setLinkedCustomer(null);
                              setManualCode('');
                              setApplyFreeReward(false);
                            }}
                            className="text-oat/50 hover:text-oat p-1"
                            title="فصل الكارت"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Live Stamps */}
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="text-oat/70">الأختام الحالية</span>
                          <span
                            className={`font-num font-extrabold text-base ${
                              freeRewardEligible
                                ? 'text-[#9CC5A6]'
                                : 'text-caramel'
                            }`}
                          >
                            {linkedCustomer.stamps_count}/{stampsTarget}
                          </span>
                        </div>

                        {/* Mini 10-dot bar */}
                        <div className="grid grid-cols-10 gap-1">
                          {Array.from({ length: stampsTarget }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`h-2 rounded-full ${
                                idx < linkedCustomer.stamps_count
                                  ? freeRewardEligible
                                    ? 'bg-sage'
                                    : 'bg-caramel'
                                  : 'bg-oat/15'
                              }`}
                            />
                          ))}
                        </div>

                        {linkedCustomer.favorite_drink_name && (
                          <div className="flex items-center gap-1.5 text-[11px] text-oat/80 pt-1">
                            <Heart className="w-3 h-3 text-caramel fill-caramel shrink-0" />
                            <span className="truncate">
                              المفضّل: {linkedCustomer.favorite_drink_name}
                            </span>
                          </div>
                        )}

                        {/* 11th Free Reward Toggle when unlocked */}
                        {freeRewardEligible && (
                          <button
                            type="button"
                            onClick={() => setApplyFreeReward((v) => !v)}
                            className={`w-full mt-1 p-2.5 rounded-xl text-xs font-extrabold flex items-center justify-between transition ${
                              applyFreeReward
                                ? 'bg-sage text-oat shadow-sm ring-1 ring-[#A7D6B2]/40'
                                : 'bg-oat/10 text-oat hover:bg-oat/15'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Gift className="w-4 h-4" />
                              <span>تطبيق هدية المشروب الـ 11</span>
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/20">
                              {applyFreeReward ? 'مفعّل ✓' : 'تفعيل'}
                            </span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-oat/55 text-center py-1">
                        امسح QR العميل أو أدخل الكود (مثل <span className="font-num text-caramel">QAF-1001</span> أو <span className="font-num text-caramel">QAF-1002</span>)
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Order Type Selector (Strictly takeaway / hall) */}
            <div className="rounded-[22px] bg-white p-4 card-hairline shadow-card space-y-3">
              <span className="block text-xs font-extrabold text-espresso">
                نوع الطلب
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'takeaway', label: 'تيك أواي', icon: ShoppingBag },
                    { id: 'hall', label: 'صالة', icon: Coffee },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = orderType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOrderType(opt.id)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition card-hairline ${
                        active
                          ? 'bg-espresso text-oat'
                          : 'bg-oat text-walnut hover:text-espresso'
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
          </section>

          {/* PANEL 2 (Order Builder — 5 cols on desktop) */}
          <section className="lg:col-span-5 rounded-[24px] bg-white p-4 sm:p-5 card-hairline shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <h2 className="text-sm font-extrabold text-espresso">
                ٢. بناء الطلب والمنيو
              </h2>
              <div className="relative flex-1 sm:max-w-[230px]">
                <Search className="w-3.5 h-3.5 text-walnut/70 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث عن مشروب أو صنف..."
                  className="w-full rounded-xl bg-oat pr-9 pl-3 py-2 text-xs font-semibold text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/35"
                />
              </div>
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  selectedCategory === 'all'
                    ? 'bg-espresso text-oat'
                    : 'bg-oat text-walnut hover:text-espresso'
                }`}
              >
                الكل
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(String(cat.id))}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                    selectedCategory === String(cat.id)
                      ? 'bg-espresso text-oat'
                      : 'bg-oat text-walnut hover:text-espresso'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Menu Grid */}
            {menuError ? (
              <InlineAlertBanner
                tone="error"
                title="تعذّر تحميل المنيو"
                message={menuError}
                action={
                  <button
                    type="button"
                    onClick={loadPosMenu}
                    className="px-3 py-1.5 rounded-xl bg-espresso text-oat text-xs font-bold"
                  >
                    إعادة المحاولة
                  </button>
                }
              />
            ) : menuLoading ? (
              <div className="py-16 flex flex-col items-center justify-center text-walnut">
                <Loader2 className="w-6 h-6 animate-spin text-caramel mb-2" />
                <span className="text-xs font-bold">جاري تحميل الأصناف المتاحة...</span>
              </div>
            ) : filteredMenu.length === 0 ? (
              <div className="py-12 text-center text-xs text-walnut bg-oat/60 rounded-2xl">
                لا توجد أصناف مطابقة للبحث.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[560px] overflow-y-auto pr-0.5">
                {filteredMenu.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-oat/70 hover:bg-linen/70 p-3 card-hairline transition flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-14 h-14 rounded-xl bg-linen overflow-hidden shrink-0 flex items-center justify-center">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Coffee className="w-5 h-5 text-caramel" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-espresso leading-snug line-clamp-2">
                          {item.name}
                        </p>
                        <p className="mt-1 text-xs font-extrabold font-num text-caramel">
                          {item.price} ج.م
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openModifiers(item)}
                        className="flex-1 py-1.5 px-2.5 rounded-xl bg-white hover:bg-oat text-espresso text-[11px] font-bold card-hairline transition"
                      >
                        تخصيص وإضافة
                      </button>
                      <button
                        type="button"
                        onClick={() => quickAddToCart(item)}
                        title="إضافة سريعة"
                        className="w-8 h-8 rounded-xl bg-espresso hover:bg-espresso-light text-oat flex items-center justify-center shrink-0 transition active:scale-95"
                      >
                        <Plus className="w-4 h-4 text-caramel" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* PANEL 3 (Live Ticket / Cart & Checkout — 4 cols on desktop) */}
          <section className="lg:col-span-4 rounded-[24px] bg-white p-4 sm:p-5 card-hairline shadow-card space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-espresso/[0.07]">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-caramel" />
                <h2 className="text-sm font-extrabold text-espresso">
                  ٣. الفاتورة الحالية (Live Ticket)
                </h2>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-[11px] font-bold text-[#B4533C] hover:underline"
                >
                  تفريغ السلة
                </button>
              )}
            </div>

            {/* Cart Items */}
            {cart.length === 0 ? (
              <div className="py-10 text-center bg-oat/60 rounded-2xl">
                <Coffee className="w-8 h-8 text-walnut/35 mx-auto mb-2" />
                <p className="text-xs font-bold text-walnut">
                  اختر الأصناف من المنيو لبناء الفاتورة
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-0.5">
                {cart.map((line) => {
                  const unitPrice =
                    line.item.price +
                    line.size_price_delta +
                    line.milk_extra +
                    (line.extra_shot ? 25 : 0);
                  const isFreeLine = line.key === freeLineKey;
                  const lineTotal = isFreeLine
                    ? unitPrice * Math.max(0, line.quantity - 1)
                    : unitPrice * line.quantity;

                  const modTags = [
                    line.size_label,
                    line.milk,
                    line.sugar,
                    line.extra_shot ? 'إكسترا شوت' : null,
                  ].filter(Boolean);

                  return (
                    <div
                      key={line.key}
                      className="rounded-2xl bg-oat/70 p-3 card-hairline space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-espresso truncate">
                            {line.item.name}
                          </p>
                          {modTags.length > 0 && (
                            <p className="text-[10px] text-walnut mt-0.5">
                              {modTags.join(' · ')}
                            </p>
                          )}
                          {line.notes && (
                            <p className="text-[10px] text-caramel mt-0.5">
                              ملاحظة: {line.notes}
                            </p>
                          )}
                        </div>
                        <div className="text-left shrink-0">
                          {isFreeLine && line.quantity === 1 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sage-soft text-sage text-[10px] font-extrabold font-num">
                              0.00 EGP (هدية)
                            </span>
                          ) : (
                            <span className="text-xs font-extrabold font-num text-espresso">
                              {lineTotal.toFixed(2)} ج.م
                            </span>
                          )}
                          {isFreeLine && line.quantity > 1 && (
                            <span className="block text-[9.5px] font-bold text-sage">
                              شامل ١ هدية مجانية
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Quantity Stepper */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="inline-flex items-center gap-1.5 rounded-xl bg-white p-0.5 card-hairline">
                          <button
                            type="button"
                            onClick={() => updateLineQty(line.key, -1)}
                            className="w-6 h-6 rounded-lg hover:bg-linen flex items-center justify-center text-espresso"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center text-xs font-extrabold font-num">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateLineQty(line.key, 1)}
                            className="w-6 h-6 rounded-lg hover:bg-linen flex items-center justify-center text-espresso"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => updateLineQty(line.key, -line.quantity)}
                          className="p-1.5 rounded-lg text-[#B4533C] hover:bg-[#FCEFE9] transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Promo / Discount Row */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-espresso/[0.06]">
              <div>
                <label className="flex items-center gap-1 text-[10.5px] font-bold text-walnut mb-1">
                  <Tag className="w-3 h-3 text-caramel" />
                  كود خصم (مثل SWEET20)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="SWEET20"
                  className="w-full rounded-xl bg-oat px-3 py-2 text-xs font-num font-bold text-espresso card-hairline text-left uppercase"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-bold text-walnut mb-1">
                  خصم يدوي (ج.م)
                </label>
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={manualDiscount}
                  onChange={(e) => setManualDiscount(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl bg-oat px-3 py-2 text-xs font-num font-bold text-espresso card-hairline text-left"
                />
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="rounded-2xl bg-oat/75 p-3.5 card-hairline space-y-1.5 text-xs">
              <div className="flex justify-between text-walnut">
                <span>الإجمالي الفرعي</span>
                <span className="font-num font-bold">
                  {ticketPreview.subtotal.toFixed(2)} ج.م
                </span>
              </div>
              {ticketPreview.discount > 0 && (
                <div className="flex justify-between text-sage font-bold">
                  <span>الخصم</span>
                  <span className="font-num">
                    -{ticketPreview.discount.toFixed(2)} ج.م
                  </span>
                </div>
              )}
              {taxEnabled && ticketPreview.tax > 0 && (
                <div className="flex justify-between text-walnut">
                  <span>الضريبة ({taxRate}%)</span>
                  <span className="font-num">
                    {ticketPreview.tax.toFixed(2)} ج.م
                  </span>
                </div>
              )}
              <div className="pt-2 mt-1 border-t border-espresso/10 flex justify-between text-base font-extrabold text-espresso">
                <span>الإجمالي المطلوب</span>
                <span className="font-num tabular-nums text-caramel">
                  {ticketPreview.total.toFixed(2)} ج.م
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div>
              <span className="block text-xs font-bold text-espresso mb-2">
                طريقة الدفع
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5">
                {PAYMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold font-num flex items-center justify-center gap-1.5 transition card-hairline ${
                        active
                          ? 'bg-espresso text-oat shadow-sm'
                          : 'bg-oat text-walnut hover:text-espresso'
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

            {/* Primary Checkout Button */}
            <button
              type="button"
              disabled={submittingOrder || cart.length === 0}
              onClick={handleCheckout}
              className="w-full py-4 px-5 rounded-2xl bg-caramel hover:bg-caramel-dark disabled:opacity-50 text-oat font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg active:scale-[0.99] transition"
            >
              {submittingOrder ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>إتمام الدفع وإصدار الفاتورة</span>
            </button>
          </section>
        </div>
        )}
      </main>

      {/* QUICK MODIFIERS DRAWER */}
      <AnimatePresence>
        {modifierItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModifierItem(null)}
            className="fixed inset-0 z-50 bg-espresso/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[24px] sm:rounded-[24px] bg-oat p-5 sm:p-6 max-h-[88vh] overflow-y-auto card-hairline shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-caramel">
                    إضافات وتخصيص الصنف
                  </span>
                  <h3 className="text-lg font-extrabold text-espresso">
                    {modifierItem.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setModifierItem(null)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {modifierItem.sizes && modifierItem.sizes.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1.5">
                    الحجم
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {modifierItem.sizes.map((sz, idx) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => setModSizeIdx(idx)}
                        className={`p-2.5 rounded-xl text-xs font-bold card-hairline flex items-center justify-between ${
                          modSizeIdx === idx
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

              {modifierItem.is_drink && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1.5">
                      نوع اللبن
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {MILK_OPTIONS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setModMilkId(m.id)}
                          className={`p-2.5 rounded-xl text-xs font-semibold card-hairline flex items-center justify-between ${
                            modMilkId === m.id
                              ? 'bg-caramel-soft text-espresso border-caramel/40'
                              : 'bg-white text-walnut'
                          }`}
                        >
                          <span className="truncate">{m.label}</span>
                          {m.extra > 0 && (
                            <span className="text-[10px] font-num font-bold text-caramel">
                              +{m.extra}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1.5">
                      مستوى السكر
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {SUGAR_OPTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setModSugar(s)}
                          className={`py-2 px-3 rounded-xl text-xs font-bold card-hairline ${
                            modSugar === s
                              ? 'bg-espresso text-oat'
                              : 'bg-white text-walnut'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setModExtraShot((v) => !v)}
                    className={`w-full p-3 rounded-xl card-hairline flex items-center justify-between ${
                      modExtraShot
                        ? 'bg-sage-soft border-sage/40 text-espresso'
                        : 'bg-white text-espresso'
                    }`}
                  >
                    <span className="text-xs font-bold">
                      إكسترا شوت إسبريسو (+25 ج.م)
                    </span>
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center ${
                        modExtraShot ? 'bg-sage text-oat' : 'border border-walnut/30'
                      }`}
                    >
                      {modExtraShot && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-espresso mb-1">
                  ملاحظات للباريستا
                </label>
                <input
                  type="text"
                  value={modNotes}
                  onChange={(e) => setModNotes(e.target.value)}
                  placeholder="مثال: ثلج أقل، حرارة متوسطة، بدون كريمة..."
                  className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs text-espresso card-hairline"
                />
              </div>

              <button
                type="button"
                onClick={addModifiedItemToCart}
                className="w-full py-3.5 rounded-2xl bg-espresso hover:bg-espresso-light text-oat text-xs font-extrabold transition"
              >
                إضافة إلى الفاتورة
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CAMERA QR SCANNER MODAL */}
      <AnimatePresence>
        {qrModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeQrScannerModal}
            className="fixed inset-0 z-50 bg-espresso/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[24px] bg-espresso text-oat p-5 dark-hairline shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">مسح كارت العميل بالكاميرا</h3>
                <button
                  type="button"
                  onClick={closeQrScannerModal}
                  className="p-1.5 rounded-full bg-oat/10 text-oat"
                >
                  <CameraOff className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-2xl overflow-hidden bg-espresso-deep min-h-[240px] flex items-center justify-center">
                <div id={QR_READER_ID} className="w-full" />
              </div>
              {cameraError && (
                <InlineAlertBanner darkSurface tone="error" message={cameraError} />
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* THERMAL RECEIPT MODAL (80mm / 58mm) */}
      <ThermalReceiptModal
        order={issuedReceipt}
        onClose={() => setIssuedReceipt(null)}
        onNewOrder={resetForNewOrder}
      />
    </div>
  );
};
