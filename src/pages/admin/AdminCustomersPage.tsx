import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeCanvas } from 'qrcode.react';
import {
  BellRing,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createAdminCustomer,
  fetchAdminCustomers,
  ManualPushResponse,
  sendAdminManualPush,
  updateAdminCustomerStatus,
} from '../../api/admin';
import { extractApiError } from '../../api/client';
import { InlineAlertBanner } from '../../components/InlineAlertBanner';
import { useToast } from '../../context/ToastContext';
import { CustomerCard } from '../../types';

export const AdminCustomersPage: React.FC = () => {
  const { showToast } = useToast();

  const [customers, setCustomers] = useState<CustomerCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  // Create customer modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [creating, setCreating] = useState(false);

  // QR Modal
  const [qrCustomer, setQrCustomer] = useState<CustomerCard | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const qrCanvasWrapperRef = useRef<HTMLDivElement | null>(null);

  // Per-Customer Push Modal
  const [pushCustomer, setPushCustomer] = useState<CustomerCard | null>(null);
  const [pushTitle, setPushTitle] = useState('وحشتنا قهوتنا سوا 🤍');
  const [pushBody, setPushBody] = useState('قهوتك المفضلة مستنياك النهاردة بعرض خاص ليك!');
  const [pushUrl, setPushUrl] = useState('');
  const [sendingPush, setSendingPush] = useState(false);
  const [pushResult, setPushResult] = useState<ManualPushResponse | null>(null);

  const openPushModal = (cust: CustomerCard) => {
    setPushCustomer(cust);
    setPushTitle('وحشتنا قهوتنا سوا 🤍');
    setPushBody(`يا ${cust.name.split(' ')[0]}، قهوتك مستنياك النهاردة في الكافيه ☕`);
    setPushUrl(`/card/${cust.card_code}`);
    setPushResult(null);
  };

  const handleSendCustomerPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pushCustomer || !pushTitle.trim() || !pushBody.trim()) return;
    setSendingPush(true);
    try {
      const res = await sendAdminManualPush({
        target: 'customer',
        customer_id: pushCustomer.id,
        card_code: pushCustomer.card_code,
        title: pushTitle.trim(),
        body: pushBody.trim(),
        url: pushUrl.trim() || `/card/${pushCustomer.card_code}`,
      });
      setPushResult(res);
      const d = res.delivery;
      showToast(
        d.sent > 0 ? 'تم إرسال الإشعار للعميل ✨' : 'لا توجد أجهزة مفعّلة لهذا العميل',
        d.sent > 0
          ? `وصلت لـ ${d.sent} جهاز (Android: ${d.by_platform.android.sent} · iPhone: ${d.by_platform.ios.sent})`
          : 'اطلب من العميل تفعيل الإشعارات من صفحة الكارت أولاً.',
        d.sent > 0 ? 'success' : 'info'
      );
    } catch (err) {
      showToast('تعذّر إرسال الإشعار', extractApiError(err), 'error');
    } finally {
      setSendingPush(false);
    }
  };

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminCustomers({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setCustomers(list);
    } catch (err) {
      setError(extractApiError(err, 'تعذّر جلب قائمة العملاء.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadCustomers();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [loadCustomers]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) {
      showToast('يرجى إدخال اسم العميل ورقم الجوال', undefined, 'error');
      return;
    }

    setCreating(true);
    try {
      const created = await createAdminCustomer({
        name: newName.trim(),
        phone: newPhone.trim(),
        email: newEmail.trim() || undefined,
      });
      setCustomers((prev) => [created, ...prev]);
      setCreateOpen(false);
      setNewName('');
      setNewPhone('');
      setNewEmail('');
      setQrCustomer(created);
      showToast(
        `تم إنشاء كارت الولاء لـ ${created.name}`,
        `كود الكارت: ${created.card_code}`,
        'sage'
      );
    } catch (err) {
      showToast(extractApiError(err, 'فشل إنشاء كارت العميل.'), undefined, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (customer: CustomerCard) => {
    const nextStatus = customer.status === 'active' ? 'suspended' : 'active';
    try {
      const updated = await updateAdminCustomerStatus(customer.id, nextStatus);
      setCustomers((prev) =>
        prev.map((c) => (c.id === customer.id ? updated : c))
      );
      showToast(
        nextStatus === 'active' ? 'تم تفعيل كارت العميل' : 'تم إيقاف الكارت مؤقتاً',
        customer.name,
        nextStatus === 'active' ? 'sage' : 'espresso'
      );
    } catch (err) {
      showToast(extractApiError(err), undefined, 'error');
    }
  };

  const getPublicCardUrl = (cardCode: string) =>
    `${window.location.origin}/card/${encodeURIComponent(cardCode)}`;

  const handleCopyWhatsAppLink = async (customer: CustomerCard) => {
    const url = getPublicCardUrl(customer.card_code);
    const whatsappText = `أهلاً ${customer.name} ☕\nهذا رابط كارت الولاء والمنيو الخاص بك في الكافيه:\n${url}`;
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopiedLink(true);
      showToast(
        'تم نسخ رسالة ورابط الكارت ☕',
        'جاهزة للصق والمشاركة مع العميل عبر واتساب.',
        'success'
      );
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      showToast('تعذّر النسخ التلقائي، يمكنك نسخ الرابط يدوياً', url, 'error');
    }
  };

  const handleOpenWhatsAppDirect = (customer: CustomerCard) => {
    const url = getPublicCardUrl(customer.card_code);
    const digits = customer.phone.replace(/\D/g, '');
    const intlPhone = digits.startsWith('0') ? `2${digits}` : digits;
    const text = encodeURIComponent(
      `أهلاً ${customer.name} ☕\nإليك كارت الولاء الرقمي والمنيو التفاعلي الخاص بك:\n${url}`
    );
    window.open(
      intlPhone ? `https://wa.me/${intlPhone}?text=${text}` : `https://wa.me/?text=${text}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleDownloadQrPng = (customer: CustomerCard) => {
    const sourceCanvas = qrCanvasWrapperRef.current?.querySelector('canvas');
    if (!sourceCanvas) return;

    // Export high-craft branded PNG card with padding and card_code caption
    const exportCanvas = document.createElement('canvas');
    const pad = 48;
    const qrSize = sourceCanvas.width;
    exportCanvas.width = qrSize + pad * 2;
    exportCanvas.height = qrSize + pad * 2 + 68;

    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F8F5F0';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    ctx.drawImage(sourceCanvas, pad, pad);

    ctx.fillStyle = '#2C1E16';
    ctx.font = 'bold 20px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(customer.name, exportCanvas.width / 2, qrSize + pad + 30);

    ctx.fillStyle = '#C06C3E';
    ctx.font = 'bold 16px "Plus Jakarta Sans", monospace';
    ctx.fillText(customer.card_code, exportCanvas.width / 2, qrSize + pad + 56);

    const dataUrl = exportCanvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `loyalty-card-${customer.card_code}.png`;
    link.href = dataUrl;
    link.click();
  };

  return (
    <div className="space-y-5">
      {/* Header & Create Client CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-espresso">
            إدارة العملاء وأكواد الـ QR
          </h2>
          <p className="text-xs text-walnut mt-0.5">
            أنشئ كارت ولاء فوري لأي عميل وشارك رابطه عبر واتساب أو اطبع رمز الـ QR
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-espresso hover:bg-espresso-light text-oat text-xs font-extrabold shadow-sm transition"
        >
          <UserPlus className="w-4 h-4 text-caramel" />
          <span>+ إضافة عميل وإصدار كارت</span>
        </button>
      </div>

      {/* Search & Status Filter Bar */}
      <div className="rounded-[22px] bg-white p-4 card-hairline shadow-card flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-walnut/70 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم، رقم الهاتف، أو card_code..."
            className="w-full rounded-xl bg-oat pr-10 pl-4 py-2.5 text-xs font-semibold text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/40"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl bg-oat px-3.5 py-2.5 text-xs font-bold text-espresso card-hairline focus:outline-none"
          >
            <option value="">كل الحالات</option>
            <option value="active">نشط (Active)</option>
            <option value="suspended">موقوف (Suspended)</option>
          </select>

          <button
            type="button"
            onClick={loadCustomers}
            className="p-2.5 rounded-xl bg-linen text-espresso hover:bg-linen/70 transition"
            title="تحديث"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Customers Table */}
      <div className="rounded-[24px] bg-white p-4 sm:p-6 card-hairline shadow-card">
        {error ? (
          <InlineAlertBanner
            tone="error"
            title="تعذّر تحميل قائمة العملاء"
            message={error}
            action={
              <button
                type="button"
                onClick={loadCustomers}
                className="px-3.5 py-2 rounded-xl bg-espresso text-oat text-xs font-bold"
              >
                إعادة المحاولة
              </button>
            }
          />
        ) : loading && customers.length === 0 ? (
          <div className="py-14 flex flex-col items-center justify-center text-walnut">
            <Loader2 className="w-6 h-6 animate-spin text-caramel mb-2" />
            <span className="text-xs font-bold">جاري تحميل كروت العملاء...</span>
          </div>
        ) : customers.length === 0 ? (
          <div className="py-14 text-center">
            <QrCode className="w-10 h-10 text-walnut/40 mx-auto mb-2" />
            <p className="text-sm font-bold text-espresso">
              لا يوجد عملاء مطابقون حالياً
            </p>
            <p className="text-xs text-walnut mt-1">
              اضغط على &quot;إضافة عميل وإصدار كارت&quot; لإنشاء أول كارت ولاء رقمي.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[680px]">
              <thead>
                <tr className="text-walnut border-b border-espresso/[0.07]">
                  <th className="pb-3 pr-2">العميل</th>
                  <th className="pb-3">كود الكارت (card_code)</th>
                  <th className="pb-3">الأختام</th>
                  <th className="pb-3">الحالة</th>
                  <th className="pb-3 text-left pl-2">أدوات الكارت والـ QR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso/[0.06]">
                {customers.map((cust) => {
                  const target = cust.stamps_target || 10;
                  const readyFree = cust.stamps_count >= target || cust.can_redeem;

                  return (
                    <tr key={cust.id} className="hover:bg-oat/55 transition-colors">
                      <td className="py-3.5 pr-2">
                        <p className="font-extrabold text-espresso">{cust.name}</p>
                        <p className="text-[11px] font-num text-walnut mt-0.5">
                          {cust.phone}
                        </p>
                      </td>

                      <td className="py-3.5">
                        <span className="px-2.5 py-1 rounded-lg bg-linen font-num font-bold text-espresso text-[11px]">
                          {cust.card_code}
                        </span>
                      </td>

                      <td className="py-3.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-num font-extrabold text-sm ${
                              readyFree ? 'text-sage' : 'text-caramel'
                            }`}
                          >
                            {cust.stamps_count}/{target}
                          </span>
                          {readyFree && (
                            <span className="px-2 py-0.5 rounded-full bg-sage-soft text-sage text-[10px] font-bold">
                              جاهز للمجاني
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(cust)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                            cust.status === 'active'
                              ? 'bg-sage-soft text-sage hover:bg-sage/20'
                              : 'bg-linen text-walnut hover:text-espresso'
                          }`}
                        >
                          {cust.status === 'active' ? 'نشط' : 'موقوف'}
                        </button>
                      </td>

                      <td className="py-3.5 text-left pl-2">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPushModal(cust)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-caramel-soft text-caramel text-[11px] font-bold hover:bg-caramel hover:text-oat transition"
                            title="إرسال إشعار فوري للعميل"
                          >
                            <BellRing className="w-3.5 h-3.5" />
                            <span>إشعار</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setQrCustomer(cust)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-espresso text-oat text-[11px] font-bold hover:bg-espresso-light transition"
                          >
                            <QrCode className="w-3.5 h-3.5 text-caramel" />
                            <span>QR ومشاركة</span>
                          </button>

                          <Link
                            to={`/card/${encodeURIComponent(cust.card_code)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-linen text-espresso text-[11px] font-bold hover:bg-caramel-soft transition"
                            title="فتح صفحة الكارت العامة"
                          >
                            <span>الكارت</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE CUSTOMER MODAL */}
      <AnimatePresence>
        {createOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCreateOpen(false)}
            className="fixed inset-0 z-50 bg-espresso/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[24px] bg-oat p-6 card-hairline shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-extrabold text-espresso">
                  إضافة عميل جديد وإصدار كارت ولاء
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut hover:text-espresso flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateCustomer} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    اسم العميل *
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="مثال: أحمد المنشاوي"
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    رقم الموبايل (واتساب) *
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="01001234567"
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-num text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/40 text-left"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    البريد الإلكتروني (اختياري)
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="client@example.com"
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-num text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/40 text-left"
                  />
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={creating}
                    className="flex-1 py-3 rounded-2xl bg-espresso hover:bg-espresso-light disabled:opacity-60 text-oat text-xs font-extrabold flex items-center justify-center gap-2 transition"
                  >
                    {creating ? (
                      <Loader2 className="w-4 h-4 animate-spin text-caramel" />
                    ) : (
                      <Plus className="w-4 h-4 text-caramel" />
                    )}
                    <span>إصدار الكارت وتوليد الـ QR</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* QR CODE & WHATSAPP SHARE MODAL */}
      <AnimatePresence>
        {qrCustomer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setQrCustomer(null)}
            className="fixed inset-0 z-50 bg-espresso/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, y: 18, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[24px] bg-oat p-6 card-hairline shadow-2xl text-center"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="text-right">
                  <h3 className="text-sm font-extrabold text-espresso">
                    {qrCustomer.name}
                  </h3>
                  <p className="text-[11px] font-num text-walnut">
                    {qrCustomer.card_code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQrCustomer(null)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut hover:text-espresso flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Real qrcode.react Canvas encoding ${window.location.origin}/card/${cardCode} */}
              <div
                ref={qrCanvasWrapperRef}
                className="mx-auto w-fit p-4 rounded-3xl bg-white card-hairline shadow-inner"
              >
                <QRCodeCanvas
                  value={getPublicCardUrl(qrCustomer.card_code)}
                  size={212}
                  bgColor="#FFFFFF"
                  fgColor="#2C1E16"
                  level="H"
                  includeMargin={false}
                />
              </div>

              <p
                className="mt-3 text-[11px] font-num text-walnut break-all bg-linen/80 px-3 py-1.5 rounded-xl"
                dir="ltr"
              >
                {getPublicCardUrl(qrCustomer.card_code)}
              </p>

              {/* Actions: PNG Download, Copy WhatsApp Link, Send WhatsApp, Open Card */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadQrPng(qrCustomer)}
                  className="py-2.5 px-3 rounded-xl bg-espresso text-oat text-xs font-bold hover:bg-espresso-light flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5 text-caramel" />
                  <span>تحميل PNG</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyWhatsAppLink(qrCustomer)}
                  className="py-2.5 px-3 rounded-xl bg-white text-espresso text-xs font-bold card-hairline hover:bg-linen flex items-center justify-center gap-1.5 transition"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-sage" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-caramel" />
                  )}
                  <span>{copiedLink ? 'تم النسخ!' : 'نسخ لواتساب'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenWhatsAppDirect(qrCustomer)}
                  className="py-2.5 px-3 rounded-xl bg-sage text-oat text-xs font-bold hover:bg-sage-dark flex items-center justify-center gap-1.5 transition"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>إرسال واتساب</span>
                </button>

                <Link
                  to={`/card/${encodeURIComponent(qrCustomer.card_code)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-xl bg-caramel text-oat text-xs font-bold hover:bg-caramel-dark flex items-center justify-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>فتح الكارت</span>
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SEND DIRECT PUSH NOTIFICATION TO CUSTOMER MODAL */}
      <AnimatePresence>
        {pushCustomer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPushCustomer(null)}
            className="fixed inset-0 z-50 bg-espresso/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, y: 14, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[24px] bg-oat p-5 sm:p-6 card-hairline shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <span className="text-[11px] font-bold text-caramel">
                    Web Push (Android + iPhone)
                  </span>
                  <h3 className="text-base font-extrabold text-espresso">
                    إرسال إشعار إلى {pushCustomer.name}
                  </h3>
                  <p className="text-[11px] font-num text-walnut">
                    {pushCustomer.card_code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPushCustomer(null)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut hover:text-espresso flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSendCustomerPush} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    عنوان الإشعار *
                  </label>
                  <input
                    type="text"
                    required
                    value={pushTitle}
                    onChange={(e) => setPushTitle(e.target.value)}
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-espresso card-hairline"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    نص الإشعار *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={pushBody}
                    onChange={(e) => setPushBody(e.target.value)}
                    className="w-full rounded-xl bg-white px-3.5 py-2 text-xs text-espresso card-hairline resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    رابط الفتح عند الضغط (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={pushUrl}
                    onChange={(e) => setPushUrl(e.target.value)}
                    className="w-full rounded-xl bg-white px-3.5 py-2 text-xs font-num text-espresso card-hairline text-left"
                  />
                </div>

                {pushResult && (
                  <div className="rounded-xl bg-white p-3 card-hairline text-[11px] space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-espresso">
                      <span>نتيجة الإرسال:</span>
                      <span className="font-num text-sage">
                        نجح {pushResult.delivery.sent} / فشل {pushResult.delivery.failed}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-center font-num text-[10.5px]">
                      <div className="rounded-lg bg-oat px-2 py-1">
                        <span className="text-walnut block">Android</span>
                        <span className="font-extrabold text-espresso">
                          {pushResult.delivery.by_platform.android.sent}
                        </span>
                      </div>
                      <div className="rounded-lg bg-oat px-2 py-1">
                        <span className="text-walnut block">iPhone</span>
                        <span className="font-extrabold text-espresso">
                          {pushResult.delivery.by_platform.ios.sent}
                        </span>
                      </div>
                      <div className="rounded-lg bg-oat px-2 py-1">
                        <span className="text-walnut block">منتهي/حُذف</span>
                        <span className="font-extrabold text-caramel">
                          {pushResult.delivery.expired_cleaned}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sendingPush}
                  className="w-full py-3 rounded-2xl bg-espresso hover:bg-espresso-light disabled:opacity-60 text-oat text-xs font-extrabold flex items-center justify-center gap-2 transition"
                >
                  {sendingPush ? (
                    <Loader2 className="w-4 h-4 animate-spin text-caramel" />
                  ) : (
                    <Send className="w-4 h-4 text-caramel" />
                  )}
                  <span>إرسال الإشعار الآن</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
