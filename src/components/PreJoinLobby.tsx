import { apiUrl } from '../utils/backend.ts';
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Settings, Sparkles } from 'lucide-react';
import type {
  ParticipantRole,
  RoomPreviewInfo,
  VisualEffectsConfig,
} from '../shared/types.ts';
import {
  MeetBrandLogo,
  MicIcon,
  MicOffIcon,
  PresentToAllIcon,
  VideoCamIcon,
  VideoCamOffIcon,
} from './MeetIcons.tsx';
import {
  VisualEffectsOverlay,
  getBackgroundBlurClass,
  getBackgroundStageClass,
  getVideoFilterCss,
} from './VisualEffectsOverlay.tsx';
import { getInitialChar, toPersianDigits } from '../utils/persianTime.ts';

interface PreJoinLobbyProps {
  roomId: string;
  initialTitle?: string;
  defaultAsHost?: boolean;
  defaultName?: string;
  micOn: boolean;
  camOn: boolean;
  visualEffects: VisualEffectsConfig;
  localStream: MediaStream | null;
  mediaError: string | null;
  audioLevel: number;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onOpenEffects: () => void;
  onOpenSettings: () => void;
  onBackHome: () => void;
  onJoin: (payload: { name: string; role: ParticipantRole; presentImmediately: boolean }) => void;
}

export const PreJoinLobby: React.FC<PreJoinLobbyProps> = ({
  roomId,
  initialTitle,
  defaultAsHost = false,
  defaultName = '',
  micOn,
  camOn,
  visualEffects,
  localStream,
  mediaError,
  audioLevel,
  onToggleMic,
  onToggleCam,
  onOpenEffects,
  onOpenSettings,
  onBackHome,
  onJoin,
}) => {
  const [name, setName] = useState(defaultName);
  const [role, setRole] = useState<ParticipantRole>(defaultAsHost ? 'host' : 'student');
  const [nameError, setNameError] = useState<string | null>(null);
  const [previewInfo, setPreviewInfo] = useState<RoomPreviewInfo | null>(null);
  const [cameraResolution, setCameraResolution] = useState<{ width: number; height: number } | null>(
    null,
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchPreview = async () => {
      try {
        const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(roomId)}`));
        if (res.ok && !cancelled) {
          const data = (await res.json()) as RoomPreviewInfo;
          setPreviewInfo(data);
        }
      } catch {
        // ignore network hiccup
      }
    };
    void fetchPreview();
    const interval = window.setInterval(fetchPreview, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [roomId]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (localStream && camOn) {
      videoEl.srcObject = localStream;
      const track = localStream.getVideoTracks()[0];
      const settings = track?.getSettings?.();
      if (settings?.width && settings?.height) {
        setCameraResolution({ width: settings.width, height: settings.height });
      }
    } else {
      videoEl.srcObject = null;
      setCameraResolution(null);
    }
  }, [localStream, camOn]);

  const syncVideoDimensions = () => {
    const el = videoRef.current;
    if (!el || !el.videoWidth || !el.videoHeight) return;
    setCameraResolution({ width: el.videoWidth, height: el.videoHeight });
  };

  const handleSubmit = (presentImmediately: boolean) => {
    const clean = name.trim();
    if (!clean) {
      setNameError('لطفاً نام و نام خانوادگی خود را وارد کنید.');
      return;
    }
    setNameError(null);
    onJoin({ name: clean, role, presentImmediately });
  };

  // با دوربین روشن، افکت‌ها داخل خود استریم اعمال شده‌اند؛ CSS فقط برای حالت آواتار است.
  const videoShown = camOn && !!localStream;
  const bgFilterClass = '';
  const stageBgClass = (!videoShown && getBackgroundStageClass(visualEffects.background)) || 'bg-[#202124]';
  const filterCss = videoShown ? '' : getVideoFilterCss(visualEffects.filter, visualEffects.studioLight);
  const hasAnyEffect =
    visualEffects.background !== 'none' ||
    visualEffects.filter !== 'normal' ||
    visualEffects.overlay !== 'none' ||
    visualEffects.studioLight;

  const roomTitle = previewInfo?.title || initialTitle || 'کلاس مجازی';
  const activeCount = previewInfo?.participantCount ?? 0;

  return (
    <div className="min-h-[100dvh] bg-white text-[#202124] flex flex-col">
      {/* Lobby Top Bar */}
      <header className="px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="بازگشت به صفحه اصلی"
            className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <MeetBrandLogo className="w-8 h-8" />
          <span className="text-lg sm:text-xl font-medium text-[#5f6368] whitespace-nowrap">کلاس مجازی</span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <span dir="ltr" className="text-xs sm:text-sm font-mono-code text-[#5f6368] bg-[#f1f3f4] px-2.5 sm:px-3 py-1.5 rounded-md">
            {roomId}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات دستگاه‌ها"
            className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Pre-Join Green Room */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-4 sm:py-6">
        <div className="w-full max-w-[1140px] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
          {/* Camera Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 flex flex-col gap-3"
          >
            <div
              className={`relative w-full aspect-video rounded-2xl overflow-hidden shadow-lg flex items-center justify-center transition-colors duration-300 ${stageBgClass}`}
            >
              {!videoShown && <VisualEffectsOverlay effects={visualEffects} />}

              {camOn && localStream ? (
                <div className="w-full h-full flex items-center justify-center relative z-[5] bg-[#18191b]/70 overflow-hidden">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={syncVideoDimensions}
                    onResize={syncVideoDimensions}
                    style={{
                      ...(filterCss ? { filter: filterCss } : undefined),
                      ...(cameraResolution
                        ? { aspectRatio: `${cameraResolution.width} / ${cameraResolution.height}` }
                        : undefined),
                    }}
                    className={`max-w-full max-h-full w-auto h-auto object-contain -scale-x-100 transition-all ${bgFilterClass}`}
                  />
                </div>
              ) : (
                <div
                  className="flex flex-col items-center justify-center gap-4 text-center px-6 relative z-[5]"
                  style={filterCss ? { filter: filterCss } : undefined}
                >
                  <motion.div
                    animate={
                      micOn && audioLevel > 0.15
                        ? { scale: [1, 1 + Math.min(0.12, audioLevel * 0.14), 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.2 }}
                    className="w-24 h-24 rounded-full bg-[#1a73e8] text-white text-4xl font-medium flex items-center justify-center shadow-md ring-4 ring-white/15"
                  >
                    {getInitialChar(name || 'شما')}
                  </motion.div>
                  <p className="text-sm text-[#e8eaed]">
                    {mediaError
                      ? mediaError
                      : camOn
                        ? 'دوربین در حال آماده‌سازی...'
                        : 'دوربین خاموش است'}
                  </p>
                </div>
              )}

              {/* Subtle top/bottom scrim */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 to-transparent z-10" />

              {/* Top-left active audio level meter */}
              <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 bg-[#202124]/80 px-2.5 py-1.5 rounded-full">
                {[0.2, 0.5, 0.8].map((threshold, idx) => (
                  <span
                    key={threshold}
                    className={`w-1.5 rounded-full transition-all duration-100 ${
                      micOn && audioLevel > threshold ? 'bg-[#8ab4f8]' : 'bg-[#9aa0a6]/50'
                    }`}
                    style={{ height: `${8 + idx * 4}px` }}
                  />
                ))}
              </div>

              {/* Floating Visual Effects Button */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onOpenEffects}
                aria-label="جلوه‌های بصری و انیمیشن‌ها"
                title="جلوه‌های بصری و فیلترها"
                className={`absolute bottom-4 left-4 z-20 h-11 px-3.5 rounded-full flex items-center gap-2 text-xs font-medium transition-colors ${
                  hasAnyEffect
                    ? 'bg-[#8ab4f8] text-[#202124] shadow-md'
                    : 'bg-[#202124]/75 text-white hover:bg-[#3c4043]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>{hasAnyEffect ? 'جلوه فعال' : 'جلوه‌ها و افکت'}</span>
              </motion.button>

              {/* Center Mic & Cam Controls */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-4">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onToggleMic}
                  aria-label={micOn ? 'خاموش کردن میکروفون' : 'روشن کردن میکروفون'}
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors shadow-md border ${
                    micOn
                      ? 'bg-[#202124]/60 hover:bg-[#3c4043]/90 border-white/40 text-white'
                      : 'bg-[#ea4335] hover:bg-[#d93025] border-transparent text-white'
                  }`}
                >
                  {micOn ? <MicIcon className="w-6 h-6" /> : <MicOffIcon className="w-6 h-6" />}
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onToggleCam}
                  aria-label={camOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors shadow-md border ${
                    camOn
                      ? 'bg-[#202124]/60 hover:bg-[#3c4043]/90 border-white/40 text-white'
                      : 'bg-[#ea4335] hover:bg-[#d93025] border-transparent text-white'
                  }`}
                >
                  {camOn ? <VideoCamIcon className="w-6 h-6" /> : <VideoCamOffIcon className="w-6 h-6" />}
                </motion.button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#5f6368]">
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#dadce0] hover:bg-[#f1f3f4] text-[#3c4043] font-medium transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>بررسی صدا و تصویر</span>
              </button>
              <span>افکت‌های صوتی استاندارد کلاس مجازی فعال است</span>
            </div>
          </motion.div>

          {/* Right Join Info Panel */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-stretch text-center lg:text-right">
            <p className="text-sm text-[#1a73e8] font-medium mb-1">{roomTitle}</p>
            <h1 className="text-[28px] font-normal text-[#202124] mb-3">
              آماده پیوستن هستید؟
            </h1>

            {/* Live Room Occupancy */}
            <div className="flex items-center justify-center lg:justify-start gap-3 mb-6 text-sm text-[#5f6368]">
              {activeCount > 0 && previewInfo?.participantsPreview ? (
                <>
                  <div className="flex -space-x-2 space-x-reverse">
                    {previewInfo.participantsPreview.map((p) => (
                      <div
                        key={p.id}
                        title={p.name}
                        className="w-7 h-7 rounded-full text-white text-xs font-medium flex items-center justify-center ring-2 ring-white"
                        style={{ backgroundColor: p.avatarColor }}
                      >
                        {getInitialChar(p.name)}
                      </div>
                    ))}
                  </div>
                  <span>{toPersianDigits(activeCount)} نفر در این کلاس حضور دارند</span>
                </>
              ) : (
                <span>هنوز کسی وارد کلاس نشده است — اولین نفر باشید</span>
              )}
            </div>

            {/* Name Input */}
            <div className="w-full mb-4 text-right">
              <label htmlFor="lobby-name-input" className="block text-xs font-medium text-[#5f6368] mb-1.5">
                نام و نام خانوادگی شما
              </label>
              <input
                id="lobby-name-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit(false);
                }}
                placeholder="مثلاً: استاد محمدی یا سارا حسینی"
                className="w-full h-12 px-4 rounded-lg border border-[#dadce0] text-[15px] text-[#202124] focus:outline-none focus:border-2 focus:border-[#1a73e8]"
              />
              {nameError && <p className="mt-1.5 text-xs text-[#d93025]">{nameError}</p>}
            </div>

            {/* Role Selector */}
            <div className="w-full mb-6 text-right">
              <span className="block text-xs font-medium text-[#5f6368] mb-1.5">
                نقش شما در کلاس
              </span>
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#f1f3f4] rounded-lg">
                <button
                  type="button"
                  onClick={() => setRole('student')}
                  className={`py-2 px-3 rounded-md text-sm font-medium transition-colors ${
                    role === 'student'
                      ? 'bg-white text-[#1a73e8] shadow-sm'
                      : 'text-[#5f6368] hover:text-[#202124]'
                  }`}
                >
                  دانشجو / شرکت‌کننده
                </button>
                <button
                  type="button"
                  onClick={() => setRole('host')}
                  className={`py-2 px-3 rounded-md text-sm font-medium transition-colors ${
                    role === 'host'
                      ? 'bg-white text-[#1a73e8] shadow-sm'
                      : 'text-[#5f6368] hover:text-[#202124]'
                  }`}
                >
                  استاد / میزبان
                </button>
              </div>
            </div>

            {role === 'student' && (
              <p className="w-full mb-4 text-xs text-[#5f6368] leading-5">
                میکروفون دانشجویان در ورود به کلاس بسته است و پس از بلند کردن دست و تایید استاد باز می‌شود.
              </p>
            )}

            {previewInfo?.isLocked && role !== 'host' && (
              <div className="w-full mb-4 px-4 py-2.5 rounded-lg bg-[#fce8e6] text-[#c5221f] text-xs">
                ورود شرکت‌کنندگان جدید به این کلاس توسط میزبان قفل شده است.
              </div>
            )}

            {/* Join CTAs */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="min-h-[48px] h-12 px-7 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium text-[15px] shadow-sm transition-colors whitespace-nowrap"
              >
                اکنون بپیوندید
              </button>
              {role === 'host' && (
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                  className="min-h-[48px] h-12 px-5 rounded-full border border-[#dadce0] hover:bg-[#f1f3f4] text-[#1a73e8] font-medium text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <PresentToAllIcon className="w-4 h-4" />
                  <span>ارائه صفحه</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
