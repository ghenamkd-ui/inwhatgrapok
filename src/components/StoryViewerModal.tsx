import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Send, Trash2, X, ZoomIn } from 'lucide-react';
import type { StoryItem, User } from '../types';
import { formatRelativeTime, isAdminOrAssistant } from '../utils/api';
import { Avatar, UserBadges } from './Avatar';
import { ImageLightboxModal } from './ImageLightboxModal';

interface StoryViewerModalProps {
  me: User;
  users: User[];
  stories: StoryItem[];
  initialAuthorId: string | null;
  onClose: () => void;
  onViewStory: (storyId: string) => void;
  onDeleteStory: (storyId: string) => void;
  onReplyToAuthor: (authorId: string, text: string) => Promise<void>;
}

const THEME_BG: Record<string, string> = {
  'emerald-coral': 'bg-gradient-to-br from-emerald-600 via-teal-700 to-rose-600',
  'midnight-amber': 'bg-gradient-to-br from-zinc-900 via-slate-800 to-amber-700',
  'rose-indigo': 'bg-gradient-to-br from-rose-600 via-pink-700 to-indigo-800',
};

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  me,
  users,
  stories,
  initialAuthorId,
  onClose,
  onViewStory,
  onDeleteStory,
  onReplyToAuthor,
}) => {
  const authorStories = stories.filter((s) => s.authorId === initialAuthorId);
  const [index, setIndex] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [zoomedSrc, setZoomedSrc] = useState<string | null>(null);

  useEffect(() => {
    setIndex(0);
  }, [initialAuthorId]);

  const currentStory = authorStories[index];
  const author = users.find((u) => u.id === initialAuthorId);

  useEffect(() => {
    if (currentStory && !currentStory.viewers.includes(me.id)) {
      onViewStory(currentStory.id);
    }
  }, [currentStory, me.id, onViewStory]);

  if (!initialAuthorId || !currentStory || !author) return null;

  const canDelete =
    currentStory.authorId === me.id ||
    (isAdminOrAssistant(me) && !(me.role === 'assistant_admin' && author.role === 'admin'));

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || author.id === me.id) return;
    setSending(true);
    try {
      await onReplyToAuthor(author.id, `رد على قصتك: ${replyText.trim()}`);
      setReplyText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-6">
      <div className="relative w-full max-w-md h-full sm:h-[88vh] sm:rounded-3xl overflow-hidden bg-zinc-900 flex flex-col justify-between">
        {/* Background Media or Text Story */}
        <div className="absolute inset-0">
          {currentStory.mediaType === 'video' ? (
            <video
              src={currentStory.mediaUrl}
              autoPlay
              loop
              playsInline
              controls={false}
              className="w-full h-full object-cover"
            />
          ) : currentStory.mediaType === 'text' ? (
            <div
              className={`w-full h-full flex items-center justify-center p-8 text-center ${
                THEME_BG[currentStory.bgTheme || 'emerald-coral'] || THEME_BG['emerald-coral']
              }`}
            >
              <p className="text-2xl font-bold text-white leading-relaxed [text-wrap:balance]">
                {currentStory.textOverlay}
              </p>
            </div>
          ) : (
            <img
              src={currentStory.mediaUrl}
              alt={currentStory.textOverlay || author.fullName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/80 pointer-events-none" />
        </div>

        {/* Top Progress & Author Bar */}
        <div className="relative z-10 p-4 space-y-3">
          <div className="flex items-center gap-1.5">
            {authorStories.map((s, idx) => (
              <div
                key={s.id}
                className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
              >
                <div
                  className={`h-full bg-white transition-all ${
                    idx <= index ? 'w-full' : 'w-0'
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar src={author.avatarUrl} name={author.fullName} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-white text-sm font-semibold truncate">
                  <span>{author.fullName}</span>
                  <UserBadges
                    isVerified={author.isVerified}
                    isAdmin={author.role === 'admin'}
                    isAssistantAdmin={author.role === 'assistant_admin'}
                  />
                </div>
                <p className="text-[11px] text-zinc-300">
                  {formatRelativeTime(currentStory.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {currentStory.mediaType === 'image' && currentStory.mediaUrl && (
                <button
                  type="button"
                  onClick={() => setZoomedSrc(currentStory.mediaUrl)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-black/50 text-white hover:bg-black/80 flex items-center justify-center transition-colors"
                  title="تكبير الصورة وملء الشاشة"
                  aria-label="تكبير الصورة"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteStory(currentStory.id);
                    if (authorStories.length <= 1) onClose();
                    else setIndex(0);
                  }}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-black/50 text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-colors"
                  aria-label="حذف القصة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] rounded-full bg-black/50 text-white hover:bg-black/80 flex items-center justify-center transition-colors"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Navigation zones */}
        <div className="relative z-10 flex-1 flex items-center justify-between px-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="w-10 h-10 rounded-full bg-black/35 text-white flex items-center justify-center disabled:opacity-0 hover:bg-black/60 transition"
            aria-label="السابق"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (index < authorStories.length - 1) setIndex(index + 1);
              else onClose();
            }}
            className="w-10 h-10 rounded-full bg-black/35 text-white flex items-center justify-center hover:bg-black/60 transition"
            aria-label="التالي"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {/* Bottom overlay & reply */}
        <div className="relative z-10 p-4 space-y-3">
          {currentStory.mediaType !== 'text' && currentStory.textOverlay && (
            <p className="text-center text-sm font-medium text-white bg-black/45 backdrop-blur-sm rounded-xl px-4 py-2">
              {currentStory.textOverlay}
            </p>
          )}

          <div className="flex items-center justify-between text-xs text-zinc-300">
            <span className="flex items-center gap-1.5 tabular-nums">
              <Eye className="w-4 h-4" />
              <span>{currentStory.viewers.length} مشاهدة</span>
            </span>
          </div>

          {author.id !== me.id && (
            <form onSubmit={handleSendReply} className="flex items-center gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`أرسل رداً سريعاً إلى ${author.fullName}...`}
                className="flex-1 h-11 px-4 rounded-full bg-white/15 backdrop-blur-md text-white placeholder:text-zinc-300 text-sm border border-white/25 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                className="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center hover:bg-emerald-700 disabled:opacity-50 shrink-0"
                aria-label="إرسال"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>

      <ImageLightboxModal
        src={zoomedSrc}
        caption={currentStory.textOverlay}
        authorName={author.fullName}
        onClose={() => setZoomedSrc(null)}
      />
    </div>
  );
};
