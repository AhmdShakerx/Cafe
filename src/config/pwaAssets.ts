/**
 * Centralized PWA, Web Push & Notification Asset Guardrails (QAF Specialty Coffee).
 *
 * CRITICAL PLATFORM RULES (DO NOT MIX THESE ASSETS):
 * 1. `PUSH_BADGE_PATH` (Android Web Push `badge`):
 *    MUST be a pure-white (#FFFFFF) monochrome alpha silhouette on a 100% transparent
 *    background (RGBA, alpha=0 corners). NEVER assign the full-color `cafe-logo-512.png`
 *    or any opaque square here — Android renders opaque images as a solid pale/white box.
 *
 * 2. `PUSH_ICON_PATH` (Web Push large `icon` & Android/Desktop notifications):
 *    Full-color brand square logo (512x512 PNG).
 *
 * 3. `APPLE_TOUCH_ICON_PATH` (iOS 16.4+ Standalone PWA Home Screen icon):
 *    Opaque 180x180 RGB PNG on warm espresso (#2C1E16) background so iOS never
 *    renders unwanted black transparent padding around the icon.
 */
export const PWA_ASSETS = {
  /** Android monochrome alpha silhouette (96x96 RGBA, white on transparent) */
  PUSH_BADGE_PATH: '/icons/cafe-badge-96.png',
  /** High-DPI monochrome silhouette (192x192 RGBA, white on transparent) */
  PUSH_BADGE_HIRES_PATH: '/icons/cafe-badge-192.png',
  /** Full-color brand logo for notification `icon` & manifest */
  PUSH_ICON_PATH: '/icons/cafe-logo-512.png',
  /** Opaque 180x180 warm-espresso icon for iPhone Home Screen PWA */
  APPLE_TOUCH_ICON_PATH: '/icons/apple-touch-icon.png',
  /** Service Worker registration path */
  SERVICE_WORKER_PATH: '/sw.js',
  /** Web App Manifest path */
  MANIFEST_PATH: '/manifest.webmanifest',
} as const;
