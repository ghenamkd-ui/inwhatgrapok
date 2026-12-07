import React from 'react';
import { Plus } from 'lucide-react';
import type { StoryItem, User } from '../types';
import { Avatar } from './Avatar';

interface StoriesBarProps {
  me: User;
  users: User[];
  stories: StoryItem[];
  onlineUserIds: string[];
  onCreateStory: () => void;
  onOpenStoryGroup: (authorId: string) => void;
}

export const StoriesBar: React.FC<StoriesBarProps> = ({
  me,
  users,
  stories,
  onlineUserIds,
  onCreateStory,
  onOpenStoryGroup,
}) => {
  // Group stories by author
  const authorStoriesMap = new Map<string, StoryItem[]>();
  for (const s of stories) {
    if (!authorStoriesMap.has(s.authorId)) {
      authorStoriesMap.set(s.authorId, []);
    }
    authorStoriesMap.get(s.authorId)!.push(s);
  }

  const myStories = authorStoriesMap.get(me.id) || [];
  const otherAuthorIds = Array.from(authorStoriesMap.keys()).filter((id) => id !== me.id);

  return (
    <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4">
      <div className="flex items-center gap-4 overflow-x-auto no-scrollbar pb-1">
        {/* My Story / Add Story */}
        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <div className="relative">
            <Avatar
              src={me.avatarUrl}
              name={me.fullName}
              size="lg"
              hasStory={myStories.length > 0}
              storySeen={myStories.length > 0 && myStories.every((s) => s.viewers.includes(me.id))}
              onClick={() => {
                if (myStories.length > 0) {
                  onOpenStoryGroup(me.id);
                } else {
                  onCreateStory();
                }
              }}
            />
            <button
              type="button"
              onClick={onCreateStory}
              aria-label="إضافة قصة جديدة"
              className="absolute -bottom-0.5 -left-0.5 w-6 h-6 rounded-full bg-emerald-600 text-white border-2 border-white dark:border-zinc-900 flex items-center justify-center hover:bg-emerald-700 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 max-w-[68px] truncate">
            قصتك
          </span>
        </div>

        {/* Other users' stories */}
        {otherAuthorIds.map((authorId) => {
          const author = users.find((u) => u.id === authorId);
          if (!author) return null;
          const userStories = authorStoriesMap.get(authorId) || [];
          const allSeen = userStories.every((s) => s.viewers.includes(me.id));
          return (
            <button
              key={authorId}
              type="button"
              onClick={() => onOpenStoryGroup(authorId)}
              className="flex flex-col items-center gap-1.5 shrink-0 group"
            >
              <Avatar
                src={author.avatarUrl}
                name={author.fullName}
                size="lg"
                hasStory
                storySeen={allSeen}
                isOnline={onlineUserIds.includes(author.id)}
              />
              <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 max-w-[68px] truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                {author.fullName.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
