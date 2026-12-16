import { useEffect, useRef, useState } from 'react';
import type { VisualEffectsConfig } from '../shared/types.ts';
import { createEffectsPipeline, hasAnyEffect } from '../utils/effectsPipeline.ts';

/**
 * اگر افکتی فعال باشد، تصویر دوربین را از canvas رد می‌کند و استریم جدید می‌دهد.
 * بدون افکت، همان استریم اصلی برمی‌گردد (بدون مصرف CPU اضافه).
 */
export function useEffectsStream(
  source: MediaStream | null,
  effects: VisualEffectsConfig,
  enabled: boolean,
): MediaStream | null {
  const effectsRef = useRef(effects);
  effectsRef.current = effects;

  const active =
    enabled && !!source && source.getVideoTracks().length > 0 && hasAnyEffect(effects);

  const [processed, setProcessed] = useState<{ source: MediaStream; stream: MediaStream } | null>(null);

  useEffect(() => {
    if (!active || !source) {
      setProcessed(null);
      return;
    }
    const pipeline = createEffectsPipeline(source, () => effectsRef.current);
    if (!pipeline) {
      setProcessed(null);
      return;
    }
    setProcessed({ source, stream: pipeline.stream });
    return () => pipeline.destroy();
  }, [active, source]);

  if (active && processed && processed.source === source) return processed.stream;
  return source;
}
