import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Expand,
  Film,
  Heart,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  Plus,
  RectangleHorizontal,
  Send,
  Shrink,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import type { PostItem, User } from '../types';
import { useDeviceLayout } from '../contexts/DeviceLayoutContext';
import { apiRequest, formatRelativeTime, isAdminOrAssistant } from '../utils/api';
import { Avatar, UserBadges } from './Avatar';
import { ImageLightboxModal } from './ImageLightboxModal';

interface ReelsViewProps {
  me: User;
  users: User[];
  posts: PostItem[];
  onCreateReel: () => void;
  onOpenProfile: (userId: string) => void;
  onStartDirectChat: (userId: string) => void;
  onSharePost: (post: PostItem) => void;
  onPostUpdated: (post: PostItem) => void;
  onPostDeleted: (postId: string) => void;
  onNotify?: (msg: string) => void;
}

const REEL_THEMES: Record<string, string> = {
  'emerald-coral': 'bg-gradient-to-br from-emerald-700 via-teal-800 to-rose-700',
  'midnight-amber': 'bg-gradient-to-br from-zinc-950 via-slate-900 to-amber-800',
  'rose-indigo': 'bg-gradient-to-br from-rose-700 via-pink-800 to-indigo-900',
};

export const ReelsView: React.FC<ReelsViewProps> = ({
  me,
  users,
  posts,
  onCreateReel,
  onOpenProfile,
  onStartDirectChat,
  onSharePost,
  onPostUpdated,
  onPostDeleted,
  onNotify,
}) => {
  const { resolvedMode } = useDeviceLayout();
  const isPhone = resolvedMode === 'phone';
  const isTablet = resolvedMode === 'tablet';
  const reels = posts.filter((p) => p.kind === 'reel');
  const [muted, setMuted] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wideMode, setWideMode] = useState(true);
  const [fitContain, setFitContain] = useState(false);
  const [activeCommentsReel, setActiveCommentsReel] = useState<PostItem | null>(null);
  const [commentText, setCommentText] = useState('');
  const [deletingIds, setDeletingIds] = useState<Record<string, boolean>>({});
  const [zoomMedia, setZoomMedia] = useState<{
    src: string;
    caption?: string;
    authorName?: string;
  } | null>(null);

  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);

  const scrollToReel = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(reels.length - 1, idx));
      const el = cardRefs.current[clamped];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setActiveIndex(clamped);
    },
    [reels.length]
  );

  // Track visible reel and control video playback cleanly
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idxStr = entry.target.getAttribute('data-reel-index');
            const idx = idxStr ? Number(idxStr) : 0;
            if (Number.isFinite(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { root, threshold: [0.6] }
    );

    cardRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [reels.length]);

  useEffect(() => {
    videoRefs.current.forEach((vid, i) => {
      if (!vid) return;
      if (i === activeIndex) {
        vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    });
  }, [activeIndex, reels.length]);

  // Keyboard ArrowUp / ArrowDown navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeCommentsReel || zoomMedia) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToReel(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToReel(activeIndex - 1);
      } else if (e.key === 'Escape' && isFullscreen) {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        setIsFullscreen(false);
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [activeIndex, activeCommentsReel, zoomMedia, isFullscreen, scrollToReel]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else if (stageWrapperRef.current?.requestFullscreen) {
        await stageWrapperRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        setIsFullscreen((f) => !f);
      }
    } catch {
      setIsFullscreen((f) => !f);
    }
  };

  const handleLike = async (postId: string) => {
    try {
      const res = await apiRequest<{ post: PostItem }>(`/api/posts/${postId}/like`, {
        method: 'POST',
      });
      onPostUpdated(res.post);
    } catch (err) {
      if (err instanceof Error && err.message.includes('المنشور غير موجود')) {
        onPostDeleted(postId);
      } else {
        onNotify?.(err instanceof Error ? err.message : 'تعذر التفاعل مع الريلز.');
      }
    }
  };

  const handleDelete = async (postId: string) => {
    if (deletingIds[postId]) return;
    setDeletingIds((prev) => ({ ...prev, [postId]: true }));
    try {
      await apiRequest(`/api/posts/${postId}`, { method: 'DELETE' });
      onPostDeleted(postId);
    } catch (err) {
      if (err instanceof Error && err.message.includes('المنشور غير موجود')) {
        onPostDeleted(postId);
      } else {
        onNotify?.(err instanceof Error ? err.message : 'تعذر حذف الريلز.');
      }
    } finally {
      setDeletingIds((prev) => {
        const next = { ...prev };
        delete next[postId];
        return next;
      });
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommentsReel || !commentText.trim()) return;
    try {
      const res = await apiRequest<{ post: PostItem }>(
        `/api/posts/${activeCommentsReel.id}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({ text: commentText.trim() }),
        }
      );
      onPostUpdated(res.post);
      setActiveCommentsReel(res.post);
      setCommentText('');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر إضافة التعليق.');
    }
  };

  if (reels.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-12 text-center space-y-4">
          <Film className="w-10 h-10 text-rose-500 mx-auto" />
          <p className="font-bold text-base">لا توجد مقاطع ريلز بعد</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            انشر أول مقطع فيديو أو بطاقة ريلز وابدأ التقليب العمودي على طريقة إنستغرام.
          </p>
          <button
            type="button"
            onClick={onCreateReel}
            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>أنشئ أول ريلز الآن</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stageWrapperRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-black flex flex-col'
          : isPhone
            ? 'relative w-full h-[calc(100dvh-124px-env(safe-area-inset-bottom))] bg-zinc-950 flex flex-col overflow-hidden'
            : isTablet
              ? 'relative w-full h-[calc(100dvh-56px)] bg-zinc-950 flex flex-col overflow-hidden'
              : 'relative w-full h-[calc(100dvh-64px)] bg-zinc-950 flex flex-col overflow-hidden'
      }
    >
      {/* Floating Header Bar */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-black/55 backdrop-blur-md text-white text-xs font-semibold">
          <Film className="w-4 h-4 text-rose-500" />
          <span>الريلز</span>
          <span className="text-zinc-300 tabular-nums">
            ({activeIndex + 1}/{reels.length})
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWideMode((w) => !w)}
            className="hidden sm:flex h-9 px-3 rounded-2xl bg-black/55 backdrop-blur-md text-white text-xs font-semibold items-center gap-1.5 hover:bg-black/80 transition"
            title={wideMode ? 'تصغير عرض الإطار' : 'توسيع مساحة الفيديو'}
          >
            <RectangleHorizontal className="w-4 h-4" />
            <span>{wideMode ? 'عرض موسّع' : 'توسيع العرض'}</span>
          </button>
          <button
            type="button"
            onClick={() => setFitContain((f) => !f)}
            className="h-9 px-3 rounded-2xl bg-black/55 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-black/80 transition"
            title={fitContain ? 'ملء مساحة الإطار' : 'إظهار كامل أبعاد الفيديو'}
          >
            {fitContain ? <Expand className="w-4 h-4" /> : <Shrink className="w-4 h-4" />}
            <span className="hidden sm:inline">{fitContain ? 'ملء الإطار' : 'كامل الفيديو'}</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="h-9 px-3 rounded-2xl bg-black/55 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-black/80 transition"
            title={isFullscreen ? 'إنهاء ملء الشاشة' : 'وضع ملء الشاشة'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
          </button>
          <button
            type="button"
            onClick={onCreateReel}
            className="h-9 px-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition"
          >
            <Plus className="w-4 h-4" />
            <span>نشر ريلز</span>
          </button>
        </div>
      </div>

      {/* Desktop/Quick Vertical Flip Controls */}
      {reels.length > 1 && (
        <div className="hidden sm:flex flex-col gap-2 absolute left-5 top-1/2 -translate-y-1/2 z-20">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => scrollToReel(activeIndex - 1)}
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center disabled:opacity-25 transition"
            title="الريلز السابق"
            aria-label="الريلز السابق"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            disabled={activeIndex >= reels.length - 1}
            onClick={() => scrollToReel(activeIndex + 1)}
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center disabled:opacity-25 transition"
            title="الريلز التالي"
            aria-label="الريلز التالي"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Instagram-style Vertical Snap Feed */}
      <div
        ref={scrollerRef}
        className="flex-1 overflow-y-auto snap-y snap-mandatory scroll-smooth no-scrollbar"
      >
        {reels.map((reel, idx) => {
          const author = users.find((u) => u.id === reel.authorId);
          if (!author) return null;
          const isLiked = reel.likes.includes(me.id);
          const canDelete =
            reel.authorId === me.id ||
            (isAdminOrAssistant(me) && !(me.role === 'assistant_admin' && author.role === 'admin'));

          return (
            <div
              key={reel.id}
              data-reel-index={idx}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              className={`h-full w-full snap-start snap-always flex items-center justify-center ${
                isPhone ? 'p-0' : 'px-4 py-1.5'
              }`}
            >
              <div
                className={`relative w-full h-full ${
                  isFullscreen
                    ? 'max-w-none sm:max-w-6xl sm:rounded-2xl'
                    : isPhone
                      ? 'max-w-none rounded-none border-0'
                      : wideMode
                        ? 'max-w-[740px] md:max-w-[840px] lg:max-w-[960px] rounded-3xl border border-zinc-800'
                        : 'max-w-[480px] rounded-3xl border border-zinc-800'
                } overflow-hidden bg-black shadow-2xl flex flex-col justify-between transition-all`}
              >
                {/* Media Layer */}
                <div className="absolute inset-0 flex items-center justify-center bg-black">
                  {reel.mediaType === 'video' ? (
                    <video
                      ref={(el) => {
                        videoRefs.current[idx] = el;
                      }}
                      src={reel.mediaUrl}
                      autoPlay={idx === activeIndex}
                      loop
                      muted={muted}
                      playsInline
                      onClick={() => {
                        const vid = videoRefs.current[idx];
                        if (!vid) return;
                        if (vid.paused) vid.play().catch(() => {});
                        else vid.pause();
                      }}
                      className={`w-full h-full cursor-pointer ${
                        fitContain ? 'object-contain' : 'object-cover'
                      }`}
                    />
                  ) : reel.mediaType === 'text-card' ? (
                    <div
                      className={`w-full h-full flex items-center justify-center p-8 text-center text-white text-2xl sm:text-3xl font-bold leading-relaxed ${
                        REEL_THEMES[reel.bgTheme || 'emerald-coral'] || REEL_THEMES['emerald-coral']
                      }`}
                    >
                      {reel.caption}
                    </div>
                  ) : (
                    <img
                      src={reel.mediaUrl}
                      alt={reel.caption || author.fullName}
                      referrerPolicy="no-referrer"
                      onClick={() =>
                        setZoomMedia({
                          src: reel.mediaUrl,
                          caption: reel.caption,
                          authorName: author.fullName,
                        })
                      }
                      className={`w-full h-full cursor-zoom-in ${
                        fitContain ? 'object-contain' : 'object-cover'
                      }`}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/45 pointer-events-none" />
                </div>

                {/* Top Reel Controls */}
                <div className="relative z-10 pt-14 sm:pt-4 px-4 flex items-center justify-end gap-2">
                  {reel.mediaType === 'image' && (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomMedia({
                          src: reel.mediaUrl,
                          caption: reel.caption,
                          authorName: author.fullName,
                        })
                      }
                      className="w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80"
                      title="تكبير الصورة وملء الشاشة"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                  )}
                  {reel.mediaType === 'video' && (
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80"
                      aria-label="تبديل الصوت"
                    >
                      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      disabled={Boolean(deletingIds[reel.id])}
                      onClick={() => handleDelete(reel.id)}
                      className="w-9 h-9 rounded-full bg-black/55 text-rose-400 hover:bg-rose-600 hover:text-white disabled:opacity-40 flex items-center justify-center transition"
                      aria-label="حذف الريلز"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Bottom Overlay + Vertical Action Rail */}
                <div className="relative z-10 p-4 flex items-end justify-between gap-4">
                  <div className="flex-1 min-w-0 space-y-2 text-white">
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        src={author.avatarUrl}
                        name={author.fullName}
                        size="sm"
                        onClick={() => onOpenProfile(author.id)}
                      />
                      <button
                        type="button"
                        onClick={() => onOpenProfile(author.id)}
                        className="font-bold text-sm flex items-center gap-1 truncate hover:underline"
                      >
                        <span className="truncate">{author.fullName}</span>
                        <UserBadges
                          isVerified={author.isVerified}
                          isAdmin={author.role === 'admin'}
                          isAssistantAdmin={author.role === 'assistant_admin'}
                        />
                      </button>
                    </div>
                    {reel.mediaType !== 'text-card' && reel.caption && (
                      <p className="text-sm text-zinc-100 leading-relaxed line-clamp-3">
                        {reel.caption}
                      </p>
                    )}
                    <p className="text-[11px] text-zinc-300">
                      {reel.location ? `${reel.location} · ` : ''}
                      {formatRelativeTime(reel.createdAt)} · اسحب للأعلى أو الأسفل للتقليب
                    </p>
                  </div>

                  {/* Action Rail */}
                  <div className="flex flex-col items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLike(reel.id)}
                      className="flex flex-col items-center gap-1 text-white"
                    >
                      <span
                        className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-md transition ${
                          isLiked ? 'bg-rose-600' : 'bg-black/45 hover:bg-black/70'
                        }`}
                      >
                        <Heart className={`w-5 h-5 ${isLiked ? 'fill-white' : ''}`} />
                      </span>
                      <span className="text-xs font-semibold tabular-nums">{reel.likes.length}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveCommentsReel(reel)}
                      className="flex flex-col items-center gap-1 text-white"
                    >
                      <span className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md flex items-center justify-center">
                        <MessageCircle className="w-5 h-5" />
                      </span>
                      <span className="text-xs font-semibold tabular-nums">
                        {reel.comments.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSharePost(reel)}
                      className="flex flex-col items-center gap-1 text-white"
                    >
                      <span className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md flex items-center justify-center">
                        <Send className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-medium">مشاركة</span>
                    </button>

                    {author.id !== me.id && (
                      <button
                        type="button"
                        onClick={() => onStartDirectChat(author.id)}
                        className="flex flex-col items-center gap-1 text-white"
                      >
                        <span className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center">
                          <MessageSquare className="w-5 h-5" />
                        </span>
                        <span className="text-[11px] font-medium">دردشة</span>
                      </button>
                    )}

                    {/* Mobile quick next-reel arrow */}
                    {idx < reels.length - 1 && (
                      <button
                        type="button"
                        onClick={() => scrollToReel(idx + 1)}
                        className="sm:hidden w-9 h-9 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white"
                        aria-label="الريلز التالي"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Reel Comments Drawer */}
      {activeCommentsReel && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="font-bold text-sm">التعليقات ({activeCommentsReel.comments.length})</h3>
              <button
                type="button"
                onClick={() => setActiveCommentsReel(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-72 overflow-y-auto space-y-3">
              {activeCommentsReel.comments.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">لا توجد تعليقات بعد.</p>
              ) : (
                activeCommentsReel.comments.map((c) => {
                  const ca = users.find((u) => u.id === c.authorId);
                  return (
                    <div key={c.id} className="flex items-start gap-2.5">
                      <Avatar src={ca?.avatarUrl} name={ca?.fullName || 'عضو'} size="xs" />
                      <div className="text-xs">
                        <span className="font-bold ml-1.5">{ca?.fullName || 'عضو'}</span>
                        <span className="text-slate-700 dark:text-zinc-300">{c.text}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <form
              onSubmit={handleAddComment}
              className="p-4 border-t border-slate-200 dark:border-zinc-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="اكتب تعليقاً..."
                className="flex-1 h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={!commentText.trim()}
                className="px-4 h-10 rounded-xl bg-emerald-600 text-white text-xs font-semibold disabled:opacity-40"
              >
                إرسال
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Zoomable Image Lightbox */}
      <ImageLightboxModal
        src={zoomMedia?.src || null}
        caption={zoomMedia?.caption}
        authorName={zoomMedia?.authorName}
        onClose={() => setZoomMedia(null)}
      />
    </div>
  );
};
