import type { BackgroundEffect, VisualEffectsConfig } from '../shared/types.ts';

/**
 * پردازش واقعی تصویر دوربین: جداسازی فرد از پس‌زمینه (MediaPipe)، محو پس‌زمینه،
 * پس‌زمینه‌ی مجازی، فیلتر رنگ، نور استودیو و افکت‌های متحرک روی canvas.
 * خروجی یک MediaStream است که هم در پیش‌نمایش و هم برای بقیه‌ی شرکت‌کننده‌ها ارسال می‌شود.
 * همه‌ی فایل‌های مدل از دامنه‌ی خود پروژه (/mediapipe) لود می‌شوند.
 */

type SegmentationResults = { image: CanvasImageSource; segmentationMask: CanvasImageSource };
interface SelfieSegmentationLike {
  setOptions(o: { modelSelection: number; selfieMode?: boolean }): void;
  onResults(cb: (r: SegmentationResults) => void): void;
  send(i: { image: HTMLVideoElement }): Promise<void>;
  initialize(): Promise<void>;
  close(): Promise<void>;
}
type SegmentationCtor = new (cfg: { locateFile: (file: string) => string }) => SelfieSegmentationLike;

const ASSET_BASE = '/mediapipe/selfie_segmentation/';
let scriptPromise: Promise<SegmentationCtor> | null = null;

function loadSegmentationCtor(): Promise<SegmentationCtor> {
  const existing = (window as unknown as { SelfieSegmentation?: SegmentationCtor }).SelfieSegmentation;
  if (existing) return Promise.resolve(existing);
  if (!scriptPromise) {
    scriptPromise = new Promise<SegmentationCtor>((resolve, reject) => {
      const el = document.createElement('script');
      el.src = `${ASSET_BASE}selfie_segmentation.js`;
      el.async = true;
      el.onload = () => {
        const ctor = (window as unknown as { SelfieSegmentation?: SegmentationCtor }).SelfieSegmentation;
        if (ctor) resolve(ctor);
        else reject(new Error('SelfieSegmentation not found'));
      };
      el.onerror = () => reject(new Error('failed to load segmentation script'));
      document.head.appendChild(el);
    }).catch((err) => {
      scriptPromise = null;
      throw err;
    });
  }
  return scriptPromise;
}

export function needsSegmentation(bg: BackgroundEffect): boolean {
  return bg !== 'none';
}

export function hasAnyEffect(e: VisualEffectsConfig): boolean {
  return e.background !== 'none' || e.filter !== 'normal' || e.overlay !== 'none' || e.studioLight;
}

function cssFilter(e: VisualEffectsConfig): string {
  const parts: string[] = [];
  if (e.filter === 'warm') parts.push('sepia(0.24) saturate(1.18) brightness(1.04)');
  else if (e.filter === 'cool') parts.push('hue-rotate(12deg) saturate(1.08) contrast(1.06)');
  else if (e.filter === 'bw') parts.push('grayscale(1) contrast(1.12)');
  else if (e.filter === 'vivid') parts.push('saturate(1.45) contrast(1.08)');
  if (e.studioLight) parts.push('brightness(1.12) contrast(1.04)');
  return parts.join(' ') || 'none';
}

interface Particle {
  x: number; y: number; vx: number; vy: number; size: number; phase: number; color: string; rot: number;
}

const CONFETTI_COLORS = ['#1a73e8', '#ea4335', '#fbbc04', '#34a853', '#a8c7fa', '#f472b6'];

function makeParticle(kind: string, w: number, h: number, scatter: boolean): Particle {
  const rnd = Math.random;
  const base = Math.min(w, h);
  const p: Particle = {
    x: rnd() * w, y: scatter ? rnd() * h : -20, vx: 0, vy: 0,
    size: 6, phase: rnd() * Math.PI * 2, color: '#fff', rot: rnd() * Math.PI,
  };
  if (kind === 'snow') {
    p.size = base * (0.006 + rnd() * 0.008); p.vy = base * (0.0012 + rnd() * 0.0016); p.vx = (rnd() - 0.5) * base * 0.0008;
  } else if (kind === 'confetti') {
    p.size = base * (0.014 + rnd() * 0.01); p.vy = base * (0.002 + rnd() * 0.003); p.vx = (rnd() - 0.5) * base * 0.002;
    p.color = CONFETTI_COLORS[Math.floor(rnd() * CONFETTI_COLORS.length)];
  } else if (kind === 'hearts') {
    p.size = base * (0.04 + rnd() * 0.03); p.vy = -base * (0.0018 + rnd() * 0.0022); p.vx = (rnd() - 0.5) * base * 0.0006;
    p.y = scatter ? rnd() * h : h + 20;
  } else if (kind === 'sparkles') {
    p.size = base * (0.008 + rnd() * 0.012); p.x = rnd() * w; p.y = rnd() * h;
  }
  return p;
}

function drawVirtualBackground(ctx: CanvasRenderingContext2D, bg: BackgroundEffect, w: number, h: number, t: number) {
  if (bg === 'classroom') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1b3a4b'); g.addColorStop(0.5, '#243b55'); g.addColorStop(1, '#141e30');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // تخته‌ی کلاس
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(w * 0.12, h * 0.12, w * 0.5, h * 0.34);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = Math.max(2, w * 0.004);
    ctx.strokeRect(w * 0.12, h * 0.12, w * 0.5, h * 0.34);
    // پنجره‌ی نورگیر
    const win = ctx.createLinearGradient(w * 0.74, 0, w * 0.94, h * 0.5);
    win.addColorStop(0, 'rgba(180,220,255,0.30)'); win.addColorStop(1, 'rgba(180,220,255,0.06)');
    ctx.fillStyle = win; ctx.fillRect(w * 0.74, h * 0.1, w * 0.2, h * 0.38);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(w * 0.84 - 1, h * 0.1, 2, h * 0.38);
    ctx.fillRect(w * 0.74, h * 0.29 - 1, w * 0.2, 2);
    // کف
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, h * 0.84, w, h * 0.16);
  } else if (bg === 'library') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#3b2618'); g.addColorStop(0.55, '#2b1e16'); g.addColorStop(1, '#1a1412');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const colors = ['#7a3b2e', '#a0662f', '#4f5d3a', '#3d4f6b', '#8a6d3b', '#5b3a52'];
    for (let shelf = 0; shelf < 3; shelf++) {
      const y0 = h * (0.08 + shelf * 0.3);
      const sh = h * 0.24;
      let x = w * 0.02; let i = shelf * 7;
      while (x < w * 0.98) {
        const bw = w * (0.012 + ((i * 37) % 10) * 0.0016);
        const bh = sh * (0.62 + ((i * 53) % 10) * 0.035);
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x, y0 + sh - bh, bw, bh);
        x += bw + w * 0.002; i++;
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#120d0a'; ctx.fillRect(0, y0 + sh, w, h * 0.012);
    }
    const warm = ctx.createRadialGradient(w * 0.75, h * 0.2, 0, w * 0.75, h * 0.2, w * 0.6);
    warm.addColorStop(0, 'rgba(251,188,4,0.28)'); warm.addColorStop(1, 'rgba(251,188,4,0)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, w, h);
  } else if (bg === 'aurora') {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h);
    const bands = [['#1e3a8a', 0.0], ['#0d9488', 2.1], ['#312e81', 4.2]] as const;
    for (const [color, off] of bands) {
      ctx.globalAlpha = 0.55;
      const cx = w * (0.5 + 0.35 * Math.sin(t * 0.0003 + off));
      const cy = h * (0.45 + 0.2 * Math.cos(t * 0.00025 + off));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.55);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(15,23,42,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
  } else if (bg === 'sunset') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3a6186'); g.addColorStop(0.55, '#89253e'); g.addColorStop(1, '#4a1c40');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const sun = ctx.createRadialGradient(w * 0.5, h * 0.62, 0, w * 0.5, h * 0.62, h * 0.38);
    sun.addColorStop(0, 'rgba(255,214,140,0.95)'); sun.addColorStop(0.35, 'rgba(255,140,100,0.45)'); sun.addColorStop(1, 'rgba(255,120,100,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#202124'; ctx.fillRect(0, 0, w, h);
  }
}

export interface EffectsPipeline {
  stream: MediaStream;
  destroy: () => void;
}

export function createEffectsPipeline(
  source: MediaStream,
  getEffects: () => VisualEffectsConfig,
): EffectsPipeline | null {
  const videoTrack = source.getVideoTracks()[0];
  if (!videoTrack || typeof document === 'undefined') return null;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([videoTrack]);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx || typeof canvas.captureStream !== 'function') return null;
  const supportsFilter = 'filter' in ctx;

  // بوم کوچک برای محو سریع و سازگار با همه‌ی مرورگرها (از جمله سافاری)
  const small = document.createElement('canvas');
  const sctx = small.getContext('2d');
  // بوم موقت برای ترکیب فرد + ماسک
  const person = document.createElement('canvas');
  const pctx = person.getContext('2d');
  if (!sctx || !pctx) return null;

  let destroyed = false;
  let segmenter: SelfieSegmentationLike | null = null;
  let segReady = false;
  let segFailed = false;
  let busy = false;
  let timer = 0;
  let particles: Particle[] = [];
  let particleKind = '';
  let lastMask: CanvasImageSource | null = null;

  const resize = () => {
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 360;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      person.width = w; person.height = h;
      small.width = Math.max(32, Math.round(w / 14));
      small.height = Math.max(18, Math.round(h / 14));
      particles = [];
    }
  };

  const drawBlurredVideo = (strong: boolean) => {
    const k = strong ? 1 : 0.55;
    small.width = Math.max(24, Math.round((canvas.width / 14) * k));
    small.height = Math.max(14, Math.round((canvas.height / 14) * k));
    sctx.drawImage(video, 0, 0, small.width, small.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  };

  const drawOverlays = (e: VisualEffectsConfig, w: number, h: number, t: number) => {
    if (e.studioLight || e.overlay === 'studio-ring') {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
      g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.6, 'rgba(255,255,255,0.02)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    if (e.overlay === 'studio-ring') {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(3, w * 0.006);
      ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = w * 0.02;
      ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - ctx.lineWidth * 2, h - ctx.lineWidth * 2);
      ctx.shadowBlur = 0;
      return;
    }
    const kind = e.overlay;
    if (kind === 'none') { particles = []; particleKind = ''; return; }
    if (kind !== particleKind) {
      particleKind = kind;
      const n = kind === 'sparkles' ? 26 : kind === 'hearts' ? 14 : 36;
      particles = Array.from({ length: n }, () => makeParticle(kind, w, h, true));
    }
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx + (kind === 'snow' ? Math.sin(t * 0.002 + p.phase) * 0.4 : 0);
      p.y += p.vy; p.rot += 0.03;
      const out = p.y > h + 30 || p.y < -40 || p.x < -30 || p.x > w + 30;
      if (kind === 'sparkles') {
        const a = 0.5 + 0.5 * Math.sin(t * 0.004 + p.phase);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fde047'; ctx.shadowColor = 'rgba(253,224,71,0.9)'; ctx.shadowBlur = p.size * 1.6;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.PI / 4);
        ctx.fillRect(-p.size / 2, -p.size * 1.5, p.size, p.size * 3);
        ctx.fillRect(-p.size * 1.5, -p.size / 2, p.size * 3, p.size);
        ctx.restore();
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        if (Math.sin(t * 0.004 + p.phase) < -0.98) particles[i] = makeParticle(kind, w, h, true);
      } else if (kind === 'snow') {
        ctx.globalAlpha = 0.85; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        if (out) particles[i] = makeParticle(kind, w, h, false);
      } else if (kind === 'confetti') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 1.6); ctx.restore();
        if (out) particles[i] = makeParticle(kind, w, h, false);
      } else if (kind === 'hearts') {
        ctx.globalAlpha = 0.9; ctx.font = `${Math.round(p.size)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(i % 2 === 0 ? '💖' : '✨', p.x + Math.sin(t * 0.002 + p.phase) * 8, p.y); ctx.globalAlpha = 1;
        if (out) particles[i] = makeParticle(kind, w, h, false);
      }
    }
  };

  const compose = (mask: CanvasImageSource | null) => {
    if (destroyed || video.readyState < 2) return;
    resize();
    const e = getEffects();
    const w = canvas.width; const h = canvas.height;
    const t = performance.now();
    const filter = cssFilter(e);
    const useFilter = supportsFilter && filter !== 'none';

    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';

    if (e.background === 'none' || !mask) {
      if (useFilter) ctx.filter = filter;
      ctx.drawImage(video, 0, 0, w, h);
      ctx.filter = 'none';
    } else {
      // ۱) فرد = ویدیو × ماسک
      pctx.globalCompositeOperation = 'source-over';
      pctx.clearRect(0, 0, w, h);
      pctx.filter = 'none';
      if (supportsFilter) pctx.filter = 'blur(2px)';
      pctx.drawImage(mask, 0, 0, w, h);
      pctx.filter = 'none';
      pctx.globalCompositeOperation = 'source-in';
      if (supportsFilter && filter !== 'none') pctx.filter = filter;
      pctx.drawImage(video, 0, 0, w, h);
      pctx.filter = 'none';
      pctx.globalCompositeOperation = 'source-over';

      // ۲) پس‌زمینه
      if (e.background === 'blur-light' || e.background === 'blur-strong') {
        drawBlurredVideo(e.background === 'blur-strong');
        if (e.background === 'blur-strong') {
          ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 0, w, h);
        }
      } else {
        drawVirtualBackground(ctx, e.background, w, h, t);
      }
      // ۳) فرد روی پس‌زمینه
      ctx.drawImage(person, 0, 0, w, h);
    }

    drawOverlays(e, w, h, t);
  };

  const wantsSeg = () => needsSegmentation(getEffects().background) && !segFailed;

  const tick = () => {
    if (destroyed) return;
    const started = performance.now();
    if (wantsSeg() && segmenter && segReady) {
      if (!busy) {
        busy = true;
        segmenter.send({ image: video }).catch(() => { segFailed = true; }).finally(() => { busy = false; });
      }
      // مواقعی که نتیجه‌ی تازه نیامده، با آخرین ماسک رسم می‌شود تا تصویر نپرد
      if (lastMask) compose(lastMask);
    } else {
      compose(null);
    }
    const elapsed = performance.now() - started;
    timer = window.setTimeout(tick, Math.max(0, 1000 / 30 - elapsed));
  };

  // بارگذاری مدل فقط وقتی لازم شود
  const ensureSegmenter = () => {
    if (segmenter || segFailed || !wantsSeg()) return;
    loadSegmentationCtor()
      .then(async (Ctor) => {
        if (destroyed) return;
        const s = new Ctor({ locateFile: (file) => `${ASSET_BASE}${file}` });
        s.setOptions({ modelSelection: 1 });
        s.onResults((r) => { lastMask = r.segmentationMask; });
        await s.initialize();
        if (destroyed) { s.close().catch(() => {}); return; }
        segmenter = s; segReady = true;
      })
      .catch(() => { segFailed = true; });
  };

  video.play().catch(() => {});
  const probe = window.setInterval(ensureSegmenter, 500);
  tick();

  const out = canvas.captureStream(30);
  const stream = new MediaStream([...out.getVideoTracks(), ...source.getAudioTracks()]);

  return {
    stream,
    destroy: () => {
      destroyed = true;
      window.clearTimeout(timer);
      window.clearInterval(probe);
      out.getTracks().forEach((t) => t.stop());
      video.pause();
      video.srcObject = null;
      segmenter?.close().catch(() => {});
      segmenter = null;
    },
  };
}
