import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RotateCcw, Sparkles, Sun, X } from 'lucide-react';
import type {
  BackgroundEffect,
  VideoFilter,
  VideoOverlayEffect,
  VisualEffectsConfig,
} from '../shared/types.ts';
import {
  VisualEffectsOverlay,
  getBackgroundStageClass,
  getVideoFilterCss,
} from './VisualEffectsOverlay.tsx';
import { getInitialChar } from '../utils/persianTime.ts';

interface VisualEffectsModalProps {
  open: boolean;
  effects: VisualEffectsConfig;
  userName?: string;
  onChangeEffects: (next: VisualEffectsConfig) => void;
  onClose: () => void;
}

const BACKGROUNDS: Array<{ id: BackgroundEffect; label: string; previewClass: string }> = [
  { id: 'none', label: 'بدون پس‌زمینه', previewClass: 'bg-[#3c4043]' },
  { id: 'blur-light', label: 'محو ملایم', previewClass: 'bg-[#5f6368]' },
  { id: 'blur-strong', label: 'محو قوی', previewClass: 'bg-[#202124]' },
  { id: 'classroom', label: 'کلاس مدرن', previewClass: 'bg-gradient-to-br from-[#1b3a4b] to-[#141e30]' },
  { id: 'library', label: 'کتابخانه گرم', previewClass: 'bg-gradient-to-br from-[#3b2618] to-[#1a1412]' },
  { id: 'aurora', label: 'شفق قطبی', previewClass: 'meet-aurora-bg' },
  { id: 'sunset', label: 'غروب استودیو', previewClass: 'bg-gradient-to-br from-[#4a1c40] via-[#89253e] to-[#3a6186]' },
];

const FILTERS: Array<{ id: VideoFilter; label: string; swatch: string }> = [
  { id: 'normal', label: 'طبیعی', swatch: 'bg-gradient-to-tr from-[#3c4043] to-[#8ab4f8]' },
  { id: 'warm', label: 'گرم استودیویی', swatch: 'bg-gradient-to-tr from-[#ea8600] to-[#fdd663]' },
  { id: 'cool', label: 'سرد سینمایی', swatch: 'bg-gradient-to-tr from-[#1a73e8] to-[#81d4fa]' },
  { id: 'vivid', label: 'رنگ‌های زنده', swatch: 'bg-gradient-to-tr from-[#ea4335] via-[#fbbc04] to-[#34a853]' },
  { id: 'bw', label: 'سیاه‌وسفید', swatch: 'bg-gradient-to-tr from-[#202124] to-[#bdc1c6]' },
];

const OVERLAYS: Array<{ id: VideoOverlayEffect; label: string; icon: string }> = [
  { id: 'none', label: 'بدون افکت', icon: '∅' },
  { id: 'sparkles', label: 'درخشش ستاره‌ها', icon: '✨' },
  { id: 'confetti', label: 'جشن کلاسی', icon: '🎉' },
  { id: 'snow', label: 'بارش برف', icon: '❄️' },
  { id: 'hearts', label: 'قلب‌های شناور', icon: '💖' },
  { id: 'studio-ring', label: 'نور رینگ', icon: '🔆' },
];

export const VisualEffectsModal: React.FC<VisualEffectsModalProps> = ({
  open,
  effects,
  userName = 'شما',
  onChangeEffects,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'backgrounds' | 'filters' | 'animations'>('backgrounds');

  const resetAll = () => {
    onChangeEffects({
      background: 'none',
      filter: 'normal',
      overlay: 'none',
      studioLight: false,
    });
  };

  const previewBgClass = getBackgroundStageClass(effects.background) || 'bg-[#202124]';
  const previewFilterCss = getVideoFilterCss(effects.filter, effects.studioLight);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="visual-effects-title"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="w-full max-w-xl bg-white text-[#202124] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[#e8eaed] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </span>
                <div>
                  <h3 id="visual-effects-title" className="text-lg font-medium">
                    جلوه‌های بصری و انیمیشن‌ها
                  </h3>
                  <p className="text-xs text-[#5f6368]">
                    پس‌زمینه، فیلتر رنگ و افکت‌های متحرک دوربین
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={resetAll}
                  title="بازنشانی جلوه‌ها"
                  className="h-9 px-3 rounded-full hover:bg-[#f1f3f4] text-xs font-medium text-[#5f6368] inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>حذف همه</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن جلوه‌های بصری"
                  className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto meet-scroll space-y-5">
              {/* Live Preview Stage */}
              <div
                className={`relative w-full h-44 rounded-2xl overflow-hidden flex items-center justify-center shadow-inner transition-colors duration-300 ${previewBgClass}`}
                style={previewFilterCss ? { filter: previewFilterCss } : undefined}
              >
                <VisualEffectsOverlay effects={effects} />
                <motion.div
                  animate={{ scale: [1, 1.03, 1] }}
                  transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-20 w-20 h-20 rounded-full bg-[#1a73e8] text-white text-3xl font-medium flex items-center justify-center shadow-lg ring-4 ring-white/20"
                >
                  {getInitialChar(userName)}
                </motion.div>
                <span className="absolute bottom-2.5 right-3 z-20 text-xs text-white/90 bg-black/45 px-2.5 py-1 rounded-full">
                  پیش‌نمایش زنده جلوه
                </span>
              </div>

              {/* Studio Light Switch */}
              <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#f8f9fa] border border-[#e8eaed]">
                <div className="flex items-center gap-2.5">
                  <Sun className="w-4 h-4 text-[#e37400]" />
                  <div>
                    <p className="text-sm font-medium text-[#202124]">نورپردازی استودیویی (Studio Light)</p>
                    <p className="text-xs text-[#5f6368]">افزایش شفافیت و روشنایی چهره در کلاس</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  aria-label="نورپردازی استودیویی"
                  checked={effects.studioLight}
                  onChange={(e) => onChangeEffects({ ...effects, studioLight: e.target.checked })}
                  className="accent-[#1a73e8] w-4 h-4"
                />
              </div>

              {/* Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#f1f3f4] rounded-xl">
                {(
                  [
                    ['backgrounds', 'پس‌زمینه'],
                    ['filters', 'فیلتر رنگ'],
                    ['animations', 'افکت‌های متحرک'],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                      activeTab === tabKey
                        ? 'bg-white text-[#1a73e8] shadow-sm'
                        : 'text-[#5f6368] hover:text-[#202124]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              {activeTab === 'backgrounds' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {BACKGROUNDS.map((bg) => {
                    const active = effects.background === bg.id;
                    return (
                      <motion.button
                        key={bg.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onChangeEffects({ ...effects, background: bg.id })}
                        className={`p-2 rounded-xl border text-right transition-colors ${
                          active
                            ? 'border-[#1a73e8] bg-[#e8f0fe]/55 ring-1 ring-[#1a73e8]'
                            : 'border-[#dadce0] hover:bg-[#f8f9fa]'
                        }`}
                      >
                        <div className={`w-full h-14 rounded-lg mb-2 ${bg.previewClass}`} />
                        <p className="text-xs font-medium text-[#202124] truncate">{bg.label}</p>
                      </motion.button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'filters' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {FILTERS.map((flt) => {
                    const active = effects.filter === flt.id;
                    return (
                      <motion.button
                        key={flt.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onChangeEffects({ ...effects, filter: flt.id })}
                        className={`p-3 rounded-xl border flex items-center gap-3 transition-colors ${
                          active
                            ? 'border-[#1a73e8] bg-[#e8f0fe]/55 ring-1 ring-[#1a73e8]'
                            : 'border-[#dadce0] hover:bg-[#f8f9fa]'
                        }`}
                      >
                        <span className={`w-8 h-8 rounded-full shrink-0 ${flt.swatch}`} />
                        <span className="text-xs font-medium text-[#202124]">{flt.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'animations' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {OVERLAYS.map((ov) => {
                    const active = effects.overlay === ov.id;
                    return (
                      <motion.button
                        key={ov.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onChangeEffects({ ...effects, overlay: ov.id })}
                        className={`p-3.5 rounded-xl border flex flex-col items-center justify-center gap-2 transition-colors ${
                          active
                            ? 'border-[#1a73e8] bg-[#e8f0fe]/55 ring-1 ring-[#1a73e8]'
                            : 'border-[#dadce0] hover:bg-[#f8f9fa]'
                        }`}
                      >
                        <span className="text-2xl">{ov.icon}</span>
                        <span className="text-xs font-medium text-[#202124]">{ov.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
