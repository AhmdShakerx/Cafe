import React, { useEffect, useState } from 'react';
import { Bell, BellOff, CheckCircle2, Loader2, Share, Smartphone } from 'lucide-react';
import { extractApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import {
  detectDevicePlatform,
  getCurrentPushSubscription,
  isStandalonePwa,
  isWebPushSupported,
  subscribeCardToWebPush,
  unsubscribeCardFromWebPush,
} from '../utils/webPush';

interface PushNotificationCardProps {
  cardCode: string;
}

export const PushNotificationCard: React.FC<PushNotificationCardProps> = ({
  cardCode,
}) => {
  const { showToast } = useToast();
  const [platform] = useState(() => detectDevicePlatform());
  const [standalone] = useState(() => isStandalonePwa());
  const [supported] = useState(() => isWebPushSupported());

  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    getCurrentPushSubscription().then((sub) => {
      setSubscribed(Boolean(sub));
    });
  }, []);

  const isIosBrowserOutsidePwa = platform === 'ios' && !standalone;

  const handleEnable = async () => {
    if (isIosBrowserOutsidePwa) {
      setIosGuideOpen((v) => !v);
      return;
    }

    setBusy(true);
    try {
      const res = await subscribeCardToWebPush(cardCode);
      setSubscribed(true);
      showToast(
        'تم تفعيل الإشعارات بنجاح 🔔',
        res.total_devices > 1
          ? `ستصلك تنبيهات جاهزية طلبك والعروض على أجهزتك (${res.total_devices} أجهزة).`
          : 'سيصلك إشعار فوري أول ما الباريستا يبدأ يحضّر طلبك أو يجهز ☕',
        'success'
      );
    } catch (err) {
      showToast(
        'تعذّر تفعيل الإشعارات',
        extractApiError(err, 'تأكد من السماح بالإشعارات في المتصفح.'),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      await unsubscribeCardFromWebPush(cardCode);
      setSubscribed(false);
      showToast(
        'تم إيقاف الإشعارات على هذا الجهاز',
        'يمكنك إعادة تفعيلها في أي وقت بنقرة واحدة.',
        'info'
      );
    } catch (err) {
      showToast('تعذّر إيقاف الإشعارات', extractApiError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  // Hide only if truly unsupported on a non-iOS legacy browser
  if (!supported && !isIosBrowserOutsidePwa) {
    return null;
  }

  return (
    <div className="mt-3 rounded-2xl bg-white p-3.5 card-hairline shadow-card">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              subscribed
                ? 'bg-[#EEF4EF] text-sage'
                : 'bg-[#FDF6E9] text-caramel'
            }`}
          >
            {subscribed ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-espresso truncate">
              {subscribed
                ? 'إشعارات الطلبات والعروض مفعّلة'
                : 'فعّل إشعارات جاهزية طلبك ☕'}
            </p>
            <p className="text-[11px] text-walnut truncate">
              {subscribed
                ? 'سيصلك تنبيه فوري عند التحضير وعند جاهزية قهوتك'
                : isIosBrowserOutsidePwa
                ? 'لمستخدمي الآيفون: أضف الكارت للشاشة الرئيسية أولاً'
                : 'اعرف فوراً متى يجهز مشروبك على البار'}
            </p>
          </div>
        </div>

        {subscribed ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleDisable}
            className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-oat text-walnut hover:text-espresso text-[11px] font-bold card-hairline transition"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <BellOff className="w-3.5 h-3.5" />
            )}
            <span>إيقاف</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={handleEnable}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-espresso hover:bg-espresso-light text-oat text-[11px] font-extrabold transition"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-caramel" />
            ) : (
              <Bell className="w-3.5 h-3.5 text-caramel" />
            )}
            <span>{isIosBrowserOutsidePwa ? 'طريقة التفعيل' : 'تفعيل'}</span>
          </button>
        )}
      </div>

      {/* Concise iOS Add-to-Home-Screen Guide (iOS 16.4+ requires standalone PWA for Web Push) */}
      {isIosBrowserOutsidePwa && iosGuideOpen && (
        <div className="mt-3 pt-3 border-t border-espresso/[0.07] rounded-xl bg-oat/70 p-3 space-y-1.5 text-[11.5px] text-espresso">
          <div className="flex items-center gap-1.5 font-extrabold text-caramel">
            <Smartphone className="w-3.5 h-3.5" />
            <span>خطوات تفعيل الإشعارات على الآيفون (iOS 16.4+):</span>
          </div>
          <p className="text-walnut leading-relaxed">
            ١. اضغط على زر المشاركة{' '}
            <span className="inline-flex items-center gap-0.5 font-bold text-espresso">
              (Share <Share className="w-3 h-3 inline" />)
            </span>{' '}
            في أسفل متصفح Safari.
          </p>
          <p className="text-walnut leading-relaxed">
            ٢. اختر <strong className="text-espresso">«إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</strong>.
          </p>
          <p className="text-walnut leading-relaxed">
            ٣. افتح كارت قاف من الأيقونة على شاشتك واضغط <strong className="text-espresso">«تفعيل»</strong>.
          </p>
        </div>
      )}
    </div>
  );
};
