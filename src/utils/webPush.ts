import { apiClient, unwrapResource } from '../api/client';
import { PWA_ASSETS } from '../config/pwaAssets';

export type DevicePlatform = 'android' | 'ios' | 'desktop' | 'unknown';

export function detectDevicePlatform(): DevicePlatform {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent || '';
  const isIPadOS =
    navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
  if (/iPhone|iPad|iPod/i.test(ua) || isIPadOS) {
    return 'ios';
  }
  if (/Android/i.test(ua)) {
    return 'android';
  }
  if (/Windows|Macintosh|Linux/i.test(ua)) {
    return 'desktop';
  }
  return 'unknown';
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = (window.navigator as { standalone?: boolean }).standalone === true;
  return Boolean(mq || iosStandalone);
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getVapidPublicKey(): Promise<string> {
  const envKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();
  if (envKey) return envKey;

  const res = await apiClient.get('/push/vapid-public-key');
  const data = unwrapResource<Record<string, any>>(res.data) ?? {};
  const key = String(data?.public_key ?? '');
  if (!key) {
    throw new Error('مفتاح إشعارات الخادم غير متوفر حالياً.');
  }
  return key;
}

export async function getRegisteredServiceWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration(PWA_ASSETS.SERVICE_WORKER_PATH);
  if (existing) {
    existing.update().catch(() => {});
    return existing;
  }
  return navigator.serviceWorker.register(PWA_ASSETS.SERVICE_WORKER_PATH, { scope: '/' });
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration(PWA_ASSETS.SERVICE_WORKER_PATH);
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeCardToWebPush(cardCode: string): Promise<{
  platform: DevicePlatform;
  total_devices: number;
}> {
  if (!isWebPushSupported()) {
    throw new Error('متصفحك الحالي لا يدعم إشعارات الويب.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('لم يتم منح إذن الإشعارات. يمكنك تفعيله من إعدادات المتصفح.');
  }

  const publicKey = await getVapidPublicKey();
  await getRegisteredServiceWorker();
  const readyReg = await navigator.serviceWorker.ready;

  const appServerKey = urlBase64ToUint8Array(publicKey) as unknown as BufferSource;
  let subscription = await readyReg.pushManager.getSubscription();
  if (!subscription) {
    try {
      subscription = await readyReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      });
    } catch (err: any) {
      // Recover cleanly on iOS/Android if a stale subscription exists with an old VAPID key
      if (err?.name === 'InvalidStateError') {
        const stale = await readyReg.pushManager.getSubscription();
        if (stale) {
          await stale.unsubscribe();
        }
        subscription = await readyReg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        });
      } else {
        throw err;
      }
    }
  }

  const json = subscription.toJSON();
  const platform = detectDevicePlatform();

  const res = await apiClient.post(
    `/cards/${encodeURIComponent(cardCode.trim())}/push-subscriptions`,
    {
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys?.p256dh,
        auth: json.keys?.auth,
      },
      platform,
      user_agent: navigator.userAgent,
    }
  );

  return {
    platform,
    total_devices: Number(res.data?.total_devices ?? 1),
  };
}

export async function unsubscribeCardFromWebPush(cardCode: string): Promise<void> {
  const sub = await getCurrentPushSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  try {
    await apiClient.delete(
      `/cards/${encodeURIComponent(cardCode.trim())}/push-subscriptions`,
      { data: { endpoint } }
    );
  } finally {
    await sub.unsubscribe();
  }
}
