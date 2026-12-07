import React, { useState } from 'react';
import { Check, Send, X } from 'lucide-react';
import type { Conversation, PostItem, User } from '../types';
import { apiRequest } from '../utils/api';
import { Avatar } from './Avatar';

interface ShareToChatModalProps {
  me: User;
  users: User[];
  conversations: Conversation[];
  post: PostItem | null;
  onClose: () => void;
  onSent: (conversationId: string) => void;
}

export const ShareToChatModal: React.FC<ShareToChatModalProps> = ({
  me,
  users,
  conversations,
  post,
  onClose,
  onSent,
}) => {
  const [sentTo, setSentTo] = useState<string[]>([]);
  const [sendingId, setSendingId] = useState<string | null>(null);

  if (!post) return null;

  const getConvDisplay = (conv: Conversation) => {
    if (conv.type === 'group') {
      return { name: conv.name, avatar: conv.avatarUrl, isGroup: true };
    }
    const otherId = conv.memberIds.find((id) => id !== me.id) || me.id;
    const other = users.find((u) => u.id === otherId);
    return {
      name: other?.fullName || 'محادثة مباشرة',
      avatar: other?.avatarUrl || '',
      isGroup: false,
    };
  };

  const handleShareToConv = async (convId: string) => {
    setSendingId(convId);
    try {
      await apiRequest(`/api/conversations/${convId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          kind: 'shared_post',
          sharedPostId: post.id,
          text: post.caption.slice(0, 120) || 'مشاركة منشور',
        }),
      });
      setSentTo((prev) => [...prev, convId]);
    } finally {
      setSendingId(null);
    }
  };

  const handleShareDirectUser = async (userId: string) => {
    setSendingId(userId);
    try {
      const { conversation } = await apiRequest<{ conversation: Conversation }>(
        '/api/conversations/direct',
        {
          method: 'POST',
          body: JSON.stringify({ targetUserId: userId }),
        }
      );
      await handleShareToConv(conversation.id);
      onSent(conversation.id);
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
          <h3 className="font-bold text-sm">مشاركة في الدردشة أو القروبات</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-[65vh] overflow-y-auto space-y-4">
          {conversations.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                المحادثات والقروبات الحالية
              </p>
              {conversations.map((conv) => {
                const info = getConvDisplay(conv);
                const isSent = sentTo.includes(conv.id);
                return (
                  <div
                    key={conv.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-zinc-800/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={info.avatar} name={info.name} isGroup={info.isGroup} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{info.name}</p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400">
                          {conv.type === 'group' ? `قروب · ${conv.memberIds.length} عضو` : 'محادثة خاصة'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isSent || sendingId === conv.id}
                      onClick={() => handleShareToConv(conv.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 ${
                        isSent
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {isSent ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                      <span>{isSent ? 'تم الإرسال' : 'إرسال'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
              إرسال مباشر إلى مستخدم
            </p>
            {users
              .filter((u) => u.id !== me.id && !u.isSuspended)
              .map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-zinc-800/60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={u.avatarUrl} name={u.fullName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{u.fullName}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate" dir="ltr">
                        @{u.username}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={sendingId === u.id}
                    onClick={() => handleShareDirectUser(u.id)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-zinc-900 hover:opacity-90 shrink-0"
                  >
                    مشاركة
                  </button>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
