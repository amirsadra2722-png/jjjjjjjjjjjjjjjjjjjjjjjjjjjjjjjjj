import React from 'react';
import type { BackgroundEffect, VideoFilter, VideoOverlayEffect, VisualEffectsConfig } from '../shared/types.ts';

export function getVideoFilterCss(filter: VideoFilter, studioLight: boolean): string {
  const parts: string[] = [];
  if (filter === 'warm') parts.push('sepia(0.24) saturate(1.18) brightness(1.04)');
  else if (filter === 'cool') parts.push('hue-rotate(12deg) saturate(1.08) contrast(1.06)');
  else if (filter === 'bw') parts.push('grayscale(1) contrast(1.12)');
  else if (filter === 'vivid') parts.push('saturate(1.45) contrast(1.08)');

  if (studioLight) parts.push('brightness(1.12) contrast(1.04)');
  return parts.join(' ');
}

export function getBackgroundBlurClass(bg: BackgroundEffect): string {
  if (bg === 'blur-light') return 'blur-[2px] scale-[1.02]';
  if (bg === 'blur-strong') return 'blur-[6px] scale-[1.04]';
  return '';
}

export function getBackgroundStageClass(bg: BackgroundEffect): string {
  switch (bg) {
    case 'classroom':
      return 'bg-gradient-to-br from-[#1b3a4b] via-[#243b55] to-[#141e30]';
    case 'library':
      return 'bg-gradient-to-br from-[#3b2618] via-[#2b1e16] to-[#1a1412]';
    case 'aurora':
      return 'meet-aurora-bg';
    case 'sunset':
      return 'bg-gradient-to-br from-[#4a1c40] via-[#89253e] to-[#3a6186]';
    default:
      return '';
  }
}

const SPARKLES = Array.from({ length: 16 }, (_, i) => ({
  id: i,
  left: `${6 + ((i * 19) % 88)}%`,
  top: `${8 + ((i * 23) % 80)}%`,
  delay: `${(i % 6) * 0.45}s`,
  duration: `${1.8 + (i % 4) * 0.45}s`,
  size: i % 3 === 0 ? 12 : 8,
}));

const FALLING_PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${4 + ((i * 17) % 92)}%`,
  delay: `${(i % 7) * 0.4}s`,
  duration: `${3.2 + (i % 5) * 0.6}s`,
  color: ['#1a73e8', '#ea4335', '#fbbc04', '#34a853', '#a8c7fa', '#f472b6'][i % 6],
}));

interface VisualEffectsOverlayProps {
  effects: VisualEffectsConfig;
  compact?: boolean;
}

export const VisualEffectsOverlay: React.FC<VisualEffectsOverlayProps> = ({
  effects,
  compact = false,
}) => {
  const overlay: VideoOverlayEffect = effects.overlay;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
      {/* Virtual Environment Subtle Texture */}
      {effects.background === 'classroom' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.28) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />
      )}

      {effects.background === 'library' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_75%_20%,rgba(251,188,4,0.35),transparent_55%)]"
        />
      )}

      {/* Studio Ring Light */}
      {(effects.studioLight || overlay === 'studio-ring') && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.18)_0%,rgba(255,255,255,0.04)_48%,rgba(0,0,0,0.35)_100%)] ring-inset ring-1 ring-white/20"
        />
      )}

      {/* Sparkles Effect */}
      {overlay === 'sparkles' &&
        SPARKLES.slice(0, compact ? 8 : 16).map((s) => (
          <span
            key={s.id}
            aria-hidden="true"
            className="meet-sparkle-dot absolute rounded-full bg-[#fde047] shadow-[0_0_8px_rgba(253,224,71,0.85)]"
            style={{
              left: s.left,
              top: s.top,
              width: `${s.size}px`,
              height: `${s.size}px`,
              animationDelay: s.delay,
              animationDuration: s.duration,
            }}
          />
        ))}

      {/* Confetti Effect */}
      {overlay === 'confetti' &&
        FALLING_PARTICLES.slice(0, compact ? 10 : 18).map((p) => (
          <span
            key={p.id}
            aria-hidden="true"
            className="meet-confetti-piece absolute -top-3 rounded-xs"
            style={{
              left: p.left,
              width: compact ? '6px' : '8px',
              height: compact ? '10px' : '13px',
              backgroundColor: p.color,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}

      {/* Snow Effect */}
      {overlay === 'snow' &&
        FALLING_PARTICLES.slice(0, compact ? 10 : 18).map((p) => (
          <span
            key={p.id}
            aria-hidden="true"
            className="meet-snow-flake absolute -top-3 rounded-full bg-white/85"
            style={{
              left: p.left,
              width: compact ? '5px' : '7px',
              height: compact ? '5px' : '7px',
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}

      {/* Floating Hearts Effect */}
      {overlay === 'hearts' &&
        FALLING_PARTICLES.slice(0, compact ? 6 : 12).map((p) => (
          <span
            key={p.id}
            aria-hidden="true"
            className="meet-heart-rise absolute -bottom-4 text-sm sm:text-base opacity-85"
            style={{
              left: p.left,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          >
            {p.id % 2 === 0 ? '💖' : '✨'}
          </span>
        ))}
    </div>
  );
};
