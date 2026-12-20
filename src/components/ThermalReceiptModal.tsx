import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Gift, Printer, RotateCcw, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { PosOrder, PosOrderType, PosPaymentMethod } from '../types';

export const PAYMENT_LABELS: Record<PosPaymentMethod, string> = {
  cash: 'نقدي (Cash)',
  card: 'بطاقة بنكية (Card)',
  instapay: 'إنستاباي (InstaPay)',
  wallet: 'محفظة إلكترونية (Wallet)',
};

export const ORDER_TYPE_LABELS: Record<string, string> = {
  takeaway: 'تيك أواي',
  hall: 'صالة',
  dine_in: 'صالة',
  pickup: 'تيك أواي',
  table: 'صالة',
};

interface ThermalReceiptModalProps {
  order: PosOrder | null;
  onClose: () => void;
  onNewOrder?: () => void;
  isReprint?: boolean;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({
  order,
  onClose,
  onNewOrder,
  isReprint = false,
}) => {
  const { showToast } = useToast();
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm'>('80mm');
  const [copied, setCopied] = useState(false);

  if (!order) return null;

  const cardUrl = order.card_code
    ? `${window.location.origin}/card/${encodeURIComponent(order.card_code)}`
    : null;

  const handlePrint = () => {
    window.print();
  };

  const handleCopyWhatsApp = async () => {
    const lines: string[] = [
      `☕ *${order.cafe_name}*`,
      `فاتورة رقم: ${order.invoice_number}`,
      `التاريخ: ${order.created_at}`,
      `الباريستا: ${order.barista_name}`,
      order.card_code ? `كارت الولاء: ${order.card_code}` : 'عميل عابر (بدون كارت)',
      '------------------------',
    ];

    order.items.forEach((it) => {
      const priceLabel = it.is_free_reward
        ? '0.00 EGP (هدية الولاء 🎁)'
        : `${it.line_total.toFixed(2)} ج.م`;
      lines.push(`• ${it.quantity}× ${it.name} — ${priceLabel}`);
      const modParts = [
        it.modifiers?.size,
        it.modifiers?.milk,
        it.modifiers?.sugar,
        it.modifiers?.extra_shot ? 'إكسترا شوت' : null,
        it.modifiers?.notes ? `ملاحظة: ${it.modifiers.notes}` : null,
      ].filter(Boolean);
      if (modParts.length > 0) {
        lines.push(`  (${modParts.join(' · ')})`);
      }
    });

    lines.push('------------------------');
    lines.push(`الإجمالي الفرعي: ${order.subtotal.toFixed(2)} ج.م`);
    if (order.discount_amount > 0) {
      lines.push(`الخصم: -${order.discount_amount.toFixed(2)} ج.م`);
    }
    if (order.service_amount > 0) {
      lines.push(`الخدمة: ${order.service_amount.toFixed(2)} ج.م`);
    }
    if (order.tax_amount > 0) {
      lines.push(`الضريبة: ${order.tax_amount.toFixed(2)} ج.م`);
    }
    lines.push(`*الإجمالي النهائي: ${order.total.toFixed(2)} ج.م*`);
    lines.push(`طريقة الدفع: ${PAYMENT_LABELS[order.payment_method]}`);

    if (order.stamps_before !== null && order.stamps_after !== null) {
      const target = order.stamps_target || 10;
      lines.push(
        `أختام الولاء: ${order.stamps_before}/${target} ⬅ ${order.stamps_after}/${target}`
      );
    }
    if (cardUrl) {
      lines.push(`\nافتح كارتك الرقمي والمنيو:\n${cardUrl}`);
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      showToast(
        'تم نسخ ملخص الفاتورة ☕',
        'جاهز للصق والإرسال للعميل عبر واتساب.',
        'success'
      );
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      showToast('تعذّر النسخ التلقائي', 'يرجى المحاولة مرة أخرى.', 'error');
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-espresso/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      >
        <motion.div
          initial={{ scale: 0.95, y: 18, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-[24px] bg-oat p-4 sm:p-5 card-hairline shadow-2xl max-h-[92vh] overflow-y-auto"
        >
          {/* Modal Controls (hidden on print) */}
          <div className="no-print flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-espresso">
                {isReprint ? 'إعادة طباعة الفاتورة' : 'تم إصدار الفاتورة بنجاح ☕'}
              </span>
              <div className="inline-flex rounded-xl bg-linen p-0.5 card-hairline">
                {(['80mm', '58mm'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPaperWidth(w)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold font-num transition ${
                      paperWidth === w
                        ? 'bg-espresso text-oat'
                        : 'text-walnut hover:text-espresso'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-linen text-walnut hover:text-espresso flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* THERMAL RECEIPT PAPER SHEET (80mm / 58mm) */}
          <div className="flex justify-center">
            <div
              dir="rtl"
              data-paper-width={paperWidth}
              style={{
                width: paperWidth === '58mm' ? '248px' : '316px',
              }}
              className="thermal-print-root bg-white text-[#1A1411] rounded-2xl border border-dashed border-espresso/20 p-4 shadow-sm font-arabic text-[11px] leading-relaxed transition-all"
            >
              {/* Header */}
              <div className="text-center pb-3 border-b border-dashed border-espresso/25">
                <h3 className="text-sm font-extrabold tracking-tight">
                  {order.cafe_name}
                </h3>
                {order.branch_name && (
                  <p className="text-[10px] text-walnut">{order.branch_name}</p>
                )}
                <p className="mt-1.5 font-num text-[11px] font-bold">
                  {order.invoice_number}
                </p>
                {order.status !== 'completed' && order.status !== 'paid' && (
                  <p className="mt-1 inline-block px-2 py-0.5 rounded bg-[#FCEFE9] text-[#B4533C] font-bold text-[10px]">
                    {order.status === 'refunded'
                      ? 'فاتورة مستردة'
                      : order.status === 'cancelled'
                      ? 'فاتورة ملغاة'
                      : 'طلب قيد التجهيز'}
                  </p>
                )}
              </div>

              {/* Meta Details */}
              <div className="py-2.5 border-b border-dashed border-espresso/25 space-y-1 text-[10.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-walnut">التاريخ والوقت:</span>
                  <span className="font-num font-semibold" dir="ltr">
                    {order.created_at}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-walnut">الباريستا:</span>
                  <span className="font-bold">{order.barista_name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-walnut">نوع الطلب:</span>
                  <span className="font-bold">
                    {ORDER_TYPE_LABELS[order.order_type] || 'تيك أواي'}
                  </span>
                </div>
                {order.card_code && (
                  <div className="flex justify-between gap-2">
                    <span className="text-walnut">العميل / الكارت:</span>
                    <span className="font-bold">
                      {order.customer_name} ({order.card_code})
                    </span>
                  </div>
                )}
              </div>

              {/* Itemized List */}
              <div className="py-2.5 border-b border-dashed border-espresso/25 space-y-2">
                {order.items.map((item) => {
                  const modParts = [
                    item.modifiers?.size,
                    item.modifiers?.milk,
                    item.modifiers?.sugar,
                    item.modifiers?.extra_shot ? 'إكسترا شوت' : null,
                  ].filter(Boolean);

                  return (
                    <div key={item.id} className="space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold">
                          {item.quantity}× {item.name}
                        </span>
                        {item.is_free_reward ? (
                          <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EEF4EF] text-[#4A6B53] font-num font-extrabold text-[9.5px]">
                            <Gift className="w-2.5 h-2.5" />
                            0.00 EGP (هدية الولاء)
                          </span>
                        ) : (
                          <span className="shrink-0 font-num font-bold tabular-nums">
                            {item.line_total.toFixed(2)} ج.م
                          </span>
                        )}
                      </div>
                      {modParts.length > 0 && (
                        <p className="text-[9.5px] text-walnut pr-2">
                          {modParts.join(' · ')}
                        </p>
                      )}
                      {item.modifiers?.notes && (
                        <p className="text-[9.5px] text-walnut pr-2 italic">
                          ملاحظة: {item.modifiers.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Totals Breakdown */}
              <div className="py-2.5 border-b border-dashed border-espresso/25 space-y-1 text-[10.5px]">
                <div className="flex justify-between">
                  <span className="text-walnut">المجموع الفرعي:</span>
                  <span className="font-num tabular-nums">
                    {order.subtotal.toFixed(2)} ج.م
                  </span>
                </div>
                {order.discount_amount > 0 && (
                  <div className="flex justify-between text-[#4A6B53] font-semibold">
                    <span>
                      الخصم {order.discount_code ? `(${order.discount_code})` : ''}:
                    </span>
                    <span className="font-num tabular-nums">
                      -{order.discount_amount.toFixed(2)} ج.م
                    </span>
                  </div>
                )}
                {order.service_amount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-walnut">الخدمة (12%):</span>
                    <span className="font-num tabular-nums">
                      {order.service_amount.toFixed(2)} ج.م
                    </span>
                  </div>
                )}
                {order.tax_amount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-walnut">الضريبة (VAT):</span>
                    <span className="font-num tabular-nums">
                      {order.tax_amount.toFixed(2)} ج.م
                    </span>
                  </div>
                )}
                <div className="pt-1.5 mt-1 border-t border-espresso/15 flex justify-between text-xs font-extrabold">
                  <span>الإجمالي النهائي:</span>
                  <span className="font-num tabular-nums">
                    {order.total.toFixed(2)} ج.م
                  </span>
                </div>
                <div className="flex justify-between text-[10px] pt-0.5">
                  <span className="text-walnut">طريقة الدفع:</span>
                  <span className="font-bold">
                    {PAYMENT_LABELS[order.payment_method]}
                  </span>
                </div>
              </div>

              {/* Loyalty Stamps Progress + QR Code */}
              {order.card_code && (
                <div className="pt-3 text-center space-y-2">
                  {order.stamps_before !== null &&
                    order.stamps_after !== null && (
                      <div className="rounded-xl bg-[#F8F5F0] py-1.5 px-2.5 border border-espresso/10">
                        <p className="text-[10px] text-walnut">
                          رصيد أختام الولاء
                        </p>
                        <p className="text-xs font-extrabold font-num text-espresso">
                          {order.stamps_before}/{order.stamps_target || 10} ⬅{' '}
                          {order.stamps_after}/{order.stamps_target || 10}
                        </p>
                      </div>
                    )}

                  {cardUrl && (
                    <div className="flex flex-col items-center pt-1">
                      <QRCodeSVG
                        value={cardUrl}
                        size={paperWidth === '58mm' ? 92 : 108}
                        bgColor="#FFFFFF"
                        fgColor="#1A1411"
                        level="M"
                      />
                      <p className="mt-1 text-[9.5px] text-walnut">
                        امسح الرمز لمتابعة أختامك والمنيو الرقمي
                      </p>
                    </div>
                  )}
                </div>
              )}

              <p className="mt-3 pt-2 border-t border-dashed border-espresso/20 text-center text-[10px] text-walnut font-semibold">
                بالهنا والشفا · يسعدنا دائماً لقاؤك ☕
              </p>
            </div>
          </div>

          {/* Action Buttons (hidden on print) */}
          <div className="no-print mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="py-3 px-3 rounded-xl bg-espresso hover:bg-espresso-light text-oat text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5 text-caramel" />
              <span>طباعة الفاتورة</span>
            </button>

            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="py-3 px-3 rounded-xl bg-white hover:bg-linen text-espresso text-xs font-bold card-hairline flex items-center justify-center gap-1.5 transition"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-sage" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-caramel" />
              )}
              <span>{copied ? 'تم النسخ' : 'ملخص واتساب'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onNewOrder) {
                  onNewOrder();
                } else {
                  onClose();
                }
              }}
              className="py-3 px-3 rounded-xl bg-caramel hover:bg-caramel-dark text-oat text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isReprint ? 'إغلاق' : 'طلب جديد'}</span>
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
