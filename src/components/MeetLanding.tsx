import { apiUrl } from '../utils/backend.ts';
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Link2,
  Plus,
  Settings,
  Video,
  Volume2,
} from 'lucide-react';
import { MeetBrandLogo } from './MeetIcons.tsx';
import { formatMeetHeaderDate } from '../utils/persianTime.ts';
import { generateMeetCode, sanitizeRoomCode } from '../shared/roomLogic.ts';

interface MeetLandingProps {
  initialRoomCode?: string;
  onEnterLobby: (roomId: string, options: { asHost: boolean; title?: string }) => void;
  onOpenSettings: () => void;
}

const CAROUSEL_SLIDES = [
  {
    title: 'لینکی که می‌توانید به اشتراک بگذارید',
    description:
      'روی «جلسه جدید» کلیک کنید تا لینک اختصاصی کلاس مجازی خود را دریافت کرده و برای دانشجویان ارسال کنید.',
    accent: '#1a73e8',
    type: 'link' as const,
  },
  {
    title: 'ظرفیت بالا برای کلاس‌های ۱۰ نفر و بیشتر',
    description:
      'چیدمان هوشمند کاشی‌بندی خودکار، تخته سفید اختصاصی استاد و نظرسنجی زنده برای مدیریت کلاس‌های شلوغ.',
    accent: '#1e8e3e',
    type: 'grid' as const,
  },
  {
    title: 'کلاس خود را امن و منظم نگه دارید',
    description:
      'دانشجویان با بلند کردن دست و تایید استاد صحبت می‌کنند، دسترسی چت قابل مدیریت است و ورود جدید قفل می‌شود.',
    accent: '#e37400',
    type: 'shield' as const,
  },
];

export const MeetLanding: React.FC<MeetLandingProps> = ({
  initialRoomCode = '',
  onEnterLobby,
  onOpenSettings,
}) => {
  const [headerTime, setHeaderTime] = useState(() => formatMeetHeaderDate(new Date()));
  const [codeInput, setCodeInput] = useState(initialRoomCode);
  const [titleInput, setTitleInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [createdLinkModal, setCreatedLinkModal] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [codeError, setCodeError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeaderTime(formatMeetHeaderDate(new Date()));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const handleStartInstantMeeting = async () => {
    setMenuOpen(false);
    const title = titleInput.trim() || 'کلاس مجازی';
    try {
      const res = await fetch(apiUrl('/api/rooms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error('room-create-failed');
      const data = (await res.json()) as { roomId: string; title: string };
      onEnterLobby(data.roomId, { asHost: true, title: data.title });
      return;
    } catch {
      setCodeError('ساخت کلاس به سرور وصل نشد. تنظیم Redis در Vercel را بررسی کنید و دوباره تلاش کنید.');
    }
  };

  const handleCreateLaterLink = async () => {
    setMenuOpen(false);
    const title = titleInput.trim() || 'کلاس مجازی';
    let roomId = generateMeetCode();
    try {
      const res = await fetch(apiUrl('/api/rooms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error('room-create-failed');
      const data = (await res.json()) as { roomId: string };
      roomId = data.roomId;
    } catch {
      setCodeError('ساخت لینک کلاس ناموفق بود. اتصال Redis در Vercel را بررسی کنید.');
      return;
    }
    setCreatedLinkModal(roomId);
    setCopiedLink(false);
  };

  const handleJoinWithCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeRoomCode(codeInput);
    if (!cleaned) {
      setCodeError('لطفاً کد یا لینک معتبر کلاس را وارد کنید.');
      return;
    }
    setCodeError(null);
    onEnterLobby(cleaned, { asHost: false });
  };

  const slide = CAROUSEL_SLIDES[slideIndex] ?? CAROUSEL_SLIDES[0];

  const shareUrl = createdLinkModal
    ? `${window.location.origin}/?room=${createdLinkModal}`
    : '';

  const copyShareUrl = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
  };

  return (
    <div className="min-h-[100dvh] bg-white text-[#202124] flex flex-col">
      {/* Top Bar — Exact Google Meet Header */}
      <header className="w-full px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-4 border-b border-transparent">
        <div className="flex items-center gap-3 shrink-0">
          <MeetBrandLogo className="w-9 h-9" />
          <div className="flex items-baseline gap-1.5">
            <span className="text-[20px] sm:text-[22px] font-medium text-[#5f6368] tracking-tight whitespace-nowrap">
              کلاس مجازی
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-5 text-[#5f6368]">
          <span className="hidden sm:inline-block text-sm md:text-base font-normal tabular-nums whitespace-nowrap">
            {headerTime}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات صدا و افکت‌ها"
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#f1f3f4] text-[#5f6368] transition-colors"
            title="تنظیمات صدا و تصویر"
          >
            <Volume2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات کلاس مجازی"
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#f1f3f4] text-[#5f6368] transition-colors"
            title="تنظیمات"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Hero — Exact Google Meet Two-Column Split */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 md:px-12 lg:px-20 py-6 sm:py-8">
        <div className="w-full max-w-[1240px] grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Primary Action Column */}
          <div className="lg:col-span-6 flex flex-col items-start text-right">
            <h1 className="text-[32px] sm:text-[42px] leading-[1.28] font-normal text-[#202124] mb-5 text-balance">
              کلاس‌ها و جلسات تصویری با کیفیت بالا، اکنون برای همه
            </h1>
            <p className="text-[16px] sm:text-[18px] leading-[1.65] text-[#5f6368] mb-7 max-w-[540px]">
              ما سرویس <strong className="font-medium text-[#202124]">کلاس مجازی</strong> را با
              طراحی، آیکون‌ها و افکت‌های صوتی آشنا برای برگزاری کلاس‌های گروهی بالای ۱۰ نفر
              مهندسی کرده‌ایم.
            </p>

            {/* Optional class title input */}
            <div className="w-full max-w-[460px] mb-4">
              <label htmlFor="class-title-input" className="sr-only">
                عنوان کلاس (اختیاری)
              </label>
              <input
                id="class-title-input"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="عنوان کلاس (مثلاً: ریاضی مهندسی - جلسه ۵)"
                className="w-full h-11 px-4 rounded-lg border border-[#dadce0] text-sm text-[#202124] placeholder:text-[#80868b] focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] transition-colors"
              />
            </div>

            {/* New Meeting CTA + Join Input */}
            <div className="w-full flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="h-12 px-5 rounded-md bg-[#1a73e8] hover:bg-[#1557b0] active:bg-[#174ea6] text-white font-medium text-[15px] inline-flex items-center gap-2.5 shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <Video className="w-5 h-5" />
                  <span>جلسه جدید</span>
                </button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, scale: 0.95, y: -6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute right-0 top-14 z-30 w-64 bg-white rounded-lg shadow-[0_8px_24px_rgba(0,0,0,0.16)] border border-[#dadce0] py-2"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleCreateLaterLink}
                        className="w-full px-4 py-3 text-right text-sm text-[#202124] hover:bg-[#f1f3f4] flex items-center gap-3 transition-colors"
                      >
                        <Link2 className="w-5 h-5 text-[#5f6368]" />
                        <span>ایجاد جلسه برای بعد</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleStartInstantMeeting}
                        className="w-full px-4 py-3 text-right text-sm text-[#202124] hover:bg-[#f1f3f4] flex items-center gap-3 transition-colors"
                      >
                        <Plus className="w-5 h-5 text-[#5f6368]" />
                        <span>شروع کلاس فوری</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <form onSubmit={handleJoinWithCode} className="flex items-center gap-2 basis-full sm:basis-auto sm:flex-1 sm:min-w-[270px] max-w-[400px]">
                <div className="relative flex-1">
                  <Keyboard className="w-5 h-5 text-[#5f6368] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <label htmlFor="meeting-code-input" className="sr-only">
                    کد یا پیوند کلاس را وارد کنید
                  </label>
                  <input
                    id="meeting-code-input"
                    type="text"
                    dir={codeInput ? 'ltr' : 'rtl'}
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value);
                      if (codeError) setCodeError(null);
                    }}
                    placeholder="کد یا پیوند را وارد کنید"
                    className={`w-full h-12 pr-11 pl-3.5 rounded-md border border-[#80868b] text-[15px] text-[#202124] placeholder:text-[#5f6368] focus:outline-none focus:border-2 focus:border-[#1a73e8] ${
                      codeInput ? 'font-mono-code' : ''
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={!codeInput.trim()}
                  className={`h-12 px-4 rounded-md font-medium text-[15px] transition-colors whitespace-nowrap shrink-0 ${
                    codeInput.trim()
                      ? 'text-[#1a73e8] hover:bg-[#1a73e8]/10'
                      : 'text-[#80868b]/60'
                  }`}
                >
                  پیوستن
                </button>
              </form>
            </div>

            {codeError && (
              <p className="mt-2.5 text-sm text-[#d93025]">{codeError}</p>
            )}

            <div className="w-full max-w-[540px] border-t border-[#dadce0] mt-9 pt-5 flex flex-wrap items-center justify-between gap-2 text-sm text-[#5f6368]">
              <span>
                پشتیبانی کامل از <strong className="font-medium text-[#202124]">کلاس‌های ۱۰ تا ۱۰۰ نفر</strong> همزمان
              </span>
              <button
                type="button"
                onClick={handleStartInstantMeeting}
                className="text-[#1a73e8] hover:underline font-medium"
              >
                ورود سریع به عنوان استاد
              </button>
            </div>
          </div>

          {/* Right Carousel Visual — Exact Google Meet Circular Showcase */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="flex items-center justify-center gap-2 sm:gap-5 w-full">
              <button
                type="button"
                aria-label="اسلاید قبلی"
                onClick={() =>
                  setSlideIndex((prev) => (prev - 1 + CAROUSEL_SLIDES.length) % CAROUSEL_SLIDES.length)
                }
                className="w-11 h-11 rounded-full flex items-center justify-center text-[#5f6368] hover:bg-[#f1f3f4] transition-colors shrink-0"
              >
                <ChevronRight className="w-6 h-6" />
              </button>

              <div className="w-[220px] h-[220px] sm:w-[330px] sm:h-[330px] rounded-full bg-[#e8f0fe] flex items-center justify-center relative overflow-hidden shrink-0">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={slide.type}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="w-full h-full"
                  >
                    {slide.type === 'link' && (
                      <svg viewBox="0 0 260 260" className="w-full h-full" aria-hidden="true">
                        <circle cx="130" cy="130" r="115" fill="#d2e3fc" opacity="0.5" />
                        <rect x="44" y="74" width="172" height="112" rx="14" fill="#ffffff" stroke="#dadce0" strokeWidth="2" />
                        <rect x="62" y="96" width="84" height="52" rx="8" fill="#e8f0fe" />
                        <circle cx="104" cy="116" r="14" fill="#1a73e8" />
                        <path d="M84 146c4-11 36-11 40 0" fill="#1a73e8" />
                        <rect x="156" y="96" width="44" height="24" rx="6" fill="#34a853" opacity="0.2" />
                        <rect x="156" y="124" width="44" height="24" rx="6" fill="#fbbc04" opacity="0.3" />
                        <circle cx="192" cy="176" r="24" fill="#1a73e8" />
                        <path d="M184 176h16M192 168v16" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                    )}
                    {slide.type === 'grid' && (
                      <svg viewBox="0 0 260 260" className="w-full h-full" aria-hidden="true">
                        <circle cx="130" cy="130" r="115" fill="#ceead6" opacity="0.5" />
                        <rect x="42" y="64" width="176" height="132" rx="14" fill="#202124" />
                        <rect x="54" y="78" width="46" height="32" rx="5" fill="#1a73e8" />
                        <rect x="107" y="78" width="46" height="32" rx="5" fill="#34a853" />
                        <rect x="160" y="78" width="46" height="32" rx="5" fill="#e37400" />
                        <rect x="54" y="116" width="46" height="32" rx="5" fill="#9334e6" />
                        <rect x="107" y="116" width="46" height="32" rx="5" fill="#ea4335" />
                        <rect x="160" y="116" width="46" height="32" rx="5" fill="#00897b" />
                        <rect x="54" y="154" width="46" height="28" rx="5" fill="#3c4043" />
                        <rect x="107" y="154" width="46" height="28" rx="5" fill="#3c4043" />
                        <rect x="160" y="154" width="46" height="28" rx="5" fill="#3c4043" />
                      </svg>
                    )}
                    {slide.type === 'shield' && (
                      <svg viewBox="0 0 260 260" className="w-full h-full" aria-hidden="true">
                        <circle cx="130" cy="130" r="115" fill="#fef7e0" opacity="0.7" />
                        <path
                          d="M130 52l62 24v46c0 42-26 78-62 90-36-12-62-48-62-90V76l62-24z"
                          fill="#ffffff"
                          stroke="#1a73e8"
                          strokeWidth="4"
                        />
                        <path
                          d="M112 130l13 13 25-27"
                          fill="none"
                          stroke="#34a853"
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              <button
                type="button"
                aria-label="اسلاید بعدی"
                onClick={() => setSlideIndex((prev) => (prev + 1) % CAROUSEL_SLIDES.length)}
                className="w-11 h-11 rounded-full flex items-center justify-center text-[#5f6368] hover:bg-[#f1f3f4] transition-colors shrink-0"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={slide.title}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="mt-6 text-center max-w-[380px]"
              >
                <h2 className="text-[22px] font-normal text-[#202124] mb-2">{slide.title}</h2>
                <p className="text-sm leading-6 text-[#5f6368]">{slide.description}</p>
              </motion.div>
            </AnimatePresence>

            <div className="flex items-center gap-2 mt-4">
              {CAROUSEL_SLIDES.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`اسلاید ${idx + 1}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    idx === slideIndex ? 'bg-[#1a73e8]' : 'bg-[#dadce0] hover:bg-[#bdc1c6]'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Created Link Dialog — Exact Meet "Here's your joining info" Modal */}
      <AnimatePresence>
        {createdLinkModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="share-link-dialog-title"
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-[#dadce0]"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 id="share-link-dialog-title" className="text-lg font-medium text-[#202124]">
                  اطلاعات پیوستن به کلاس شما
                </h3>
                <button
                  type="button"
                  onClick={() => setCreatedLinkModal(null)}
                  className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center"
                  aria-label="بستن پنجره"
                >
                  ✕
                </button>
              </div>
              <p className="text-sm text-[#5f6368] mb-4 leading-6">
                این لینک را برای دانشجویان و شرکت‌کنندگان ارسال کنید تا مستقیماً وارد کلاس شوند:
              </p>
              <div className="bg-[#f1f3f4] rounded-lg px-3.5 py-3 flex items-center justify-between gap-2 mb-5">
                <span dir="ltr" className="text-sm font-mono-code text-[#202124] truncate">
                  {shareUrl}
                </span>
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="px-3 py-1.5 rounded-md bg-white border border-[#dadce0] text-xs font-medium text-[#1a73e8] hover:bg-[#e8f0fe] shrink-0"
                >
                  {copiedLink ? 'کپی شد' : 'کپی لینک'}
                </button>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreatedLinkModal(null)}
                  className="px-4 py-2 rounded-md text-sm font-medium text-[#5f6368] hover:bg-[#f1f3f4]"
                >
                  بستن
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = createdLinkModal;
                    setCreatedLinkModal(null);
                    onEnterLobby(id, { asHost: true, title: titleInput.trim() || 'کلاس مجازی' });
                  }}
                  className="px-5 py-2 rounded-md text-sm font-medium bg-[#1a73e8] text-white hover:bg-[#1557b0]"
                >
                  ورود به کلاس
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
