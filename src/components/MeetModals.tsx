import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Volume2, X } from 'lucide-react';
import type { BackgroundEffect, LayoutMode } from '../shared/types.ts';
import { meetSounds } from '../utils/meetSounds.ts';
import { toPersianDigits } from '../utils/persianTime.ts';

interface LayoutModalProps {
  open: boolean;
  layoutMode: LayoutMode;
  maxTiles: number;
  onChangeLayout: (mode: LayoutMode) => void;
  onChangeMaxTiles: (maxTiles: number) => void;
  onClose: () => void;
}

const TILE_STEPS = [6, 9, 16, 30, 49];

export const LayoutModal: React.FC<LayoutModalProps> = ({
  open,
  layoutMode,
  maxTiles,
  onChangeLayout,
  onChangeMaxTiles,
  onClose,
}) => {
  const modes: Array<{ id: LayoutMode; title: string; desc: string }> = [
    { id: 'auto', title: 'خودکار', desc: 'تنظیم هوشمند چیدمان بر اساس ارائه‌دهنده و تعداد افراد' },
    { id: 'tiled', title: 'کاشی‌بندی', desc: 'نمایش همزمان شرکت‌کنندگان تا ۴۹ کاشی در یک صفحه' },
    { id: 'spotlight', title: 'نمای متمرکز', desc: 'نمایش تمام‌صفحه سخنران فعال یا فرد پین‌شده' },
    { id: 'sidebar', title: 'نوار کناری', desc: 'سخنران اصلی در مرکز و بقیه دانشجویان در نوار کناری' },
  ];

  const stepIndex = Math.max(0, TILE_STEPS.indexOf(maxTiles));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="layout-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="w-full max-w-md bg-white text-[#202124] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#e8eaed] flex items-center justify-between">
              <div>
                <h3 id="layout-modal-title" className="text-lg font-medium">
                  تغییر چیدمان صفحه
                </h3>
                <p className="text-xs text-[#5f6368] mt-0.5">
                  انتخاب نحوه نمایش ۱۰+ شرکت‌کننده در کلاس
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن"
                className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-2.5">
                {modes.map((m) => (
                  <label
                    key={m.id}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      layoutMode === m.id
                        ? 'border-[#1a73e8] bg-[#e8f0fe]/45'
                        : 'border-[#dadce0] hover:bg-[#f8f9fa]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="layout-mode"
                      checked={layoutMode === m.id}
                      onChange={() => onChangeLayout(m.id)}
                      className="mt-1 accent-[#1a73e8]"
                    />
                    <div>
                      <p className="text-sm font-medium text-[#202124]">{m.title}</p>
                      <p className="text-xs text-[#5f6368] mt-0.5">{m.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="pt-4 border-t border-[#e8eaed]">
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="max-tiles-slider" className="text-sm font-medium text-[#202124]">
                    حداکثر کاشی‌ها در هر صفحه
                  </label>
                  <span className="text-sm font-medium text-[#1a73e8] tabular-nums">
                    {toPersianDigits(maxTiles)} نفر
                  </span>
                </div>
                <input
                  id="max-tiles-slider"
                  type="range"
                  min={0}
                  max={TILE_STEPS.length - 1}
                  step={1}
                  value={stepIndex}
                  onChange={(e) => onChangeMaxTiles(TILE_STEPS[Number(e.target.value)] ?? 16)}
                  className="w-full accent-[#1a73e8]"
                />
                <div className="flex justify-between text-[11px] text-[#5f6368] tabular-nums mt-1">
                  {TILE_STEPS.map((val) => (
                    <span key={val}>{toPersianDigits(val)}</span>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface SettingsModalProps {
  open: boolean;
  devices: MediaDeviceInfo[];
  selectedAudioInput: string;
  selectedVideoInput: string;
  bgEffect: BackgroundEffect;
  onSelectAudioInput: (deviceId: string) => void;
  onSelectVideoInput: (deviceId: string) => void;
  onChangeBgEffect: (effect: BackgroundEffect) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  devices,
  selectedAudioInput,
  selectedVideoInput,
  bgEffect,
  onSelectAudioInput,
  onSelectVideoInput,
  onChangeBgEffect,
  onClose,
}) => {
  const [soundsOn, setSoundsOn] = useState(() => meetSounds.isEnabled());
  const [volume, setVolume] = useState(() => meetSounds.getVolume());

  const audioInputs = devices.filter((d) => d.kind === 'audioinput');
  const videoInputs = devices.filter((d) => d.kind === 'videoinput');

  const handleToggleSounds = (checked: boolean) => {
    setSoundsOn(checked);
    meetSounds.setEnabled(checked);
    if (checked) meetSounds.play('micOn');
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    meetSounds.setVolume(val);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="w-full max-w-lg bg-white text-[#202124] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
          >
            <div className="px-6 py-4 border-b border-[#e8eaed] flex items-center justify-between">
              <h3 id="settings-modal-title" className="text-lg font-medium">
                تنظیمات صدا، تصویر و افکت‌های صوتی
              </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن تنظیمات"
            className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto meet-scroll">
          {/* Sound Effects Section */}
          <section className="p-4 rounded-xl bg-[#f8f9fa] border border-[#e8eaed] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-[#202124]">
                <Volume2 className="w-4 h-4 text-[#1a73e8]" />
                <span>افکت‌های صوتی کلاس مجازی</span>
              </div>
              <input
                type="checkbox"
                aria-label="فعال بودن افکت‌های صوتی"
                checked={soundsOn}
                onChange={(e) => handleToggleSounds(e.target.checked)}
                className="accent-[#1a73e8] w-4 h-4"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#5f6368] mb-1">
                <span>بلندی صدای افکت‌ها</span>
                <span className="tabular-nums">{toPersianDigits(Math.round(volume * 100))}٪</span>
              </div>
              <input
                type="range"
                aria-label="بلندی صدای افکت‌ها"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="w-full accent-[#1a73e8]"
              />
            </div>

            <div className="pt-1">
              <p className="text-xs text-[#5f6368] mb-2">پیش‌نمایش و تست افکت‌های صوتی:</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['join', 'ورود به کلاس'],
                    ['leave', 'خروج'],
                    ['micOn', 'روشن شدن صدا'],
                    ['handRaise', 'بلند کردن دست'],
                    ['micGranted', 'اجازه صحبت'],
                    ['chat', 'پیام چت'],
                    ['reaction', 'واکنش'],
                  ] as const
                ).map(([soundKey, label]) => (
                  <button
                    key={soundKey}
                    type="button"
                    onClick={() => meetSounds.play(soundKey)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#dadce0] hover:bg-[#e8f0fe] hover:border-[#1a73e8] text-xs font-medium text-[#3c4043] transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Devices */}
          <div className="space-y-3">
            <div>
              <label htmlFor="select-mic-device" className="block text-xs font-medium text-[#5f6368] mb-1.5">
                میکروفون
              </label>
              <select
                id="select-mic-device"
                value={selectedAudioInput}
                onChange={(e) => onSelectAudioInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#dadce0] text-sm bg-white"
              >
                {audioInputs.length === 0 ? (
                  <option value="">میکروفون پیش‌فرض سیستم</option>
                ) : (
                  audioInputs.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `میکروفون ${toPersianDigits(idx + 1)}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="select-cam-device" className="block text-xs font-medium text-[#5f6368] mb-1.5">
                دوربین
              </label>
              <select
                id="select-cam-device"
                value={selectedVideoInput}
                onChange={(e) => onSelectVideoInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#dadce0] text-sm bg-white"
              >
                {videoInputs.length === 0 ? (
                  <option value="">دوربین پیش‌فرض سیستم</option>
                ) : (
                  videoInputs.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `دوربین ${toPersianDigits(idx + 1)}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#5f6368] mb-1.5">
                جلوه پس‌زمینه دوربین
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['none', 'بدون افکت'],
                    ['blur-light', 'محو ملایم'],
                    ['blur-strong', 'محو قوی'],
                  ] as const
                ).map(([eff, label]) => (
                  <button
                    key={eff}
                    type="button"
                    onClick={() => onChangeBgEffect(eff)}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      bgEffect === eff
                        ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]'
                        : 'border-[#dadce0] text-[#3c4043] hover:bg-[#f1f3f4]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
