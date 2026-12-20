import React from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Lock, Wifi } from 'lucide-react';
import { NotificationPreviewPayload } from '../utils/notificationTemplates';

interface IPhoneLockScreenPreviewProps {
  preview: NotificationPreviewPayload;
  caption?: string;
}

export const IPhoneLockScreenPreview: React.FC<IPhoneLockScreenPreviewProps> = ({
  preview,
  caption = 'معاينة الإشعار على شاشة قفل الآيفون قبل الإرسال',
}) => {
  return (
    <div dir="rtl" className="w-full">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-walnut">{caption}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-linen px-2.5 py-0.5 text-[10px] font-bold text-espresso font-num">
          iOS Lock Screen
        </span>
      </div>

      {/* Tactile iPhone Lock Screen Frame */}
      <div className="relative overflow-hidden rounded-[28px] bg-espresso-deep p-4 sm:p-5 text-oat shadow-wallet border border-espresso/20">
        {/* Warm specialty coffee blurred wallpaper aura */}
        <div
          className="pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full opacity-40 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #C06C3E 0%, transparent 70%)',
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full opacity-30 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #4A6B53 0%, transparent 70%)',
          }}
        />
        <div className="grain-overlay pointer-events-none absolute inset-0" />

        {/* iOS Status Bar */}
        <div
          dir="ltr"
          className="relative z-10 flex items-center justify-between text-[10px] font-num font-semibold text-oat/80 mb-3"
        >
          <span>9:41</span>
          <div className="h-4 w-16 rounded-full bg-black/55" />
          <div className="flex items-center gap-1.5">
            <Wifi className="w-3 h-3" />
            <div className="h-2.5 w-5 rounded-[3px] border border-oat/70 p-[1px]">
              <div className="h-full w-4/5 rounded-[1px] bg-oat" />
            </div>
          </div>
        </div>

        {/* Lock Screen Clock */}
        <div className="relative z-10 text-center mb-4">
          <Lock className="w-3 h-3 mx-auto text-oat/65 mb-1" />
          <p className="text-[11px] font-medium text-oat/75">
            السبت، ١٩ ديسمبر
          </p>
          <p className="text-3xl font-extrabold font-num tracking-tight text-oat leading-none mt-0.5">
            09:41
          </p>
        </div>

        {/* Frosted Glass iOS Notification Card */}
        <motion.div
          key={`${preview.title}-${preview.body}`}
          initial={{ opacity: 0.7, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          style={{
            backgroundColor: 'rgba(255, 252, 248, 0.9)',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
            boxShadow: '0 10px 28px rgba(18, 10, 6, 0.35)',
            border: '1px solid rgba(255, 255, 255, 0.45)',
          }}
          className="relative z-10 rounded-[20px] p-3.5 text-espresso"
        >
          <div className="flex items-start gap-3">
            {/* Square Café Logo Icon */}
            <img
              src={preview.icon || '/cafe-logo-square.svg'}
              alt={preview.app_name}
              className="h-10 w-10 rounded-[11px] shrink-0 shadow-sm object-cover"
            />

            <div className="min-w-0 flex-1 text-right">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-walnut truncate">
                  {preview.app_name}
                </span>
                <span className="text-[10px] font-medium text-walnut/75 shrink-0">
                  {preview.timestamp || 'الآن'}
                </span>
              </div>

              <p className="mt-0.5 text-[13px] font-extrabold text-espresso leading-snug">
                {preview.title}
              </p>
              <p className="mt-0.5 text-[11.5px] font-medium text-espresso/80 leading-relaxed">
                {preview.body}
              </p>
            </div>

            {preview.image && (
              <img
                src={preview.image}
                alt="صورة العرض"
                className="h-11 w-11 rounded-xl object-cover shrink-0 border border-espresso/10"
              />
            )}
          </div>
        </motion.div>

        {/* Deep Link Indicator */}
        <div className="relative z-10 mt-3 flex items-center justify-center">
          <span
            dir="ltr"
            className="inline-flex items-center gap-1.5 rounded-full bg-oat/10 px-3 py-1 text-[10px] font-num text-oat/80 border border-oat/15"
          >
            <ExternalLink className="w-3 h-3 text-caramel" />
            <span>Deep Link: {preview.deep_link}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
