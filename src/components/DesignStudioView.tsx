import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Download,
  FileDown,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Maximize2,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  Presentation,
  Send,
  Sparkles,
  Square,
  Trash2,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type { PostItem, StoryItem } from '../types';
import { apiRequest, fileToDataUrl, uploadDataUrl, uploadMediaFile } from '../utils/api';

type StudioProjectKind = 'image' | 'video' | 'presentation';
type CanvasAspect = '1:1' | '9:16' | '16:9';
type SlideMotion = 'none' | 'zoom' | 'slide' | 'pulse';
type SlideTransition =
  | 'none'
  | 'fade'
  | 'push-right'
  | 'push-left'
  | 'push-up'
  | 'cover'
  | 'zoom'
  | 'flip'
  | 'wipe'
  | 'split';

const SLIDE_TRANSITION_META: Array<{
  key: SlideTransition;
  label: string;
  shortLabel: string;
  inAnim: string;
  outAnim: string;
}> = [
  { key: 'none', label: 'بدون انتقال', shortLabel: 'بدون', inAnim: '', outAnim: '' },
  { key: 'fade', label: 'تلاشي ناعم (Fade)', shortLabel: 'تلاشي', inAnim: 'pptFadeIn', outAnim: 'pptFadeOut' },
  { key: 'push-right', label: 'دفع أفقي ←', shortLabel: 'دفع ←', inAnim: 'pptPushRightIn', outAnim: 'pptPushRightOut' },
  { key: 'push-left', label: 'دفع أفقي →', shortLabel: 'دفع →', inAnim: 'pptPushLeftIn', outAnim: 'pptPushLeftOut' },
  { key: 'push-up', label: 'دفع للأعلى ↑', shortLabel: 'أعلى ↑', inAnim: 'pptPushUpIn', outAnim: 'pptPushUpOut' },
  { key: 'cover', label: 'تغطية انسيابية', shortLabel: 'تغطية', inAnim: 'pptCoverIn', outAnim: 'pptCoverOut' },
  { key: 'zoom', label: 'تكبير متدرج', shortLabel: 'تكبير', inAnim: 'pptZoomIn', outAnim: 'pptZoomOut' },
  { key: 'flip', label: 'قلب ثلاثي الأبعاد', shortLabel: 'قلب 3D', inAnim: 'pptFlipIn', outAnim: 'pptFlipOut' },
  { key: 'wipe', label: 'مسح تدريجي (Wipe)', shortLabel: 'مسح', inAnim: 'pptWipeIn', outAnim: 'pptFadeOut' },
  { key: 'split', label: 'انفتاح ستائري (Split)', shortLabel: 'انفتاح', inAnim: 'pptSplitIn', outAnim: 'pptFadeOut' },
];

function getTransitionMeta(kind?: SlideTransition) {
  return SLIDE_TRANSITION_META.find((t) => t.key === kind) || SLIDE_TRANSITION_META[0];
}

interface DesignElement {
  id: string;
  type: 'text' | 'shape' | 'image';
  x: number; // % 0..100 (left edge)
  y: number; // % 0..100 (top edge)
  w: number; // % 5..100
  h: number; // % 5..100
  opacity: number;
  // Text
  text?: string;
  fontSize?: number; // px relative to 1080 base width
  fontWeight?: '400' | '700';
  color?: string;
  textAlign?: 'right' | 'center' | 'left';
  bgColor?: string;
  // Shape
  shapeKind?: 'rect' | 'circle' | 'line';
  borderRadius?: number;
  // Image
  src?: string;
}

interface DesignSlide {
  id: string;
  name: string;
  bgType: 'solid' | 'gradient';
  bgColor1: string;
  bgColor2: string;
  motion: SlideMotion;
  transition?: SlideTransition;
  transitionDurationMs?: number;
  durationSec: number;
  elements: DesignElement[];
}

interface StudioTemplate {
  id: string;
  label: string;
  kind: StudioProjectKind;
  aspect: CanvasAspect;
  slides: DesignSlide[];
}

interface DesignStudioViewProps {
  onPublishedPost: (post: PostItem, snapCount?: number) => void;
  onPublishedStory: (story: StoryItem, snapCount?: number) => void;
  onNotify?: (msg: string) => void;
}

const ASPECT_DIMENSIONS: Record<CanvasAspect, { w: number; h: number; label: string }> = {
  '1:1': { w: 1080, h: 1080, label: 'مربع 1:1' },
  '9:16': { w: 1080, h: 1920, label: 'عمودي 9:16' },
  '16:9': { w: 1280, h: 720, label: 'عرضي 16:9' },
};

const BG_PRESETS: Array<{ label: string; bgType: 'solid' | 'gradient'; c1: string; c2: string }> = [
  { label: 'زمردي داكن', bgType: 'gradient', c1: '#064e3b', c2: '#0f766e' },
  { label: 'فجر ذهبي', bgType: 'gradient', c1: '#f59e0b', c2: '#e11d48' },
  { label: 'ليلي أنيق', bgType: 'gradient', c1: '#0f172a', c2: '#1e293b' },
  { label: 'سماوي ناعم', bgType: 'gradient', c1: '#0284c7', c2: '#0f766e' },
  { label: 'أبيض نظيف', bgType: 'solid', c1: '#ffffff', c2: '#f8fafc' },
  { label: 'رملي دافئ', bgType: 'solid', c1: '#fef3c7', c2: '#fde68a' },
];

const TEMPLATES: StudioTemplate[] = [
  {
    id: 'tpl_poster_quote',
    label: 'بطاقة اقتباس وإعلان',
    kind: 'image',
    aspect: '1:1',
    slides: [
      {
        id: 'sl_q1',
        name: 'التصميم الرئيسي',
        bgType: 'gradient',
        bgColor1: '#064e3b',
        bgColor2: '#0f766e',
        motion: 'none',
        durationSec: 3,
        elements: [
          {
            id: 'el_q_bg',
            type: 'shape',
            shapeKind: 'circle',
            x: 62,
            y: -8,
            w: 48,
            h: 48,
            color: '#10b981',
            opacity: 0.22,
            borderRadius: 999,
          },
          {
            id: 'el_q_card',
            type: 'shape',
            shapeKind: 'rect',
            x: 8,
            y: 16,
            w: 84,
            h: 68,
            color: '#ffffff',
            opacity: 0.12,
            borderRadius: 36,
          },
          {
            id: 'el_q_title',
            type: 'text',
            x: 12,
            y: 26,
            w: 76,
            h: 28,
            text: 'اصنع أثراً لا يُنسى في كل يوم جديد',
            fontSize: 64,
            fontWeight: '700',
            color: '#ffffff',
            textAlign: 'center',
            opacity: 1,
          },
          {
            id: 'el_q_sub',
            type: 'text',
            x: 16,
            y: 58,
            w: 68,
            h: 16,
            text: 'صُمم مباشرة داخل استوديو inwhatgrap',
            fontSize: 32,
            fontWeight: '400',
            color: '#d1fae5',
            textAlign: 'center',
            opacity: 0.95,
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_reel_promo',
    label: 'ريلز ترويجي متحرك',
    kind: 'video',
    aspect: '9:16',
    slides: [
      {
        id: 'sl_r1',
        name: 'المشهد 1 · العنوان',
        bgType: 'gradient',
        bgColor1: '#0f172a',
        bgColor2: '#065f46',
        motion: 'zoom',
        transition: 'zoom',
        transitionDurationMs: 650,
        durationSec: 2.5,
        elements: [
          {
            id: 'el_r1_ring',
            type: 'shape',
            shapeKind: 'circle',
            x: 15,
            y: 20,
            w: 70,
            h: 39,
            color: '#10b981',
            opacity: 0.25,
            borderRadius: 999,
          },
          {
            id: 'el_r1_txt',
            type: 'text',
            x: 10,
            y: 34,
            w: 80,
            h: 22,
            text: 'إطلاق التشكيلة الجديدة 2026',
            fontSize: 72,
            fontWeight: '700',
            color: '#ffffff',
            textAlign: 'center',
            opacity: 1,
          },
          {
            id: 'el_r1_cta',
            type: 'text',
            x: 20,
            y: 64,
            w: 60,
            h: 10,
            text: 'شاهد التفاصيل الآن',
            fontSize: 36,
            fontWeight: '700',
            color: '#0f172a',
            bgColor: '#fbbf24',
            textAlign: 'center',
            borderRadius: 18,
            opacity: 1,
          },
        ],
      },
      {
        id: 'sl_r2',
        name: 'المشهد 2 · الميزة',
        bgType: 'gradient',
        bgColor1: '#be123c',
        bgColor2: '#f59e0b',
        motion: 'slide',
        transition: 'push-right',
        transitionDurationMs: 650,
        durationSec: 2.5,
        elements: [
          {
            id: 'el_r2_txt',
            type: 'text',
            x: 10,
            y: 38,
            w: 80,
            h: 22,
            text: 'جودة عالية وتصميم عربي احترافي',
            fontSize: 66,
            fontWeight: '700',
            color: '#ffffff',
            textAlign: 'center',
            opacity: 1,
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_deck_pitch',
    label: 'عرض تقديمي احترافي (3 شرائح)',
    kind: 'presentation',
    aspect: '16:9',
    slides: [
      {
        id: 'sl_p1',
        name: '1. الغلاف',
        bgType: 'gradient',
        bgColor1: '#0f172a',
        bgColor2: '#1e293b',
        motion: 'zoom',
        transition: 'zoom',
        transitionDurationMs: 650,
        durationSec: 3,
        elements: [
          {
            id: 'el_p1_bar',
            type: 'shape',
            shapeKind: 'rect',
            x: 8,
            y: 22,
            w: 12,
            h: 2,
            color: '#10b981',
            opacity: 1,
            borderRadius: 6,
          },
          {
            id: 'el_p1_h1',
            type: 'text',
            x: 8,
            y: 28,
            w: 84,
            h: 24,
            text: 'خطة المشروع الإبداعية 2026',
            fontSize: 74,
            fontWeight: '700',
            color: '#ffffff',
            textAlign: 'right',
            opacity: 1,
          },
          {
            id: 'el_p1_sub',
            type: 'text',
            x: 8,
            y: 56,
            w: 75,
            h: 16,
            text: 'عرض تقديمي مصمم في استوديو inwhatgrap',
            fontSize: 36,
            fontWeight: '400',
            color: '#94a3b8',
            textAlign: 'right',
            opacity: 1,
          },
        ],
      },
      {
        id: 'sl_p2',
        name: '2. الأهداف الرئيسية',
        bgType: 'solid',
        bgColor1: '#f8fafc',
        bgColor2: '#e2e8f0',
        motion: 'slide',
        transition: 'push-right',
        transitionDurationMs: 650,
        durationSec: 3,
        elements: [
          {
            id: 'el_p2_h',
            type: 'text',
            x: 8,
            y: 12,
            w: 84,
            h: 16,
            text: 'أهداف المرحلة القادمة',
            fontSize: 58,
            fontWeight: '700',
            color: '#0f172a',
            textAlign: 'right',
            opacity: 1,
          },
          {
            id: 'el_p2_b1',
            type: 'text',
            x: 52,
            y: 34,
            w: 40,
            h: 44,
            text: '01. تطوير الهوية البصرية ونشر المحتوى التفاعلي يومياً',
            fontSize: 34,
            fontWeight: '700',
            color: '#ffffff',
            bgColor: '#059669',
            borderRadius: 24,
            textAlign: 'right',
            opacity: 1,
          },
          {
            id: 'el_p2_b2',
            type: 'text',
            x: 8,
            y: 34,
            w: 40,
            h: 44,
            text: '02. إطلاق التحديات الأسبوعية وزيادة التفاعل بين الأعضاء',
            fontSize: 34,
            fontWeight: '700',
            color: '#0f172a',
            bgColor: '#fde68a',
            borderRadius: 24,
            textAlign: 'right',
            opacity: 1,
          },
        ],
      },
      {
        id: 'sl_p3',
        name: '3. الختام',
        bgType: 'gradient',
        bgColor1: '#059669',
        bgColor2: '#0f766e',
        motion: 'pulse',
        transition: 'fade',
        transitionDurationMs: 750,
        durationSec: 3,
        elements: [
          {
            id: 'el_p3_h',
            type: 'text',
            x: 12,
            y: 36,
            w: 76,
            h: 26,
            text: 'شكراً لحسن استماعكم',
            fontSize: 74,
            fontWeight: '700',
            color: '#ffffff',
            textAlign: 'center',
            opacity: 1,
          },
        ],
      },
    ],
  },
];

function cloneSlides(slides: DesignSlide[]): DesignSlide[] {
  return JSON.parse(JSON.stringify(slides)) as DesignSlide[];
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function renderSlideToCanvas(
  ctx: CanvasRenderingContext2D,
  slide: DesignSlide,
  width: number,
  height: number,
  progress: number,
  imageCache: Map<string, HTMLImageElement>
) {
  ctx.clearRect(0, 0, width, height);

  // Background
  if (slide.bgType === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, slide.bgColor1);
    grad.addColorStop(1, slide.bgColor2);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = slide.bgColor1;
  }
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  if (slide.motion === 'zoom') {
    const scale = 1 + 0.05 * progress;
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -height / 2);
  } else if (slide.motion === 'slide') {
    const ease = Math.min(1, progress * 2.5);
    const offset = (1 - ease) * width * 0.06;
    ctx.translate(offset, 0);
  } else if (slide.motion === 'pulse') {
    const scale = 1 + 0.03 * Math.sin(progress * Math.PI * 2);
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -height / 2);
  }

  const baseScale = width / 1080;

  for (const el of slide.elements) {
    const ex = (el.x / 100) * width;
    const ey = (el.y / 100) * height;
    const ew = (el.w / 100) * width;
    const eh = (el.h / 100) * height;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, el.opacity ?? 1));

    if (el.type === 'shape') {
      ctx.fillStyle = el.color || '#10b981';
      if (el.shapeKind === 'circle') {
        ctx.beginPath();
        ctx.ellipse(ex + ew / 2, ey + eh / 2, ew / 2, eh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawRoundedRectPath(ctx, ex, ey, ew, eh, (el.borderRadius || 0) * baseScale);
        ctx.fill();
      }
    } else if (el.type === 'image' && el.src) {
      const img = imageCache.get(el.src);
      if (img && img.complete && img.naturalWidth > 0) {
        drawRoundedRectPath(ctx, ex, ey, ew, eh, (el.borderRadius || 0) * baseScale);
        ctx.clip();
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const boxAspect = ew / eh;
        let dw = ew;
        let dh = eh;
        let dx = ex;
        let dy = ey;
        if (imgAspect > boxAspect) {
          dw = eh * imgAspect;
          dx = ex - (dw - ew) / 2;
        } else {
          dh = ew / imgAspect;
          dy = ey - (dh - eh) / 2;
        }
        ctx.drawImage(img, dx, dy, dw, dh);
      }
    } else if (el.type === 'text' && el.text) {
      if (el.bgColor) {
        ctx.fillStyle = el.bgColor;
        drawRoundedRectPath(ctx, ex, ey, ew, eh, (el.borderRadius || 16) * baseScale);
        ctx.fill();
      }
      const fontSizePx = Math.max(16, (el.fontSize || 48) * baseScale);
      ctx.font = `${el.fontWeight || '700'} ${fontSizePx}px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = el.color || '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.direction = 'rtl';
      const pad = el.bgColor ? 24 * baseScale : 8 * baseScale;
      const lines = wrapTextLines(ctx, el.text, Math.max(40, ew - pad * 2));
      const lineHeight = fontSizePx * 1.35;
      const totalH = lines.length * lineHeight;
      let startY = ey + Math.max(lineHeight / 2, (eh - totalH) / 2 + lineHeight / 2);

      const align = el.textAlign || 'center';
      ctx.textAlign = align;
      const anchorX =
        align === 'right'
          ? ex + ew - pad
          : align === 'left'
            ? ex + pad
            : ex + ew / 2;

      for (const line of lines) {
        ctx.fillText(line, anchorX, startY);
        startY += lineHeight;
      }
    }

    ctx.restore();
  }

  ctx.restore();
}

export const DesignStudioView: React.FC<DesignStudioViewProps> = ({
  onPublishedPost,
  onPublishedStory,
  onNotify,
}) => {
  const [projectKind, setProjectKind] = useState<StudioProjectKind>('image');
  const [aspect, setAspect] = useState<CanvasAspect>('1:1');
  const [slides, setSlides] = useState<DesignSlide[]>(() => cloneSlides(TEMPLATES[0].slides));
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(
    TEMPLATES[0].slides[0]?.elements[2]?.id || null
  );
  const [leftToolTab, setLeftToolTab] = useState<
    'templates' | 'text' | 'elements' | 'media' | 'transitions'
  >('templates');

  // Playback / Slideshow Preview & PowerPoint Transitions
  const [isPlaying, setIsPlaying] = useState(false);
  const [playTick, setPlayTick] = useState(0);
  const [fullscreenDeck, setFullscreenDeck] = useState(false);
  const [outgoingSlide, setOutgoingSlide] = useState<DesignSlide | null>(null);
  const [slideAnimNonce, setSlideAnimNonce] = useState(0);
  const [activeTransition, setActiveTransition] = useState<{
    kind: SlideTransition;
    durationMs: number;
    key: number;
  } | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const activeSlideIndexRef = useRef(activeSlideIndex);
  activeSlideIndexRef.current = activeSlideIndex;

  // Export / Publish state
  const [exporting, setExporting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishCaption, setPublishCaption] = useState('');
  const [publishTarget, setPublishTarget] = useState<'post' | 'reel' | 'story'>('post');

  // AI Presentation Generator state
  const [showAiDeckModal, setShowAiDeckModal] = useState(false);
  const [aiDeckTopic, setAiDeckTopic] = useState('');
  const [aiDeckAudience, setAiDeckAudience] = useState('');
  const [aiDeckSlideCount, setAiDeckSlideCount] = useState<number>(5);
  const [aiDeckStyle, setAiDeckStyle] = useState<'modern' | 'academic' | 'vibrant' | 'emerald'>(
    'modern'
  );
  const [generatingAiDeck, setGeneratingAiDeck] = useState(false);
  const [aiDeckError, setAiDeckError] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    elId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const activeSlide = slides[activeSlideIndex] || slides[0];
  const selectedEl =
    activeSlide?.elements.find((e) => e.id === selectedElId) || null;
  const dims = ASPECT_DIMENSIONS[aspect];

  const triggerSlideTransition = (
    prevSlide: DesignSlide | null,
    nextSlide: DesignSlide | undefined,
    overrideKind?: SlideTransition,
    overrideDurationMs?: number
  ) => {
    if (transitionTimerRef.current) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    const kind = overrideKind ?? nextSlide?.transition ?? 'none';
    const durationMs = overrideDurationMs ?? nextSlide?.transitionDurationMs ?? 650;
    if (kind === 'none' || !nextSlide) {
      setOutgoingSlide(null);
      setActiveTransition(null);
      return;
    }
    const animKey = Date.now() + Math.random();
    setOutgoingSlide(prevSlide);
    setSlideAnimNonce((n) => n + 1);
    setActiveTransition({ kind, durationMs, key: animKey });
    transitionTimerRef.current = window.setTimeout(() => {
      setOutgoingSlide(null);
      setActiveTransition(null);
      transitionTimerRef.current = null;
    }, durationMs + 40);
  };

  const navigateToSlide = (nextIdx: number) => {
    if (slides.length === 0) return;
    const bounded = ((nextIdx % slides.length) + slides.length) % slides.length;
    if (bounded === activeSlideIndex) return;
    const prevSlide = slides[activeSlideIndex] || null;
    const targetSlide = slides[bounded];
    setActiveSlideIndex(bounded);
    setSelectedElId(null);
    triggerSlideTransition(prevSlide, targetSlide);
  };

  const previewCurrentTransition = (
    overrideKind?: SlideTransition,
    overrideDurationMs?: number
  ) => {
    if (!activeSlide) return;
    const fallbackPrev =
      slides.length > 1
        ? slides[(activeSlideIndex - 1 + slides.length) % slides.length]
        : activeSlide;
    triggerSlideTransition(fallbackPrev, activeSlide, overrideKind, overrideDurationMs);
  };

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  // Auto-playback timer for video & presentation preview (triggers real PowerPoint transitions)
  useEffect(() => {
    if (!isPlaying) return;
    let tickCount = 0;
    const interval = window.setInterval(() => {
      tickCount += 1;
      setPlayTick(tickCount);
      if (slides.length > 1 && tickCount % 32 === 0) {
        const currIdx = activeSlideIndexRef.current;
        const nextIdx = (currIdx + 1) % slides.length;
        const prevSlide = slides[currIdx] || null;
        const targetSlide = slides[nextIdx];
        setActiveSlideIndex(nextIdx);
        setSelectedElId(null);
        const kind = targetSlide?.transition || 'none';
        const durationMs = targetSlide?.transitionDurationMs || 650;
        if (kind !== 'none' && targetSlide) {
          if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
          setOutgoingSlide(prevSlide);
          setSlideAnimNonce((n) => n + 1);
          setActiveTransition({ kind, durationMs, key: Date.now() + Math.random() });
          transitionTimerRef.current = window.setTimeout(() => {
            setOutgoingSlide(null);
            setActiveTransition(null);
            transitionTimerRef.current = null;
          }, durationMs + 40);
        }
      }
    }, 80);
    return () => window.clearInterval(interval);
  }, [isPlaying, slides]);

  // Keyboard navigation in Fullscreen Presentation Mode
  useEffect(() => {
    if (!fullscreenDeck) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreenDeck(false);
        setIsPlaying(false);
      } else if (e.key === 'ArrowLeft' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        navigateToSlide(activeSlideIndexRef.current + 1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageUp') {
        e.preventDefault();
        navigateToSlide(activeSlideIndexRef.current - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenDeck, slides]);

  // Global pointer drag handlers
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dxPct = ((e.clientX - drag.startClientX) / rect.width) * 100;
      const dyPct = ((e.clientY - drag.startClientY) / rect.height) * 100;

      setSlides((prev) =>
        prev.map((sl, idx) =>
          idx !== activeSlideIndex
            ? sl
            : {
                ...sl,
                elements: sl.elements.map((el) =>
                  el.id === drag.elId
                    ? {
                        ...el,
                        x: Math.max(-20, Math.min(92, Math.round((drag.origX + dxPct) * 10) / 10)),
                        y: Math.max(-20, Math.min(92, Math.round((drag.origY + dyPct) * 10) / 10)),
                      }
                    : el
                ),
              }
        )
      );
    };
    const onUp = () => {
      dragStateRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeSlideIndex]);

  const updateActiveSlide = (updater: (slide: DesignSlide) => DesignSlide) => {
    setSlides((prev) => prev.map((sl, idx) => (idx === activeSlideIndex ? updater(sl) : sl)));
  };

  const updateSelectedElement = (patch: Partial<DesignElement>) => {
    if (!selectedElId) return;
    updateActiveSlide((sl) => ({
      ...sl,
      elements: sl.elements.map((el) => (el.id === selectedElId ? { ...el, ...patch } : el)),
    }));
  };

  const handleSwitchProjectKind = (kind: StudioProjectKind) => {
    setProjectKind(kind);
    setIsPlaying(false);
    const matching = TEMPLATES.find((t) => t.kind === kind);
    if (matching) {
      const cloned = cloneSlides(matching.slides);
      setAspect(matching.aspect);
      setSlides(cloned);
      setActiveSlideIndex(0);
      setSelectedElId(cloned[0]?.elements[0]?.id || null);
      setPublishTarget(kind === 'video' ? 'reel' : 'post');
    }
  };

  const handleApplyTemplate = (tpl: StudioTemplate) => {
    const cloned = cloneSlides(tpl.slides);
    setProjectKind(tpl.kind);
    setAspect(tpl.aspect);
    setSlides(cloned);
    setActiveSlideIndex(0);
    setSelectedElId(cloned[0]?.elements[0]?.id || null);
    setPublishTarget(tpl.kind === 'video' ? 'reel' : 'post');
  };

  const handleAddText = (preset: 'heading' | 'body' | 'badge') => {
    const el: DesignElement = {
      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'text',
      x: 15,
      y: 35,
      w: 70,
      h: preset === 'heading' ? 20 : 14,
      text:
        preset === 'heading'
          ? 'عنوان رئيسي بارز'
          : preset === 'badge'
            ? 'عرض خاص لفترة محدودة'
            : 'أضف نصك التفصيلي هنا بوضوح',
      fontSize: preset === 'heading' ? 68 : preset === 'badge' ? 36 : 40,
      fontWeight: preset === 'body' ? '400' : '700',
      color: preset === 'badge' ? '#0f172a' : '#ffffff',
      bgColor: preset === 'badge' ? '#fbbf24' : undefined,
      borderRadius: preset === 'badge' ? 18 : 0,
      textAlign: 'center',
      opacity: 1,
    };
    updateActiveSlide((sl) => ({ ...sl, elements: [...sl.elements, el] }));
    setSelectedElId(el.id);
  };

  const handleAddShape = (shapeKind: 'rect' | 'circle' | 'line') => {
    const el: DesignElement = {
      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'shape',
      shapeKind,
      x: 25,
      y: shapeKind === 'line' ? 50 : 30,
      w: shapeKind === 'line' ? 50 : 36,
      h: shapeKind === 'line' ? 2 : 36,
      color: '#10b981',
      opacity: shapeKind === 'line' ? 1 : 0.35,
      borderRadius: shapeKind === 'circle' ? 999 : 24,
    };
    updateActiveSlide((sl) => ({ ...sl, elements: [...sl.elements, el] }));
    setSelectedElId(el.id);
  };

  const handleAddUploadedImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      const el: DesignElement = {
        id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'image',
        x: 20,
        y: 22,
        w: 60,
        h: 45,
        src: dataUrl,
        opacity: 1,
        borderRadius: 24,
      };
      updateActiveSlide((sl) => ({ ...sl, elements: [...sl.elements, el] }));
      setSelectedElId(el.id);
    } catch {
      setStudioError('تعذر إدراج الصورة في مساحة العمل.');
    }
  };

  const handleAddAssetImage = (src: string) => {
    const el: DesignElement = {
      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'image',
      x: 20,
      y: 20,
      w: 60,
      h: 45,
      src,
      opacity: 1,
      borderRadius: 24,
    };
    updateActiveSlide((sl) => ({ ...sl, elements: [...sl.elements, el] }));
    setSelectedElId(el.id);
  };

  const handleMoveLayer = (dir: 'up' | 'down') => {
    if (!selectedElId || !activeSlide) return;
    const idx = activeSlide.elements.findIndex((e) => e.id === selectedElId);
    if (idx === -1) return;
    const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= activeSlide.elements.length) return;
    updateActiveSlide((sl) => {
      const copy = [...sl.elements];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return { ...sl, elements: copy };
    });
  };

  const handleDuplicateSelected = () => {
    if (!selectedEl) return;
    const dup: DesignElement = {
      ...selectedEl,
      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x: Math.min(85, selectedEl.x + 4),
      y: Math.min(85, selectedEl.y + 4),
    };
    updateActiveSlide((sl) => ({ ...sl, elements: [...sl.elements, dup] }));
    setSelectedElId(dup.id);
  };

  const handleDeleteSelected = () => {
    if (!selectedElId) return;
    updateActiveSlide((sl) => ({
      ...sl,
      elements: sl.elements.filter((e) => e.id !== selectedElId),
    }));
    setSelectedElId(null);
  };

  const handleAddSlide = () => {
    const nextSlide: DesignSlide = {
      id: `sl_${Date.now()}`,
      name: `شريحة ${slides.length + 1}`,
      bgType: activeSlide?.bgType || 'gradient',
      bgColor1: activeSlide?.bgColor1 || '#0f172a',
      bgColor2: activeSlide?.bgColor2 || '#065f46',
      motion: projectKind === 'video' ? 'zoom' : 'none',
      transition: activeSlide?.transition && activeSlide.transition !== 'none' ? activeSlide.transition : 'fade',
      transitionDurationMs: activeSlide?.transitionDurationMs || 650,
      durationSec: 2.5,
      elements: [
        {
          id: `el_${Date.now()}_txt`,
          type: 'text',
          x: 12,
          y: 38,
          w: 76,
          h: 24,
          text: `عنوان الشريحة ${slides.length + 1}`,
          fontSize: 64,
          fontWeight: '700',
          color: '#ffffff',
          textAlign: 'center',
          opacity: 1,
        },
      ],
    };
    const prev = activeSlide || null;
    setSlides((s) => [...s, nextSlide]);
    setActiveSlideIndex(slides.length);
    setSelectedElId(nextSlide.elements[0].id);
    triggerSlideTransition(prev, nextSlide);
  };

  const handleApplyTransitionToAll = () => {
    if (!activeSlide) return;
    const chosen = activeSlide.transition || 'none';
    const dur = activeSlide.transitionDurationMs || 650;
    setSlides((prev) =>
      prev.map((sl) => ({
        ...sl,
        transition: chosen,
        transitionDurationMs: dur,
      }))
    );
    const meta = getTransitionMeta(chosen);
    onNotify?.(`تم تطبيق انتقال «${meta.label}» على جميع الشرائح (${slides.length})`);
  };

  const handleDuplicateSlide = (idx: number) => {
    const src = slides[idx];
    if (!src) return;
    const copy: DesignSlide = {
      ...cloneSlides([src])[0],
      id: `sl_${Date.now()}`,
      name: `${src.name} (نسخة)`,
    };
    setSlides((prev) => [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)]);
    setActiveSlideIndex(idx + 1);
    setSelectedElId(null);
  };

  const handleDeleteSlide = (idx: number) => {
    if (slides.length <= 1) return;
    setSlides((prev) => prev.filter((_, i) => i !== idx));
    setActiveSlideIndex(Math.max(0, idx - 1));
    setSelectedElId(null);
  };

  const preloadImagesForSlides = async (targetSlides: DesignSlide[]) => {
    const cache = new Map<string, HTMLImageElement>();
    const urls = new Set<string>();
    for (const s of targetSlides) {
      for (const el of s.elements) {
        if (el.type === 'image' && el.src) urls.add(el.src);
      }
    }
    await Promise.all(
      Array.from(urls).map(
        (src) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              cache.set(src, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = src;
          })
      )
    );
    return cache;
  };

  const renderSlideToDataUrl = async (slide: DesignSlide): Promise<string> => {
    const cache = await preloadImagesForSlides([slide]);
    const canvas = document.createElement('canvas');
    canvas.width = dims.w;
    canvas.height = dims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر تهيئة لوحة الرسم.');
    renderSlideToCanvas(ctx, slide, dims.w, dims.h, 1, cache);
    return canvas.toDataURL('image/png');
  };

  const recordVideoBlob = async (): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    // Keep video export crisp & fast (max 720p/1080p proportional)
    const scale = dims.w > 1080 ? 1080 / dims.w : 0.75;
    canvas.width = Math.round(dims.w * scale);
    canvas.height = Math.round(dims.h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      throw new Error('المتصفح لا يدعم تسجيل الفيديو مباشرة؛ يمكنك تنزيل التصاميم كصور PNG.');
    }

    const cache = await preloadImagesForSlides(slides);
    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        if (blob.size === 0) reject(new Error('تعذر توليد ملف الفيديو.'));
        else resolve(blob);
      };
      recorder.onerror = () => reject(new Error('حدث خطأ أثناء ترميز الفيديو.'));
    });

    const prevCanvas = document.createElement('canvas');
    prevCanvas.width = canvas.width;
    prevCanvas.height = canvas.height;
    const prevCtx = prevCanvas.getContext('2d');

    const nextCanvas = document.createElement('canvas');
    nextCanvas.width = canvas.width;
    nextCanvas.height = canvas.height;
    const nextCtx = nextCanvas.getContext('2d');

    recorder.start(100);

    for (let sIdx = 0; sIdx < slides.length; sIdx += 1) {
      const sl = slides[sIdx];
      const prevSl = sIdx > 0 ? slides[sIdx - 1] : null;
      const transKind = sl.transition || 'none';
      const transMs = Math.max(250, Math.min(1400, sl.transitionDurationMs || 650));

      if (prevSl && transKind !== 'none' && prevCtx && nextCtx) {
        renderSlideToCanvas(prevCtx, prevSl, canvas.width, canvas.height, 1, cache);
        renderSlideToCanvas(nextCtx, sl, canvas.width, canvas.height, 0, cache);
        const transFrames = Math.max(8, Math.round((transMs / 1000) * 24));
        for (let tf = 0; tf < transFrames; tf += 1) {
          const rawP = tf / Math.max(1, transFrames - 1);
          const p = 1 - Math.pow(1 - rawP, 3); // cubic ease-out
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (transKind === 'fade') {
            ctx.drawImage(prevCanvas, 0, 0);
            ctx.save();
            ctx.globalAlpha = p;
            ctx.drawImage(nextCanvas, 0, 0);
            ctx.restore();
          } else if (transKind === 'push-right') {
            ctx.drawImage(prevCanvas, -p * canvas.width, 0);
            ctx.drawImage(nextCanvas, (1 - p) * canvas.width, 0);
          } else if (transKind === 'push-left') {
            ctx.drawImage(prevCanvas, p * canvas.width, 0);
            ctx.drawImage(nextCanvas, -(1 - p) * canvas.width, 0);
          } else if (transKind === 'push-up') {
            ctx.drawImage(prevCanvas, 0, -p * canvas.height);
            ctx.drawImage(nextCanvas, 0, (1 - p) * canvas.height);
          } else if (transKind === 'cover') {
            ctx.save();
            const bgScale = 1 - p * 0.04;
            ctx.globalAlpha = 1 - p * 0.4;
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.scale(bgScale, bgScale);
            ctx.translate(-canvas.width / 2, -canvas.height / 2);
            ctx.drawImage(prevCanvas, 0, 0);
            ctx.restore();
            ctx.drawImage(nextCanvas, (1 - p) * canvas.width, 0);
          } else if (transKind === 'zoom') {
            ctx.save();
            ctx.globalAlpha = 1 - p;
            const outS = 1 + p * 0.14;
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.scale(outS, outS);
            ctx.translate(-canvas.width / 2, -canvas.height / 2);
            ctx.drawImage(prevCanvas, 0, 0);
            ctx.restore();
            ctx.save();
            ctx.globalAlpha = p;
            const inS = 0.74 + p * 0.26;
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.scale(inS, inS);
            ctx.translate(-canvas.width / 2, -canvas.height / 2);
            ctx.drawImage(nextCanvas, 0, 0);
            ctx.restore();
          } else if (transKind === 'wipe') {
            ctx.drawImage(prevCanvas, 0, 0);
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, canvas.width * p, canvas.height);
            ctx.clip();
            ctx.drawImage(nextCanvas, 0, 0);
            ctx.restore();
          } else if (transKind === 'split') {
            ctx.drawImage(prevCanvas, 0, 0);
            ctx.save();
            const halfW = (canvas.width * p) / 2;
            ctx.beginPath();
            ctx.rect(canvas.width / 2 - halfW, 0, halfW * 2, canvas.height);
            ctx.clip();
            ctx.drawImage(nextCanvas, 0, 0);
            ctx.restore();
          } else if (transKind === 'flip') {
            ctx.fillStyle = '#09090b';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.save();
            if (p < 0.5) {
              const sx = Math.max(0.02, Math.cos(p * Math.PI));
              ctx.translate(canvas.width / 2, canvas.height / 2);
              ctx.scale(sx, 1);
              ctx.translate(-canvas.width / 2, -canvas.height / 2);
              ctx.drawImage(prevCanvas, 0, 0);
            } else {
              const sx = Math.max(0.02, Math.cos((1 - p) * Math.PI));
              ctx.translate(canvas.width / 2, canvas.height / 2);
              ctx.scale(sx, 1);
              ctx.translate(-canvas.width / 2, -canvas.height / 2);
              ctx.drawImage(nextCanvas, 0, 0);
            }
            ctx.restore();
          }
          await new Promise((r) => setTimeout(r, Math.round(transMs / transFrames)));
        }
      }

      const durMs = Math.max(1200, Math.min(6000, (sl.durationSec || 2.5) * 1000));
      const frames = Math.max(15, Math.round((durMs / 1000) * 24));
      for (let f = 0; f < frames; f += 1) {
        const p = f / Math.max(1, frames - 1);
        renderSlideToCanvas(ctx, sl, canvas.width, canvas.height, p, cache);
        await new Promise((r) => setTimeout(r, Math.round(durMs / frames)));
      }
    }

    recorder.stop();
    return donePromise;
  };

  const handleDownloadPng = async () => {
    if (!activeSlide || exporting) return;
    setStudioError(null);
    setExporting(true);
    try {
      const dataUrl = await renderSlideToDataUrl(activeSlide);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `inwhatgrap-design-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify?.('تم تنزيل التصميم بجودة عالية (PNG)');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'تعذر تصدير الصورة.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadVideo = async () => {
    if (exporting) return;
    setStudioError(null);
    setExporting(true);
    try {
      const blob = await recordVideoBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inwhatgrap-video-${Date.now()}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify?.('تم تصدير الفيديو المتحرك بنجاح');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'تعذر تصدير الفيديو.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!slides.length || exporting) return;
    setStudioError(null);
    setExporting(true);
    try {
      const { jsPDF } = await import('jspdf');
      const cache = await preloadImagesForSlides(slides);
      const canvas = document.createElement('canvas');
      canvas.width = dims.w;
      canvas.height = dims.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر تهيئة لوحة الرسم.');

      const pageW = Math.round(dims.w * 0.75);
      const pageH = Math.round(dims.h * 0.75);
      const orientation = pageW >= pageH ? 'landscape' : 'portrait';
      const pdf = new jsPDF({
        orientation,
        unit: 'pt',
        format: [pageW, pageH],
      });

      slides.forEach((slide, idx) => {
        renderSlideToCanvas(ctx, slide, dims.w, dims.h, 1, cache);
        const imgData = canvas.toDataURL('image/png');
        if (idx > 0) {
          pdf.addPage([pageW, pageH], orientation);
        }
        pdf.addImage(imgData, 'PNG', 0, 0, pageW, pageH, undefined, 'FAST');
      });

      const filePrefix = projectKind === 'presentation' ? 'presentation' : 'design';
      pdf.save(`inwhatgrap-${filePrefix}-${Date.now()}.pdf`);
      onNotify?.(
        slides.length > 1
          ? `تم تنزيل العرض (${slides.length} شرائح) بصيغة PDF`
          : 'تم تنزيل التصميم بصيغة PDF'
      );
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'تعذر تصدير ملف PDF.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadWord = async () => {
    if (!slides.length || exporting) return;
    setStudioError(null);
    setExporting(true);
    try {
      const {
        AlignmentType,
        Document,
        HeadingLevel,
        ImageRun,
        Packer,
        PageBreak,
        PageOrientation,
        Paragraph,
        TextRun,
      } = await import('docx');
      const cache = await preloadImagesForSlides(slides);
      const canvas = document.createElement('canvas');
      canvas.width = dims.w;
      canvas.height = dims.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر تهيئة لوحة الرسم.');

      const isLandscape = aspect === '16:9';
      const targetWidth = isLandscape ? 660 : aspect === '1:1' ? 460 : 280;
      const targetHeight = Math.round(targetWidth * (dims.h / dims.w));

      const docChildren: InstanceType<typeof Paragraph>[] = [];

      for (let idx = 0; idx < slides.length; idx += 1) {
        const slide = slides[idx];
        renderSlideToCanvas(ctx, slide, dims.w, dims.h, 1, cache);

        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('تعذر تحويل الشريحة إلى صورة لملف Word.'));
          }, 'image/png');
        });
        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

        docChildren.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            bidirectional: true,
            alignment: AlignmentType.RIGHT,
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: `الشريحة ${idx + 1}: ${slide.name}`,
                bold: true,
                size: 28,
                rightToLeft: true,
              }),
            ],
          })
        );

        docChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [
              new ImageRun({
                type: 'png',
                data: pngBytes,
                transformation: {
                  width: targetWidth,
                  height: targetHeight,
                },
              }),
            ],
          })
        );

        const textElements = slide.elements.filter(
          (el) => el.type === 'text' && el.text && el.text.trim().length > 0
        );
        for (const textEl of textElements) {
          docChildren.push(
            new Paragraph({
              bidirectional: true,
              alignment: AlignmentType.RIGHT,
              spacing: { after: 100 },
              children: [
                new TextRun({
                  text: textEl.text!.trim(),
                  bold: textEl.fontWeight === '700',
                  size: (textEl.fontSize || 40) >= 56 ? 26 : 22,
                  rightToLeft: true,
                }),
              ],
            })
          );
        }

        if (idx < slides.length - 1) {
          docChildren.push(
            new Paragraph({
              children: [new PageBreak()],
            })
          );
        }
      }

      const wordDoc = new Document({
        sections: [
          {
            properties: {
              page: {
                size: {
                  orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
                },
              },
            },
            children: docChildren,
          },
        ],
      });

      const blob = await Packer.toBlob(wordDoc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const filePrefix = projectKind === 'presentation' ? 'presentation' : 'design';
      a.download = `inwhatgrap-${filePrefix}-${Date.now()}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify?.(
        slides.length > 1
          ? `تم تنزيل العرض (${slides.length} شرائح) بصيغة Word`
          : 'تم تنزيل التصميم بصيغة Word'
      );
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'تعذر تصدير ملف Word.');
    } finally {
      setExporting(false);
    }
  };

  const handlePublishToApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSlide || publishing) return;
    setStudioError(null);
    setPublishing(true);
    try {
      let mediaUrl = '';
      let mediaType: 'image' | 'video' = 'image';

      if (publishTarget === 'reel' && projectKind === 'video') {
        const blob = await recordVideoBlob();
        const file = new File([blob], `studio-${Date.now()}.webm`, { type: 'video/webm' });
        const uploaded = await uploadMediaFile(file);
        mediaUrl = uploaded.url;
        mediaType = 'video';
      } else {
        const dataUrl = await renderSlideToDataUrl(activeSlide);
        const uploaded = await uploadDataUrl(dataUrl);
        mediaUrl = uploaded.url;
        mediaType = 'image';
      }

      if (publishTarget === 'story') {
        const res = await apiRequest<{ story: StoryItem; snapCount?: number }>('/api/stories', {
          method: 'POST',
          body: JSON.stringify({
            mediaUrl,
            mediaType,
            textOverlay: publishCaption.trim(),
          }),
        });
        onPublishedStory(res.story, res.snapCount);
      } else {
        const res = await apiRequest<{ post: PostItem; snapCount?: number }>('/api/posts', {
          method: 'POST',
          body: JSON.stringify({
            kind: publishTarget === 'reel' ? 'reel' : 'post',
            mediaUrl,
            mediaType,
            caption: publishCaption.trim() || 'تصميم جديد من استوديو inwhatgrap',
            location: 'استوديو التصاميم',
          }),
        });
        onPublishedPost(res.post, res.snapCount);
      }

      setShowPublishModal(false);
      setPublishCaption('');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'تعذر نشر التصميم في التطبيق.');
    } finally {
      setPublishing(false);
    }
  };

  const handleGenerateAiPresentation = async (topicOverride?: string) => {
    const topicText = (topicOverride ?? aiDeckTopic).trim();
    if (topicText.length < 2) {
      setAiDeckError('يرجى كتابة موضوع العرض التقديمي أولاً.');
      return;
    }
    if (generatingAiDeck) return;
    setAiDeckError(null);
    setStudioError(null);
    setGeneratingAiDeck(true);
    try {
      const res = await apiRequest<{ deckTitle: string; slides: DesignSlide[] }>(
        '/api/studio/ai-presentation',
        {
          method: 'POST',
          body: JSON.stringify({
            topic: topicText,
            slideCount: aiDeckSlideCount,
            style: aiDeckStyle,
            audience: aiDeckAudience.trim() || undefined,
          }),
        }
      );
      if (!Array.isArray(res.slides) || res.slides.length === 0) {
        throw new Error('لم يتم استلام شرائح صالحة من الذكاء الاصطناعي.');
      }
      setProjectKind('presentation');
      setAspect('16:9');
      setIsPlaying(false);
      setSlides(res.slides);
      setActiveSlideIndex(0);
      setSelectedElId(res.slides[0]?.elements[2]?.id || res.slides[0]?.elements[0]?.id || null);
      setPublishTarget('post');
      setShowAiDeckModal(false);
      onNotify?.(`تم إنشاء عرض "${res.deckTitle}" (${res.slides.length} شرائح) بالذكاء الاصطناعي!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر توليد العرض التقديمي حالياً.';
      setAiDeckError(msg);
      setStudioError(msg);
    } finally {
      setGeneratingAiDeck(false);
    }
  };

  // Visual preview transform during playback
  const animProgress = isPlaying ? ((playTick % 30) / 30) : 0;
  const stageTransformStyle: React.CSSProperties =
    isPlaying && activeSlide?.motion === 'zoom'
      ? { transform: `scale(${1 + 0.04 * animProgress})` }
      : isPlaying && activeSlide?.motion === 'pulse'
        ? { transform: `scale(${1 + 0.025 * Math.sin(animProgress * Math.PI * 2)})` }
        : isPlaying && activeSlide?.motion === 'slide'
          ? { transform: `translateX(${(1 - Math.min(1, animProgress * 2.5)) * 18}px)` }
          : {};

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-5 space-y-4">
      {/* Studio Top Bar */}
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-3 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Project Mode Selector */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-800 rounded-xl">
            <button
              type="button"
              onClick={() => handleSwitchProjectKind('image')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                projectKind === 'image'
                  ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span>تصميم صورة</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchProjectKind('video')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                projectKind === 'video'
                  ? 'bg-white dark:bg-zinc-900 text-rose-600 dark:text-rose-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              <Film className="w-4 h-4" />
              <span>مقطع فيديو</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchProjectKind('presentation')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                projectKind === 'presentation'
                  ? 'bg-white dark:bg-zinc-900 text-amber-600 dark:text-amber-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              <Presentation className="w-4 h-4" />
              <span>عرض تقديمي</span>
            </button>
          </div>

          {/* Aspect Switcher */}
          <select
            value={aspect}
            onChange={(e) => setAspect(e.target.value as CanvasAspect)}
            className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-semibold border border-slate-200 dark:border-zinc-700"
            aria-label="مقاس التصميم"
          >
            <option value="1:1">مربع 1:1 (1080×1080)</option>
            <option value="9:16">عمودي ريلز/قصة 9:16</option>
            <option value="16:9">عرض تقديمي / غلاف 16:9</option>
          </select>
        </div>

        {/* Actions: Play, Present, Download, Publish */}
        <div className="flex flex-wrap items-center gap-2">
          {(projectKind === 'video' || slides.length > 1) && (
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'إيقاف المعاينة' : 'تشغيل الحركة'}</span>
            </button>
          )}

          {projectKind === 'presentation' && (
            <button
              type="button"
              onClick={() => {
                setAiDeckError(null);
                setShowAiDeckModal(true);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Sparkles className="w-4 h-4" />
              <span>إنشاء عرض بالـ AI</span>
            </button>
          )}

          {(projectKind === 'presentation' || slides.length > 1) && (
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setFullscreenDeck(true);
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-4 h-4" />
              <span>بدء العرض التقديمي</span>
            </button>
          )}

          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPng}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>تنزيل PNG</span>
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPdf}
            className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
            <span>تنزيل PDF</span>
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadWord}
            className="min-h-[40px] px-3.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center gap-1.5 hover:bg-sky-100/70 dark:hover:bg-sky-950/50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            <span>تنزيل Word</span>
          </button>

          {(projectKind === 'video' || (projectKind === 'presentation' && slides.length > 1)) && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadVideo}
              className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
              <span>تصدير فيديو WebM</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setStudioError(null);
              setPublishTarget(projectKind === 'video' ? 'reel' : 'post');
              setShowPublishModal(true);
            }}
            className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>نشر في التطبيق</span>
          </button>
        </div>
      </div>

      {studioError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>{studioError}</span>
          <button type="button" onClick={() => setStudioError(null)} aria-label="إغلاق">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quick AI Presentation Generator Bar inside Presentations mode */}
      {projectKind === 'presentation' && (
        <div className="bg-gradient-to-l from-amber-500/10 via-emerald-500/10 to-transparent bg-white dark:bg-zinc-900 border border-amber-300/70 dark:border-amber-800/60 rounded-2xl p-3 sm:p-4 flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-bold">مصمم العروض التقديمية بالـ AI</h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                اكتب موضوع العرض وسيجهز الذكاء الاصطناعي الشرائح فوراً للتعديل أو تنزيل PDF وWord
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleGenerateAiPresentation();
            }}
            className="flex-1 flex flex-wrap sm:flex-nowrap items-center gap-2"
          >
            <input
              type="text"
              value={aiDeckTopic}
              onChange={(e) => setAiDeckTopic(e.target.value)}
              placeholder="مثال: الطاقة المتجددة في سلطنة عمان، أو خطة مشروع تقني..."
              className="flex-1 min-w-[200px] h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={generatingAiDeck || aiDeckTopic.trim().length < 2}
              className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {generatingAiDeck ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{generatingAiDeck ? 'جاري التصميم...' : 'توليد العرض'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAiDeckError(null);
                setShowAiDeckModal(true);
              }}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              خيارات متقدمة
            </button>
          </form>
        </div>
      )}

      {/* Main 3-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Right Toolbox (RTL start) */}
        <aside className="lg:col-span-3 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-5 border-b border-slate-200 dark:border-zinc-800 text-[10px] sm:text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setLeftToolTab('templates')}
              className={`py-2.5 flex flex-col items-center gap-1 border-b-2 transition ${
                leftToolTab === 'templates'
                  ? 'border-emerald-600 text-emerald-600'
                  : 'border-transparent text-slate-500 dark:text-zinc-400'
              }`}
            >
              <LayoutTemplate className="w-4 h-4" />
              <span>القوالب</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftToolTab('transitions')}
              className={`py-2.5 flex flex-col items-center gap-1 border-b-2 transition ${
                leftToolTab === 'transitions'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                  : 'border-transparent text-slate-500 dark:text-zinc-400'
              }`}
            >
              <Wand2 className="w-4 h-4" />
              <span>الانتقالات</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftToolTab('text')}
              className={`py-2.5 flex flex-col items-center gap-1 border-b-2 transition ${
                leftToolTab === 'text'
                  ? 'border-emerald-600 text-emerald-600'
                  : 'border-transparent text-slate-500 dark:text-zinc-400'
              }`}
            >
              <Type className="w-4 h-4" />
              <span>نصوص</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftToolTab('elements')}
              className={`py-2.5 flex flex-col items-center gap-1 border-b-2 transition ${
                leftToolTab === 'elements'
                  ? 'border-emerald-600 text-emerald-600'
                  : 'border-transparent text-slate-500 dark:text-zinc-400'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span>الخلفيات</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftToolTab('media')}
              className={`py-2.5 flex flex-col items-center gap-1 border-b-2 transition ${
                leftToolTab === 'media'
                  ? 'border-emerald-600 text-emerald-600'
                  : 'border-transparent text-slate-500 dark:text-zinc-400'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span>صور</span>
            </button>
          </div>

          <div className="p-4 space-y-3 max-h-[540px] overflow-y-auto">
            {leftToolTab === 'templates' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setAiDeckError(null);
                    setShowAiDeckModal(true);
                  }}
                  className="w-full p-3 rounded-xl bg-amber-500/10 border border-amber-400/60 dark:border-amber-700 hover:bg-amber-500/15 text-right space-y-1 transition"
                >
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>إنشاء عرض تقديمي بالـ AI</span>
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                    ولّد شرائح كاملة تلقائياً حسب موضوعك وأسلوبك المفضل
                  </p>
                </button>

                <p className="text-xs font-bold text-slate-500 dark:text-zinc-400 pt-1">
                  قوالب جاهزة للتعديل الفوري
                </p>
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-emerald-500 text-right space-y-1 transition"
                  >
                    <p className="text-xs font-bold">{tpl.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {tpl.kind === 'image'
                        ? 'تصميم صورة'
                        : tpl.kind === 'video'
                          ? 'فيديو متحرك'
                          : 'عرض تقديمي'}{' '}
                      · {ASPECT_DIMENSIONS[tpl.aspect].label} · {tpl.slides.length} شرائح
                    </p>
                  </button>
                ))}
              </div>
            )}

            {leftToolTab === 'transitions' && activeSlide && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-zinc-100">
                      تأثير انتقال الشريحة (مثل بوربوينت)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      يُفعّل عند الانتقال إلى: {activeSlide.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => previewCurrentTransition()}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
                  >
                    <Play className="w-3 h-3" />
                    <span>معاينة</span>
                  </button>
                </div>

                {slides.length === 1 && (
                  <button
                    type="button"
                    onClick={handleAddSlide}
                    className="w-full py-2 px-3 rounded-xl border border-dashed border-amber-400 bg-amber-50/70 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 text-[11px] font-bold flex items-center justify-center gap-1.5 hover:bg-amber-100/70"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>أضف شريحة ثانية لتجربة التنقل بينها</span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  {SLIDE_TRANSITION_META.map((tr) => {
                    const selected = (activeSlide.transition || 'none') === tr.key;
                    return (
                      <button
                        key={tr.key}
                        type="button"
                        onClick={() => {
                          updateActiveSlide((sl) => ({
                            ...sl,
                            transition: tr.key,
                          }));
                          if (tr.key !== 'none') {
                            previewCurrentTransition(
                              tr.key,
                              activeSlide.transitionDurationMs || 650
                            );
                          }
                        }}
                        className={`p-2 rounded-xl border text-right text-[11px] font-bold transition ${
                          selected
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300'
                            : 'border-slate-200 dark:border-zinc-700 hover:border-amber-400 text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        {tr.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-zinc-800">
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                    سرعة الانتقال
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { ms: 400, label: 'سريع (0.4ث)' },
                      { ms: 650, label: 'متوسط (0.65ث)' },
                      { ms: 1050, label: 'سينمائي (1ث)' },
                    ].map((spd) => {
                      const activeSpd = (activeSlide.transitionDurationMs || 650) === spd.ms;
                      return (
                        <button
                          key={spd.ms}
                          type="button"
                          onClick={() => {
                            updateActiveSlide((sl) => ({
                              ...sl,
                              transitionDurationMs: spd.ms,
                            }));
                            if ((activeSlide.transition || 'none') !== 'none') {
                              previewCurrentTransition(activeSlide.transition, spd.ms);
                            }
                          }}
                          className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold transition ${
                            activeSpd
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          {spd.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {slides.length > 1 && (
                  <button
                    type="button"
                    onClick={handleApplyTransitionToAll}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100/70 transition"
                  >
                    تطبيق هذا الانتقال على كل الشرائح ({slides.length})
                  </button>
                )}
              </div>
            )}

            {leftToolTab === 'text' && (
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                  إضافة نصوص إلى الشريحة
                </p>
                <button
                  type="button"
                  onClick={() => handleAddText('heading')}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-right text-sm font-bold"
                >
                  + إضافة عنوان رئيسي كبير
                </button>
                <button
                  type="button"
                  onClick={() => handleAddText('body')}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-right text-xs font-medium"
                >
                  + إضافة فقرة نصية تفصيلية
                </button>
                <button
                  type="button"
                  onClick={() => handleAddText('badge')}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-amber-400/20 border border-amber-300 dark:border-amber-800 text-right text-xs font-bold text-amber-800 dark:text-amber-300"
                >
                  + إضافة بطاقة دعوة / زر تفاعلي
                </button>
              </div>
            )}

            {leftToolTab === 'elements' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                    إضافة أشكال هندسية
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleAddShape('rect')}
                      className="min-h-[44px] rounded-xl border border-slate-200 dark:border-zinc-700 flex flex-col items-center justify-center gap-1 text-[11px] hover:bg-slate-50 dark:hover:bg-zinc-800"
                    >
                      <Square className="w-4 h-4" />
                      <span>مربع</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddShape('circle')}
                      className="min-h-[44px] rounded-xl border border-slate-200 dark:border-zinc-700 flex flex-col items-center justify-center gap-1 text-[11px] hover:bg-slate-50 dark:hover:bg-zinc-800"
                    >
                      <Circle className="w-4 h-4" />
                      <span>دائرة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddShape('line')}
                      className="min-h-[44px] rounded-xl border border-slate-200 dark:border-zinc-700 flex flex-col items-center justify-center gap-1 text-[11px] hover:bg-slate-50 dark:hover:bg-zinc-800"
                    >
                      <Minus className="w-4 h-4" />
                      <span>خط</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                    خلفية الشريحة
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {BG_PRESETS.map((bg) => (
                      <button
                        key={bg.label}
                        type="button"
                        onClick={() =>
                          updateActiveSlide((sl) => ({
                            ...sl,
                            bgType: bg.bgType,
                            bgColor1: bg.c1,
                            bgColor2: bg.c2,
                          }))
                        }
                        className="p-2 rounded-xl border border-slate-200 dark:border-zinc-700 flex items-center gap-2 text-[11px] font-medium hover:border-emerald-500"
                      >
                        <span
                          className="w-5 h-5 rounded-md border border-black/10 shrink-0"
                          style={{
                            background:
                              bg.bgType === 'gradient'
                                ? `linear-gradient(135deg, ${bg.c1}, ${bg.c2})`
                                : bg.c1,
                          }}
                        />
                        <span className="truncate">{bg.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {activeSlide && (
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
                    <p className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                      ألوان مخصصة وحركة الشريحة
                    </p>
                    <div className="flex items-center gap-2">
                      <label className="flex-1 text-[11px] space-y-1">
                        <span>لون 1</span>
                        <input
                          type="color"
                          value={activeSlide.bgColor1}
                          onChange={(e) =>
                            updateActiveSlide((sl) => ({ ...sl, bgColor1: e.target.value }))
                          }
                          className="w-full h-9 rounded-lg cursor-pointer"
                        />
                      </label>
                      {activeSlide.bgType === 'gradient' && (
                        <label className="flex-1 text-[11px] space-y-1">
                          <span>لون 2</span>
                          <input
                            type="color"
                            value={activeSlide.bgColor2}
                            onChange={(e) =>
                              updateActiveSlide((sl) => ({ ...sl, bgColor2: e.target.value }))
                            }
                            className="w-full h-9 rounded-lg cursor-pointer"
                          />
                        </label>
                      )}
                    </div>
                    <select
                      value={activeSlide.motion}
                      onChange={(e) =>
                        updateActiveSlide((sl) => ({
                          ...sl,
                          motion: e.target.value as SlideMotion,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                    >
                      <option value="none">حركة: ثابت</option>
                      <option value="zoom">حركة: تكبير سينمائي</option>
                      <option value="slide">حركة: انزلاق أفقي</option>
                      <option value="pulse">حركة: نبض هادئ</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {leftToolTab === 'media' && (
              <div className="space-y-3">
                <label className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>رفع صورة من جهازك للتصميم</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAddUploadedImage}
                    className="hidden"
                  />
                </label>

                <p className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                  صور جاهزة سريعة
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    '/src/assets/images/feed_courtyard_photo_1795889558383.jpg',
                    '/src/assets/images/reel_espresso_vertical_1795889559742.jpg',
                    '/src/assets/images/story_skyline_vertical_1795889560027.jpg',
                    '/pwa-512x512.png',
                  ].map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => handleAddAssetImage(src)}
                      className="rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-700 hover:border-emerald-500 aspect-square"
                    >
                      <img
                        src={src}
                        alt="عنصر صورة"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Center Interactive Stage + Quick PowerPoint Transition Bar + Bottom Slides Filmstrip */}
        <section className="lg:col-span-6 space-y-3">
          <div className="bg-slate-200/70 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-6 flex items-center justify-center min-h-[420px]">
            {activeSlide && (
              <div
                ref={stageRef}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setSelectedElId(null);
                }}
                className="relative overflow-hidden shadow-xl rounded-xl select-none touch-none transition-transform duration-150"
                style={{
                  width: aspect === '9:16' ? 'min(100%, 310px)' : '100%',
                  maxWidth: aspect === '1:1' ? '440px' : aspect === '16:9' ? '640px' : '310px',
                  aspectRatio: `${dims.w} / ${dims.h}`,
                  perspective: '1200px',
                  background:
                    activeSlide.bgType === 'gradient'
                      ? `linear-gradient(135deg, ${activeSlide.bgColor1}, ${activeSlide.bgColor2})`
                      : activeSlide.bgColor1,
                  ...stageTransformStyle,
                }}
              >
                {/* Outgoing Slide Layer during PowerPoint Transition */}
                {outgoingSlide && activeTransition && getTransitionMeta(activeTransition.kind).outAnim && (
                  <div
                    key={`out_${activeTransition.key}`}
                    className="absolute inset-0 pointer-events-none ppt-anim-layer z-10"
                    style={{
                      background:
                        outgoingSlide.bgType === 'gradient'
                          ? `linear-gradient(135deg, ${outgoingSlide.bgColor1}, ${outgoingSlide.bgColor2})`
                          : outgoingSlide.bgColor1,
                      animationName: getTransitionMeta(activeTransition.kind).outAnim,
                      animationDuration: `${activeTransition.durationMs}ms`,
                      backfaceVisibility: 'hidden',
                    }}
                  >
                    {outgoingSlide.elements.map((el) => (
                      <div
                        key={el.id}
                        className="absolute"
                        style={{
                          left: `${el.x}%`,
                          top: `${el.y}%`,
                          width: `${el.w}%`,
                          height: `${el.h}%`,
                          opacity: el.opacity ?? 1,
                        }}
                      >
                        {el.type === 'shape' && (
                          <div
                            className="w-full h-full"
                            style={{
                              backgroundColor: el.color || '#10b981',
                              borderRadius:
                                el.shapeKind === 'circle' ? '9999px' : `${(el.borderRadius || 0) * 0.4}px`,
                            }}
                          />
                        )}
                        {el.type === 'image' && el.src && (
                          <img
                            src={el.src}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            style={{ borderRadius: `${(el.borderRadius || 0) * 0.4}px` }}
                          />
                        )}
                        {el.type === 'text' && (
                          <div
                            className="w-full h-full flex items-center px-2 overflow-hidden leading-snug"
                            style={{
                              color: el.color || '#ffffff',
                              backgroundColor: el.bgColor || 'transparent',
                              borderRadius: el.bgColor ? `${(el.borderRadius || 16) * 0.4}px` : 0,
                              fontWeight: el.fontWeight || '700',
                              fontSize: `clamp(11px, ${(el.fontSize || 48) * 0.036}vw, ${(el.fontSize || 48) * 0.45}px)`,
                              justifyContent:
                                el.textAlign === 'right'
                                  ? 'flex-start'
                                  : el.textAlign === 'left'
                                    ? 'flex-end'
                                    : 'center',
                              textAlign: el.textAlign || 'center',
                            }}
                          >
                            <span className="w-full whitespace-pre-wrap break-words">{el.text}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Active Incoming / Interactive Slide Layer (stable key per transition trigger avoids post-animation flicker) */}
                <div
                  key={`${activeSlide.id}_${slideAnimNonce}`}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setSelectedElId(null);
                  }}
                  className={`absolute inset-0 ${activeTransition && getTransitionMeta(activeTransition.kind).inAnim ? 'ppt-anim-layer z-20' : ''}`}
                  style={{
                    background:
                      activeSlide.bgType === 'gradient'
                        ? `linear-gradient(135deg, ${activeSlide.bgColor1}, ${activeSlide.bgColor2})`
                        : activeSlide.bgColor1,
                    animationName: activeTransition ? getTransitionMeta(activeTransition.kind).inAnim : undefined,
                    animationDuration: activeTransition ? `${activeTransition.durationMs}ms` : undefined,
                    backfaceVisibility: 'hidden',
                  }}
                >
                  {activeSlide.elements.map((el) => {
                    const isSel = el.id === selectedElId;
                    return (
                      <div
                        key={el.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedElId(el.id);
                          dragStateRef.current = {
                            elId: el.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: el.x,
                            origY: el.y,
                          };
                        }}
                        className={`absolute cursor-move ${
                          isSel ? 'ring-2 ring-amber-400 ring-offset-1' : 'hover:ring-1 hover:ring-white/60'
                        }`}
                        style={{
                          left: `${el.x}%`,
                          top: `${el.y}%`,
                          width: `${el.w}%`,
                          height: `${el.h}%`,
                          opacity: el.opacity ?? 1,
                        }}
                      >
                        {el.type === 'shape' && (
                          <div
                            className="w-full h-full"
                            style={{
                              backgroundColor: el.color || '#10b981',
                              borderRadius:
                                el.shapeKind === 'circle' ? '9999px' : `${(el.borderRadius || 0) * 0.4}px`,
                            }}
                          />
                        )}

                        {el.type === 'image' && el.src && (
                          <img
                            src={el.src}
                            alt="عنصر تصميم"
                            draggable={false}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover pointer-events-none"
                            style={{ borderRadius: `${(el.borderRadius || 0) * 0.4}px` }}
                          />
                        )}

                        {el.type === 'text' && (
                          <div
                            className="w-full h-full flex items-center px-2 overflow-hidden leading-snug"
                            style={{
                              color: el.color || '#ffffff',
                              backgroundColor: el.bgColor || 'transparent',
                              borderRadius: el.bgColor ? `${(el.borderRadius || 16) * 0.4}px` : 0,
                              fontWeight: el.fontWeight || '700',
                              fontSize: `clamp(11px, ${(el.fontSize || 48) * 0.036}vw, ${(el.fontSize || 48) * 0.45}px)`,
                              justifyContent:
                                el.textAlign === 'right'
                                  ? 'flex-start'
                                  : el.textAlign === 'left'
                                    ? 'flex-end'
                                    : 'center',
                              textAlign: el.textAlign || 'center',
                            }}
                          >
                            <span className="w-full whitespace-pre-wrap break-words">
                              {el.text}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* PowerPoint-style Per-Slide Transition Quick Bar */}
          {activeSlide && (slides.length > 1 || projectKind === 'presentation' || projectKind === 'video') && (
            <div className="bg-white dark:bg-zinc-900 border border-amber-200/80 dark:border-amber-900/50 rounded-2xl p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Wand2 className="w-4 h-4 shrink-0" />
                  <span>حركة انتقال الشريحة ({activeSlideIndex + 1}/{slides.length}):</span>
                  <span className="text-slate-700 dark:text-zinc-200">
                    {getTransitionMeta(activeSlide.transition).label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => previewCurrentTransition()}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>معاينة</span>
                  </button>
                  {slides.length > 1 && (
                    <button
                      type="button"
                      onClick={handleApplyTransitionToAll}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-700 hover:border-amber-400 text-[11px] font-semibold"
                    >
                      تطبيق على الكل
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {SLIDE_TRANSITION_META.map((tr) => {
                  const selected = (activeSlide.transition || 'none') === tr.key;
                  return (
                    <button
                      key={tr.key}
                      type="button"
                      onClick={() => {
                        updateActiveSlide((sl) => ({ ...sl, transition: tr.key }));
                        if (tr.key !== 'none') {
                          previewCurrentTransition(
                            tr.key,
                            activeSlide.transitionDurationMs || 650
                          );
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 border transition ${
                        selected
                          ? 'bg-amber-500 border-amber-500 text-white shadow-xs'
                          : 'bg-slate-50 dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:border-amber-400'
                      }`}
                    >
                      {tr.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Slides Filmstrip (Canva / PowerPoint Deck Manager) */}
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {slides.map((sl, idx) => {
              const tMeta = getTransitionMeta(sl.transition);
              return (
                <div
                  key={sl.id}
                  className={`shrink-0 rounded-xl border p-2 flex items-center gap-2 transition ${
                    idx === activeSlideIndex
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-zinc-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => navigateToSlide(idx)}
                    className="flex items-center gap-2 text-right"
                  >
                    <span
                      className="w-8 h-6 rounded-md border border-black/10 shrink-0"
                      style={{
                        background:
                          sl.bgType === 'gradient'
                            ? `linear-gradient(135deg, ${sl.bgColor1}, ${sl.bgColor2})`
                            : sl.bgColor1,
                      }}
                    />
                    <div className="text-right">
                      <span className="block text-xs font-semibold whitespace-nowrap max-w-[110px] truncate">
                        {sl.name}
                      </span>
                      {tMeta.key !== 'none' && (
                        <span className="block text-[10px] font-medium text-amber-600 dark:text-amber-400">
                          {tMeta.shortLabel}
                        </span>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDuplicateSlide(idx)}
                    className="p-1 text-slate-400 hover:text-emerald-600"
                    title="تكرار الشريحة"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {slides.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSlide(idx)}
                      className="p-1 text-slate-400 hover:text-rose-500"
                      title="حذف الشريحة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={handleAddSlide}
              className="min-h-[40px] px-3 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:border-emerald-500 shrink-0 flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>شريحة جديدة</span>
            </button>
          </div>
        </section>

        {/* Left Properties Inspector */}
        <aside className="lg:col-span-3 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 pb-2.5">
            <h3 className="text-xs font-bold flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-emerald-600" />
              <span>خصائص العنصر المحدد</span>
            </h3>
            {selectedEl && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleMoveLayer('up')}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
                  title="تقديم للأمام"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveLayer('down')}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
                  title="إرسال للخلف"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateSelected}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
                  title="نسخ العنصر"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="حذف العنصر"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {!selectedEl ? (
            <div className="py-6 text-center text-xs text-slate-400 space-y-2">
              <Sparkles className="w-6 h-6 mx-auto opacity-60" />
              <p>اضغط على أي نص أو شكل أو صورة داخل التصميم لتحريرها أو اسحبها لتحريك مكانها.</p>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {selectedEl.type === 'text' && (
                <>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">النص</label>
                    <textarea
                      rows={3}
                      value={selectedEl.text || ''}
                      onChange={(e) => updateSelectedElement({ text: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-slate-500 mb-1">
                        حجم الخط ({selectedEl.fontSize || 48})
                      </label>
                      <input
                        type="range"
                        min={20}
                        max={120}
                        value={selectedEl.fontSize || 48}
                        onChange={(e) =>
                          updateSelectedElement({ fontSize: Number(e.target.value) })
                        }
                        className="w-full accent-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-500 mb-1">لون النص</label>
                      <input
                        type="color"
                        value={selectedEl.color || '#ffffff'}
                        onChange={(e) => updateSelectedElement({ color: e.target.value })}
                        className="w-full h-8 rounded-lg cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => updateSelectedElement({ textAlign: 'right' })}
                        className={`p-1.5 rounded ${selectedEl.textAlign === 'right' ? 'bg-white dark:bg-zinc-900 shadow-xs' : ''}`}
                      >
                        <AlignRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedElement({ textAlign: 'center' })}
                        className={`p-1.5 rounded ${selectedEl.textAlign === 'center' ? 'bg-white dark:bg-zinc-900 shadow-xs' : ''}`}
                      >
                        <AlignCenter className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedElement({ textAlign: 'left' })}
                        className={`p-1.5 rounded ${selectedEl.textAlign === 'left' ? 'bg-white dark:bg-zinc-900 shadow-xs' : ''}`}
                      >
                        <AlignLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          fontWeight: selectedEl.fontWeight === '700' ? '400' : '700',
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg border font-bold ${
                        selectedEl.fontWeight === '700'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700'
                          : 'border-slate-200 dark:border-zinc-700'
                      }`}
                    >
                      عريض B
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="text-slate-500">خلفية للنص</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={selectedEl.bgColor || '#0f172a'}
                        onChange={(e) => updateSelectedElement({ bgColor: e.target.value })}
                        className="w-8 h-7 rounded cursor-pointer"
                      />
                      {selectedEl.bgColor && (
                        <button
                          type="button"
                          onClick={() => updateSelectedElement({ bgColor: undefined })}
                          className="text-[11px] text-rose-500 hover:underline"
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}

              {selectedEl.type === 'shape' && (
                <div>
                  <label className="block font-medium text-slate-500 mb-1">لون الشكل</label>
                  <input
                    type="color"
                    value={selectedEl.color || '#10b981'}
                    onChange={(e) => updateSelectedElement({ color: e.target.value })}
                    className="w-full h-9 rounded-lg cursor-pointer"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
                <div>
                  <label className="block text-slate-500 mb-1 tabular-nums">
                    العرض ({Math.round(selectedEl.w)}%)
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={selectedEl.w}
                    onChange={(e) => updateSelectedElement({ w: Number(e.target.value) })}
                    className="w-full accent-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1 tabular-nums">
                    الارتفاع ({Math.round(selectedEl.h)}%)
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={100}
                    value={selectedEl.h}
                    onChange={(e) => updateSelectedElement({ h: Number(e.target.value) })}
                    className="w-full accent-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1 tabular-nums">
                    الشفافية ({Math.round((selectedEl.opacity ?? 1) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round((selectedEl.opacity ?? 1) * 100)}
                    onChange={(e) =>
                      updateSelectedElement({ opacity: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1 tabular-nums">
                    استدارة الحواف
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={selectedEl.borderRadius || 0}
                    onChange={(e) =>
                      updateSelectedElement({ borderRadius: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-600"
                  />
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Fullscreen Presentation Mode with PowerPoint Transitions */}
      {fullscreenDeck && activeSlide && (
        <div className="fixed inset-0 z-50 bg-zinc-950 text-white flex flex-col">
          <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-white/85 tabular-nums">
                شريحة {activeSlideIndex + 1} من {slides.length} · {activeSlide.name}
              </span>
              {activeSlide.transition && activeSlide.transition !== 'none' && (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[11px] font-bold">
                  انتقال: {getTransitionMeta(activeSlide.transition).shortLabel}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {slides.length > 1 && (
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    isPlaying
                      ? 'bg-amber-500 text-white'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isPlaying ? 'إيقاف التشغيل التلقائي' : 'تشغيل تلقائي'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={exporting}
                onClick={handleDownloadPdf}
                className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <FileDown className="w-4 h-4" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handleDownloadWord}
                className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <FileText className="w-4 h-4" />
                <span>Word</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setFullscreenDeck(false);
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>إنهاء العرض</span>
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center p-4 sm:p-8 relative">
            <button
              type="button"
              onClick={() => navigateToSlide(activeSlideIndex - 1)}
              className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
              aria-label="الشريحة السابقة"
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            <div
              onClick={() => {
                if (slides.length > 1) navigateToSlide(activeSlideIndex + 1);
              }}
              className={`relative overflow-hidden shadow-2xl rounded-2xl mx-4 ${slides.length > 1 ? 'cursor-pointer' : ''}`}
              title={slides.length > 1 ? 'اضغط للانتقال إلى الشريحة التالية' : undefined}
              style={{
                width: aspect === '9:16' ? 'min(80vh * 0.56, 400px)' : 'min(86vw, 960px)',
                aspectRatio: `${dims.w} / ${dims.h}`,
                perspective: '1400px',
                background:
                  activeSlide.bgType === 'gradient'
                    ? `linear-gradient(135deg, ${activeSlide.bgColor1}, ${activeSlide.bgColor2})`
                    : activeSlide.bgColor1,
              }}
            >
              {outgoingSlide && activeTransition && getTransitionMeta(activeTransition.kind).outAnim && (
                <div
                  key={`fs_out_${activeTransition.key}`}
                  className="absolute inset-0 pointer-events-none ppt-anim-layer z-10"
                  style={{
                    background:
                      outgoingSlide.bgType === 'gradient'
                        ? `linear-gradient(135deg, ${outgoingSlide.bgColor1}, ${outgoingSlide.bgColor2})`
                        : outgoingSlide.bgColor1,
                    animationName: getTransitionMeta(activeTransition.kind).outAnim,
                    animationDuration: `${activeTransition.durationMs}ms`,
                    backfaceVisibility: 'hidden',
                  }}
                >
                  {outgoingSlide.elements.map((el) => (
                    <div
                      key={el.id}
                      className="absolute"
                      style={{
                        left: `${el.x}%`,
                        top: `${el.y}%`,
                        width: `${el.w}%`,
                        height: `${el.h}%`,
                        opacity: el.opacity ?? 1,
                      }}
                    >
                      {el.type === 'shape' && (
                        <div
                          className="w-full h-full"
                          style={{
                            backgroundColor: el.color || '#10b981',
                            borderRadius:
                              el.shapeKind === 'circle' ? '9999px' : `${(el.borderRadius || 0) * 0.6}px`,
                          }}
                        />
                      )}
                      {el.type === 'image' && el.src && (
                        <img
                          src={el.src}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          style={{ borderRadius: `${(el.borderRadius || 0) * 0.6}px` }}
                        />
                      )}
                      {el.type === 'text' && (
                        <div
                          className="w-full h-full flex items-center px-3"
                          style={{
                            color: el.color || '#ffffff',
                            backgroundColor: el.bgColor || 'transparent',
                            borderRadius: el.bgColor ? `${(el.borderRadius || 16) * 0.6}px` : 0,
                            fontWeight: el.fontWeight || '700',
                            fontSize: `clamp(16px, ${(el.fontSize || 48) * 0.055}vw, ${(el.fontSize || 48) * 0.72}px)`,
                            justifyContent:
                              el.textAlign === 'right'
                                ? 'flex-start'
                                : el.textAlign === 'left'
                                  ? 'flex-end'
                                  : 'center',
                            textAlign: el.textAlign || 'center',
                          }}
                        >
                          <span className="w-full whitespace-pre-wrap">{el.text}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div
                key={`fs_${activeSlide.id}_${slideAnimNonce}`}
                className={`absolute inset-0 ${activeTransition && getTransitionMeta(activeTransition.kind).inAnim ? 'ppt-anim-layer z-20' : ''}`}
                style={{
                  background:
                    activeSlide.bgType === 'gradient'
                      ? `linear-gradient(135deg, ${activeSlide.bgColor1}, ${activeSlide.bgColor2})`
                      : activeSlide.bgColor1,
                  animationName: activeTransition ? getTransitionMeta(activeTransition.kind).inAnim : undefined,
                  animationDuration: activeTransition ? `${activeTransition.durationMs}ms` : undefined,
                  backfaceVisibility: 'hidden',
                }}
              >
                {activeSlide.elements.map((el) => (
                  <div
                    key={el.id}
                    className="absolute"
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${el.w}%`,
                      height: `${el.h}%`,
                      opacity: el.opacity ?? 1,
                    }}
                  >
                    {el.type === 'shape' && (
                      <div
                        className="w-full h-full"
                        style={{
                          backgroundColor: el.color || '#10b981',
                          borderRadius:
                            el.shapeKind === 'circle' ? '9999px' : `${(el.borderRadius || 0) * 0.6}px`,
                        }}
                      />
                    )}
                    {el.type === 'image' && el.src && (
                      <img
                        src={el.src}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        style={{ borderRadius: `${(el.borderRadius || 0) * 0.6}px` }}
                      />
                    )}
                    {el.type === 'text' && (
                      <div
                        className="w-full h-full flex items-center px-3"
                        style={{
                          color: el.color || '#ffffff',
                          backgroundColor: el.bgColor || 'transparent',
                          borderRadius: el.bgColor ? `${(el.borderRadius || 16) * 0.6}px` : 0,
                          fontWeight: el.fontWeight || '700',
                          fontSize: `clamp(16px, ${(el.fontSize || 48) * 0.055}vw, ${(el.fontSize || 48) * 0.72}px)`,
                          justifyContent:
                            el.textAlign === 'right'
                              ? 'flex-start'
                              : el.textAlign === 'left'
                                ? 'flex-end'
                                : 'center',
                          textAlign: el.textAlign || 'center',
                        }}
                      >
                        <span className="w-full whitespace-pre-wrap">{el.text}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigateToSlide(activeSlideIndex + 1)}
              className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
              aria-label="الشريحة التالية"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          </div>

          {slides.length > 1 && (
            <div className="px-5 py-2.5 border-t border-white/10 flex items-center justify-center gap-2 overflow-x-auto no-scrollbar">
              {slides.map((sl, idx) => (
                <button
                  key={sl.id}
                  type="button"
                  onClick={() => navigateToSlide(idx)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
                    idx === activeSlideIndex
                      ? 'bg-amber-500 text-white'
                      : 'bg-white/10 text-white/75 hover:bg-white/20'
                  }`}
                >
                  {idx + 1}. {getTransitionMeta(sl.transition).shortLabel}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Direct Publish to App Modal */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[86dvh] overflow-hidden">
            <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="font-bold text-sm">نشر التصميم في inwhatgrap</h3>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePublishToApp} className="p-4 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-zinc-800 rounded-xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setPublishTarget('post')}
                  className={`py-2 rounded-lg ${
                    publishTarget === 'post' ? 'bg-white dark:bg-zinc-900 shadow-xs' : ''
                  }`}
                >
                  منشور
                </button>
                <button
                  type="button"
                  onClick={() => setPublishTarget('reel')}
                  className={`py-2 rounded-lg ${
                    publishTarget === 'reel' ? 'bg-white dark:bg-zinc-900 shadow-xs' : ''
                  }`}
                >
                  ريلز
                </button>
                <button
                  type="button"
                  onClick={() => setPublishTarget('story')}
                  className={`py-2 rounded-lg ${
                    publishTarget === 'story' ? 'bg-white dark:bg-zinc-900 shadow-xs' : ''
                  }`}
                >
                  قصة 24س
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                  وصف التصميم
                </label>
                <textarea
                  rows={3}
                  value={publishCaption}
                  onChange={(e) => setPublishCaption(e.target.value)}
                  placeholder="أضف تعليقاً على تصميمك..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm resize-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPublishModal(false)}
                  className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={publishing}
                  className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {publishing && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{publishing ? 'جاري التجهيز والنشر...' : 'نشر الآن'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Presentation Builder Modal */}
      {showAiDeckModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden">
            <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <h3 className="font-bold text-sm">إنشاء عرض تقديمي بالذكاء الاصطناعي</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAiDeckModal(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGenerateAiPresentation();
              }}
              className="flex-1 overflow-y-auto p-4 space-y-4"
            >
              {aiDeckError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {aiDeckError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-200 mb-1.5">
                  موضوع العرض التقديمي
                </label>
                <textarea
                  rows={2}
                  value={aiDeckTopic}
                  onChange={(e) => setAiDeckTopic(e.target.value)}
                  placeholder="اكتب موضوع العرض أو الفكرة الرئيسية..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    'مستقبل الطاقة المتجددة في سلطنة عمان',
                    'خطة إطلاق متجر إلكتروني ناجح',
                    'أهمية الذكاء الاصطناعي في التعليم الحديث',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setAiDeckTopic(sample)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-medium text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-200">
                      عدد الشرائح (حتى 20 شريحة)
                    </label>
                    <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                      {aiDeckSlideCount} شريحة
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1 p-1 bg-slate-100 dark:bg-zinc-800 rounded-xl">
                    {[4, 6, 8, 12, 16, 20].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setAiDeckSlideCount(n)}
                        className={`py-1.5 rounded-lg text-xs font-bold tabular-nums transition ${
                          aiDeckSlideCount === n
                            ? 'bg-white dark:bg-zinc-900 text-amber-600 shadow-xs'
                            : 'text-slate-600 dark:text-zinc-400'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={20}
                    step={1}
                    value={aiDeckSlideCount}
                    onChange={(e) => setAiDeckSlideCount(Number(e.target.value))}
                    className="w-full mt-2 accent-amber-500 cursor-pointer"
                    aria-label="عدد الشرائح"
                  />
                  {aiDeckSlideCount >= 12 && (
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      توليد {aiDeckSlideCount} شريحة يستغرق بضع ثوانٍ إضافية.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-200 mb-1.5">
                    الجمهور أو النبرة (اختياري)
                  </label>
                  <input
                    type="text"
                    value={aiDeckAudience}
                    onChange={(e) => setAiDeckAudience(e.target.value)}
                    placeholder="مثال: طلاب، مستثمرون، مبسط..."
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-200 mb-1.5">
                  نمط الألوان والتصميم
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'modern', label: 'عصري داكن', c1: '#0f172a', c2: '#10b981' },
                      { key: 'academic', label: 'أكاديمي نظيف', c1: '#1e3a8a', c2: '#eff6ff' },
                      { key: 'vibrant', label: 'إبداعي دافئ', c1: '#be123c', c2: '#f59e0b' },
                      { key: 'emerald', label: 'زمردي احترافي', c1: '#064e3b', c2: '#059669' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setAiDeckStyle(st.key)}
                      className={`p-2.5 rounded-xl border text-right flex items-center gap-2.5 text-xs font-bold transition ${
                        aiDeckStyle === st.key
                          ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                          : 'border-slate-200 dark:border-zinc-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-lg shrink-0 border border-black/10"
                        style={{ background: `linear-gradient(135deg, ${st.c1}, ${st.c2})` }}
                      />
                      <span>{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowAiDeckModal(false)}
                  className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={generatingAiDeck || aiDeckTopic.trim().length < 2}
                  className="min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {generatingAiDeck ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>
                    {generatingAiDeck ? 'جاري تصميم الشرائح بالـ AI...' : 'إنشاء العرض الآن'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
