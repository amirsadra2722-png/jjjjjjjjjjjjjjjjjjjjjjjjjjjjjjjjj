import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Mic, MicOff, UserX } from 'lucide-react';
import type { BackgroundEffect, Participant, VisualEffectsConfig } from '../shared/types.ts';
import { MicIcon, MicOffIcon, PinIcon, RaiseHandIcon } from './MeetIcons.tsx';
import {
  VisualEffectsOverlay,
  getBackgroundBlurClass,
  getBackgroundStageClass,
  getVideoFilterCss,
} from './VisualEffectsOverlay.tsx';
import { getInitialChar } from '../utils/persianTime.ts';

interface ParticipantTileProps {
  participant: Participant;
  isLocal: boolean;
  isViewerHost: boolean;
  isPinned: boolean;
  stream?: MediaStream | null;
  bgEffect?: BackgroundEffect;
  visualEffects?: VisualEffectsConfig;
  compact?: boolean;
  onTogglePin: (participantId: string) => void;
  onHostMute?: (participantId: string) => void;
  onHostGrantMic?: (participantId: string) => void;
  onHostRevokeMic?: (participantId: string) => void;
  onHostRemove?: (participantId: string) => void;
}

export const ParticipantTile: React.FC<ParticipantTileProps> = ({
  participant,
  isLocal,
  isViewerHost,
  isPinned,
  stream,
  bgEffect = 'none',
  visualEffects,
  compact = false,
  onTogglePin,
  onHostMute,
  onHostGrantMic,
  onHostRevokeMic,
  onHostRemove,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraResolution, setCameraResolution] = useState<{ width: number; height: number } | null>(
    null,
  );
  const showVideo = Boolean(stream && (participant.camOn || participant.isPresenting));

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (showVideo && stream) {
      el.srcObject = stream;
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings?.();
      if (settings?.width && settings?.height) {
        setCameraResolution({ width: settings.width, height: settings.height });
      }
    } else {
      el.srcObject = null;
      setCameraResolution(null);
    }
  }, [showVideo, stream]);

  const syncVideoDimensions = () => {
    const el = videoRef.current;
    if (!el || !el.videoWidth || !el.videoHeight) return;
    setCameraResolution({ width: el.videoWidth, height: el.videoHeight });
  };

  const effectiveEffects: VisualEffectsConfig | null =
    isLocal && !participant.isPresenting
      ? visualEffects ?? {
          background: bgEffect,
          filter: 'normal',
          overlay: 'none',
          studioLight: false,
        }
      : null;

  // وقتی ویدیوی زنده نمایش داده می‌شود، افکت‌ها از قبل داخل خود استریم اعمال شده‌اند
  // (و بقیه هم آن را می‌بینند)؛ CSS فقط برای حالت آواتار (دوربین خاموش) استفاده می‌شود.
  const cssEffects = showVideo ? null : effectiveEffects;
  const blurClass = '';
  const stageBgClass = cssEffects
    ? getBackgroundStageClass(cssEffects.background) || 'bg-[#2c2e33]'
    : 'bg-[#2c2e33]';
  const filterCss = cssEffects
    ? getVideoFilterCss(cssEffects.filter, cssEffects.studioLight)
    : '';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      data-testid={`participant-tile-${participant.id}`}
      className={`group relative w-full h-full min-h-[104px] rounded-2xl overflow-hidden flex items-center justify-center select-none transition-shadow duration-200 ${stageBgClass} ${
        participant.isSpeaking && participant.micOn
          ? 'ring-2 ring-[#8ab4f8] shadow-[0_0_24px_rgba(138,180,248,0.22)]'
          : 'ring-1 ring-white/10'
      }`}
    >
      {/* Visual Effects Animated Particle & Lighting Layer */}
      {cssEffects && <VisualEffectsOverlay effects={cssEffects} compact={compact} />}

      {/* Video or Meet Avatar Stage */}
      {showVideo ? (
        <div className="w-full h-full flex items-center justify-center relative z-[5] bg-[#18191b]/75 overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isLocal}
            onLoadedMetadata={syncVideoDimensions}
            onResize={syncVideoDimensions}
            style={{
              ...(filterCss ? { filter: filterCss } : undefined),
              ...(cameraResolution && !participant.isPresenting
                ? { aspectRatio: `${cameraResolution.width} / ${cameraResolution.height}` }
                : undefined),
            }}
            className={`${
              participant.isPresenting
                ? 'w-full h-full object-contain bg-[#18191b]'
                : 'max-w-full max-h-full w-auto h-auto object-contain'
            } ${isLocal && !participant.isPresenting ? '-scale-x-100' : ''} ${blurClass}`}
          />
        </div>
      ) : (
        <div
          className="w-full h-full flex items-center justify-center relative z-[5]"
          style={filterCss ? { filter: filterCss } : undefined}
        >
          {/* Animated Speaking Concentric Halo */}
          {participant.isSpeaking && participant.micOn && (
            <>
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.9, opacity: 0.6 }}
                animate={{ scale: 1.55, opacity: 0 }}
                transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
                className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-[#8ab4f8]"
              />
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.9, opacity: 0.45 }}
                animate={{ scale: 1.35, opacity: 0 }}
                transition={{ duration: 1.2, delay: 0.35, repeat: Infinity, ease: 'easeOut' }}
                className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#8ab4f8]/25"
              />
            </>
          )}
          <motion.div
            animate={participant.isSpeaking && participant.micOn ? { scale: [1, 1.05, 1] } : { scale: 1 }}
            transition={{ duration: 0.65, repeat: participant.isSpeaking && participant.micOn ? Infinity : 0 }}
            className={`${
              compact ? 'w-14 h-14 text-xl' : 'w-20 h-20 sm:w-24 sm:h-24 text-3xl sm:text-4xl'
            } rounded-full text-white font-medium flex items-center justify-center shadow-md relative z-10`}
            style={{ backgroundColor: participant.avatarColor }}
          >
            {getInitialChar(participant.name)}
          </motion.div>
        </div>
      )}

      {/* Top-Right Mic & Permission Status */}
      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
        {!participant.micOn ? (
          <div
            className="w-7 h-7 rounded-full bg-[#202124]/80 text-white flex items-center justify-center backdrop-blur-xs"
            title="میکروفون بسته است"
          >
            <MicOffIcon className="w-4 h-4" />
          </div>
        ) : (
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
              participant.isSpeaking ? 'bg-[#1a73e8] text-white' : 'bg-[#202124]/65 text-[#8ab4f8]'
            }`}
            title="میکروفون روشن است"
          >
            <div className="flex items-center gap-[2px] h-3">
              {[0, 1, 2].map((bar) => (
                <span
                  key={bar}
                  className={`w-[2.5px] rounded-full bg-current ${
                    participant.isSpeaking ? 'h-3' : 'h-1.5'
                  }`}
                  style={
                    participant.isSpeaking
                      ? {
                          animation: `speakingWave 0.6s ease-in-out ${bar * 0.14}s infinite`,
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          </div>
        )}

        {participant.role === 'student' && participant.canSpeak && !compact && (
          <span className="px-2 py-0.5 rounded-full bg-[#1e8e3e]/90 text-white text-[10px] font-medium flex items-center gap-1">
            <MicIcon className="w-3 h-3" />
            <span>مجاز به صحبت</span>
          </span>
        )}
      </div>

      {/* Top-Left Hand Raised Badge */}
      <AnimatePresence>
        {participant.handRaised && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0, y: -6 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 bg-[#fdd663] text-[#202124] px-2.5 py-1 rounded-full text-xs font-medium shadow"
          >
            <RaiseHandIcon className="w-3.5 h-3.5" />
            {!compact && <span>دست بالا</span>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Center Hover Controls (Meet Floating Action Bar) */}
      <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-1 bg-[#202124]/90 backdrop-blur-sm px-2 py-1.5 rounded-full shadow-lg border border-white/10">
          <button
            type="button"
            onClick={() => onTogglePin(participant.id)}
            aria-label={isPinned ? `لغو پین ${participant.name}` : `پین کردن ${participant.name}`}
            title={isPinned ? 'لغو پین' : 'پین کردن در صفحه'}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              isPinned ? 'bg-[#8ab4f8] text-[#202124]' : 'text-white hover:bg-white/15'
            }`}
          >
            <PinIcon className="w-4 h-4" />
          </button>

          {isViewerHost && !isLocal && participant.role === 'student' && !participant.canSpeak && onHostGrantMic && (
            <button
              type="button"
              onClick={() => onHostGrantMic(participant.id)}
              aria-label={`اجازه صحبت به ${participant.name}`}
              title="اجازه صحبت"
              className="w-9 h-9 rounded-full text-[#81c995] hover:bg-[#34a853]/25 flex items-center justify-center transition-colors"
            >
              <Mic className="w-4 h-4" />
            </button>
          )}

          {isViewerHost && !isLocal && (participant.micOn || participant.canSpeak) && (
            <button
              type="button"
              onClick={() =>
                participant.canSpeak && onHostRevokeMic
                  ? onHostRevokeMic(participant.id)
                  : onHostMute?.(participant.id)
              }
              aria-label={`بستن و لغو صدای ${participant.name}`}
              title="لغو اجازه صحبت و بستن میکروفون"
              className="w-9 h-9 rounded-full text-white hover:bg-white/15 flex items-center justify-center transition-colors"
            >
              <MicOff className="w-4 h-4" />
            </button>
          )}

          {isViewerHost && !isLocal && onHostRemove && (
            <button
              type="button"
              onClick={() => onHostRemove(participant.id)}
              aria-label={`حذف ${participant.name} از کلاس`}
              title="اخراج از کلاس"
              className="w-9 h-9 rounded-full text-[#f28b82] hover:bg-[#ea4335]/20 flex items-center justify-center transition-colors"
            >
              <UserX className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Scrim & Participant Name */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 via-black/35 to-transparent z-10" />
      <div className="absolute bottom-2.5 right-3 left-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 min-w-0">
          {isPinned && <PinIcon className="w-3.5 h-3.5 text-[#8ab4f8] shrink-0" />}
          <span className="text-white text-xs sm:text-sm font-medium truncate drop-shadow-sm">
            {participant.name}
            {isLocal ? ' (شما)' : ''}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {showVideo && cameraResolution && !participant.isPresenting && !compact && (
            <span className="text-[10px] font-mono-code text-white/75">
              {cameraResolution.width}×{cameraResolution.height}
            </span>
          )}
          {participant.role === 'host' && (
            <span className="text-[11px] font-medium text-[#a8c7fa] bg-[#202124]/80 px-2 py-0.5 rounded">
              استاد
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
};
