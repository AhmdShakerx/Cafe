import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  fetchInactiveCustomers,
  sendBulkWinBack,
  sendSingleWinBack,
} from '../../api/admin';
import { extractApiError } from '../../api/client';
import { InlineAlertBanner } from '../../components/InlineAlertBanner';
import { IPhoneLockScreenPreview } from '../../components/IPhoneLockScreenPreview';
import { useToast } from '../../context/ToastContext';
import { CustomerCard } from '../../types';
import {
  buildClientPreviewPayload,
  interpolateTemplate,
} from '../../utils/notificationTemplates';

export const AdminInactiveCustomersPage: React.FC = () => {
  const { showToast } = useToast();

  const [customers, setCustomers] = useState<CustomerCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [daysThreshold, setDaysThreshold] = useState<number>(14);

  // Warm Win-Back template fields
  const [discount, setDiscount] = useState<number>(25);
  const [customTitle, setCustomTitle] = useState<string>('وحشتنا قهوتنا سوا 🤍');
  const [customBody, setCustomBody] = useState<string>('');
  const [offerImageUrl, setOfferImageUrl] = useState<string>('');

  const [selectedIds, setSelectedIds] = useState<Array<number | string>>([]);
  const [sendingId, setSendingId] = useState<number | string | null>(null);
  const [bulkSending, setBulkSending] = useState(false);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});

  const loadInactive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchInactiveCustomers(daysThreshold);
      setCustomers(list);
      setSelectedIds([]);
    } catch (err) {
      setError(extractApiError(err, 'تعذّر تحميل قائمة الضيوف الغائبين حالياً.'));
    } finally {
      setLoading(false);
    }
  }, [daysThreshold]);

  useEffect(() => {
    loadInactive();
  }, [loadInactive]);

  const toggleSelectAll = () => {
    if (selectedIds.length === customers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(customers.map((c) => c.id));
    }
  };

  const toggleRow = (id: number | string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Sample customer for live iPhone Lock Screen preview
  const previewCustomer =
    customers.find((c) => selectedIds.includes(c.id)) || customers[0] || null;

  const renderedTemplate = interpolateTemplate('win_back', {
    favoriteDrink: previewCustomer?.favorite_drink_name || 'سبانيش لاتيه بارد',
    discount,
  });

  const livePreviewPayload = buildClientPreviewPayload({
    templateKey: 'win_back',
    title: customTitle || renderedTemplate.title,
    body: customBody.trim() || renderedTemplate.body,
    cardCode: previewCustomer?.card_code || 'QAF-1004',
    image: offerImageUrl.trim() || null,
    offerSection: true,
  });

  const handleSingleSend = async (customer: CustomerCard) => {
    setSendingId(customer.id);
    try {
      const renderedForCust = interpolateTemplate('win_back', {
        favoriteDrink: customer.favorite_drink_name || 'قهوتك المفضلة',
        discount,
      });
      await sendSingleWinBack(customer.id, {
        title: customTitle.trim() || renderedForCust.title,
        message: customBody.trim() || undefined,
        discount,
        image_url: offerImageUrl.trim() || null,
      });
      setSentIds((prev) => ({ ...prev, [String(customer.id)]: true }));
      showToast(
        'وصلت دعوة الرجوع 🤍',
        `أرسلنا لـ ${customer.name} عرض خصم ${discount}% على مشروبه المفضل.`,
        'success'
      );
    } catch (err) {
      showToast(
        'تعذّر إرسال الدعوة',
        extractApiError(err, 'جرّب الإرسال مرة تانية بعد لحظات.'),
        'error'
      );
    } finally {
      setSendingId(null);
    }
  };

  const handleBulkSend = async () => {
    const targets =
      selectedIds.length > 0 ? selectedIds : customers.map((c) => c.id);
    if (targets.length === 0) return;

    setBulkSending(true);
    try {
      await sendBulkWinBack(targets, {
        title: customTitle.trim() || undefined,
        message: customBody.trim() || undefined,
        discount,
        image_url: offerImageUrl.trim() || null,
      });
      const updatedMap: Record<string, boolean> = { ...sentIds };
      targets.forEach((id) => {
        updatedMap[String(id)] = true;
      });
      setSentIds(updatedMap);
      setSelectedIds([]);
      showToast(
        `وصلت دعوة الرجوع لـ ${targets.length} عميل 🤍`,
        'تم إرسال الإشعار المخصص بمشروب كل عميل المفضل.',
        'success'
      );
    } catch (err) {
      showToast(
        'تعذّر الإرسال الجماعي',
        extractApiError(err, 'حاول مرة تانية بعد لحظات.'),
        'error'
      );
    } finally {
      setBulkSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-caramel-soft text-caramel text-[11px] font-bold">
            <Sparkles className="w-3 h-3" />
            محرك استرجاع العملاء الدافئ (Win-Back)
          </span>
          <h2 className="text-xl font-extrabold text-espresso mt-1">
            عملاء وحشتنا قهوتهم منذ {daysThreshold} يوماً
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={daysThreshold}
            onChange={(e) => setDaysThreshold(Number(e.target.value))}
            className="rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-espresso card-hairline"
          >
            <option value={7}>منذ 7 أيام+</option>
            <option value={14}>منذ 14 يوماً+</option>
            <option value={21}>منذ 21 يوماً+</option>
            <option value={30}>منذ 30 يوماً+</option>
          </select>

          <button
            type="button"
            onClick={loadInactive}
            className="p-2.5 rounded-xl bg-white text-espresso card-hairline hover:bg-linen transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Campaign Composer + Live iPhone Lock Screen Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-[24px] bg-white p-5 sm:p-6 card-hairline shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-espresso">
                تخصيص رسالة استرجاع العميل
              </h3>
              <p className="text-[11px] text-walnut mt-0.5">
                يُستبدل المشروب المفضل لكل عميل تلقائياً من سجل كارت الولاء الخاص به
              </p>
            </div>
            <div className="flex items-center gap-1">
              {[15, 20, 25, 30].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setDiscount(pct)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold font-num transition ${
                    discount === pct
                      ? 'bg-espresso text-oat'
                      : 'bg-oat text-walnut hover:text-espresso'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-espresso mb-1">
              عنوان الإشعار (قصير ودافئ)
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              className="w-full rounded-xl bg-oat px-3.5 py-2.5 text-xs font-bold text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/35"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-espresso mb-1">
              نص الرسالة (اتركه فارغاً لاستخدام القالب التلقائي بمشروب كل عميل)
            </label>
            <textarea
              rows={2}
              value={customBody}
              onChange={(e) => setCustomBody(e.target.value)}
              placeholder={renderedTemplate.body}
              className="w-full rounded-xl bg-oat px-3.5 py-2.5 text-xs text-espresso card-hairline focus:outline-none focus:ring-2 focus:ring-caramel/35 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-espresso mb-1">
              رابط صورة مصغّرة للعرض (اختياري لـ Web Push)
            </label>
            <input
              type="url"
              dir="ltr"
              value={offerImageUrl}
              onChange={(e) => setOfferImageUrl(e.target.value)}
              placeholder="https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=400"
              className="w-full rounded-xl bg-oat px-3.5 py-2 text-xs font-num text-espresso card-hairline text-left"
            />
          </div>

          <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <span className="text-[11px] text-walnut">
              يفتح الإشعار مباشرة على <span className="font-num font-bold text-espresso">/card/{'{cardCode}'}#offers</span>
            </span>

            <button
              type="button"
              disabled={bulkSending || customers.length === 0}
              onClick={handleBulkSend}
              className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-espresso hover:bg-espresso-light disabled:opacity-50 text-oat text-xs font-extrabold transition shadow-sm"
            >
              {bulkSending ? (
                <Loader2 className="w-4 h-4 animate-spin text-caramel" />
              ) : (
                <Send className="w-3.5 h-3.5 text-caramel" />
              )}
              <span>
                {selectedIds.length > 0
                  ? `إرسال للمحددين (${selectedIds.length})`
                  : `إرسال دعوة للجميع (${customers.length})`}
              </span>
            </button>
          </div>
        </div>

        {/* Live iPhone Lock Screen Preview */}
        <div className="lg:col-span-5 rounded-[24px] bg-white p-5 card-hairline shadow-card flex items-center">
          <IPhoneLockScreenPreview
            preview={livePreviewPayload}
            caption={
              previewCustomer
                ? `معاينة لشاشة قفل (${previewCustomer.name})`
                : 'معاينة شاشة قفل الآيفون'
            }
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-[24px] bg-white p-4 sm:p-6 card-hairline shadow-card">
        {error ? (
          <InlineAlertBanner
            tone="error"
            title="تعذّر تحميل قائمة العملاء"
            message={error}
            action={
              <button
                type="button"
                onClick={loadInactive}
                className="px-3.5 py-2 rounded-xl bg-espresso text-oat text-xs font-bold"
              >
                إعادة المحاولة
              </button>
            }
          />
        ) : loading ? (
          <div className="py-14 flex flex-col items-center justify-center text-walnut">
            <Loader2 className="w-6 h-6 animate-spin text-caramel mb-2" />
            <span className="text-xs font-bold">جاري فحص سجل الزيارات...</span>
          </div>
        ) : customers.length === 0 ? (
          <div className="py-14 text-center">
            <CheckCircle2 className="w-10 h-10 text-sage mx-auto mb-2" />
            <p className="text-sm font-bold text-espresso">
              ممتاز! كل ضيوفك زاروا الكافيه خلال آخر {daysThreshold} يوماً ☕
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[640px]">
              <thead>
                <tr className="text-walnut border-b border-espresso/[0.07]">
                  <th className="pb-3 pr-2 w-9">
                    <input
                      type="checkbox"
                      checked={
                        customers.length > 0 &&
                        selectedIds.length === customers.length
                      }
                      onChange={toggleSelectAll}
                      className="rounded accent-espresso"
                    />
                  </th>
                  <th className="pb-3">العميل</th>
                  <th className="pb-3">كود الكارت</th>
                  <th className="pb-3">الأختام</th>
                  <th className="pb-3">مدة الغياب</th>
                  <th className="pb-3">المشروب المفضل</th>
                  <th className="pb-3 text-left pl-2">إرسال فردي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso/[0.06]">
                {customers.map((cust) => {
                  const isSent =
                    sentIds[String(cust.id)] || Boolean(cust.last_winback_sent_at);

                  return (
                    <tr key={cust.id} className="hover:bg-oat/50 transition">
                      <td className="py-3.5 pr-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(cust.id)}
                          onChange={() => toggleRow(cust.id)}
                          className="rounded accent-espresso"
                        />
                      </td>
                      <td className="py-3.5">
                        <p className="font-extrabold text-espresso">{cust.name}</p>
                        <p className="text-[11px] font-num text-walnut">{cust.phone}</p>
                      </td>
                      <td className="py-3.5 font-num font-bold text-walnut">
                        {cust.card_code}
                      </td>
                      <td className="py-3.5 font-num font-extrabold text-espresso">
                        {cust.stamps_count}/{cust.stamps_target || 10}
                      </td>
                      <td className="py-3.5">
                        <span className="px-2.5 py-1 rounded-full bg-caramel-soft text-caramel font-bold text-[11px]">
                          {cust.days_inactive !== undefined
                            ? `${cust.days_inactive} يوم`
                            : cust.last_visit_at || 'غائب'}
                        </span>
                      </td>
                      <td className="py-3.5 text-walnut font-semibold">
                        {cust.favorite_drink_name || '—'}
                      </td>
                      <td className="py-3.5 text-left pl-2">
                        {isSent ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sage-soft text-sage font-bold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            وصلت الدعوة
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={sendingId === cust.id}
                            onClick={() => handleSingleSend(cust)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-caramel hover:bg-caramel-dark disabled:opacity-50 text-oat font-bold text-[11px] transition"
                          >
                            {sendingId === cust.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BellRing className="w-3.5 h-3.5" />
                            )}
                            <span>إرسال عرض رجوع</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
