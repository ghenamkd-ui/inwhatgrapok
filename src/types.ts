export type UserRole = 'admin' | 'assistant_admin' | 'user';

export interface FriendStreak {
  id: string;
  userIds: [string, string];
  count: number;
  lastSnapAtByUser: Record<string, number>;
  lastStreakDay: string | null;
  updatedAt: number;
}

export interface User {
  id: string;
  username: string;
  fullName: string;
  contact?: string;
  bio: string;
  avatarUrl: string;
  role: UserRole;
  isVerified: boolean;
  isSuspended: boolean;
  followers: string[];
  following: string[];
  savedPosts: string[];
  blockedUsers?: string[];
  snapCount?: number;
  createdAt: number;
  isShowcase?: boolean;
}

export interface CommentItem {
  id: string;
  authorId: string;
  text: string;
  createdAt: number;
}

export interface PostItem {
  id: string;
  authorId: string;
  kind: 'post' | 'reel';
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'text-card';
  caption: string;
  location: string;
  bgTheme?: string;
  likes: string[];
  comments: CommentItem[];
  createdAt: number;
}

export interface StoryItem {
  id: string;
  authorId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'text';
  textOverlay?: string;
  bgTheme?: string;
  viewers: string[];
  createdAt: number;
  expiresAt: number;
}

export type ChallengeMediaRequirement = 'any' | 'image' | 'video' | 'text';

export interface ChallengeEntry {
  id: string;
  authorId: string;
  caption: string;
  mediaUrl?: string;
  mediaType: 'text' | 'image' | 'video';
  likes: string[];
  createdAt: number;
}

export interface ChallengeItem {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  prize: string;
  mediaRequirement: ChallengeMediaRequirement;
  status: 'open' | 'completed';
  winnerEntryId?: string;
  winnerUserId?: string;
  winnerNote?: string;
  decidedAt?: number;
  entries: ChallengeEntry[];
  createdAt: number;
}

export type BoardGameKind = 'chess';
export type AnyLeaderboardGameKey = 'chess';
export type GameDifficulty = 'easy' | 'medium' | 'hard';

export interface GameScoreEntry {
  userId: string;
  totalPoints: number;
  totalWins: number;
  chessWins: number;
  winStreak: number;
  updatedAt: number;
}

export type ChessPieceColor = 'w' | 'b';
export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface ChessPiece {
  color: ChessPieceColor;
  type: ChessPieceType;
}

export interface ChessMoveRecord {
  from: number;
  to: number;
  promotion?: 'q' | 'r' | 'b' | 'n';
  notation: string;
  captured?: ChessPieceType;
  color: ChessPieceColor;
}

export interface ChessClientState {
  board: Array<ChessPiece | null>;
  turn: ChessPieceColor;
  castling: { wK: boolean; wQ: boolean; bK: boolean; bQ: boolean };
  enPassant: number | null;
  halfmoveClock: number;
  fullmoveNumber: number;
  inCheck: boolean;
  status: 'playing' | 'checkmate' | 'stalemate' | 'draw' | 'resigned' | 'timeout';
  winner: ChessPieceColor | 'draw' | null;
  lastMove: { from: number; to: number } | null;
  history: ChessMoveRecord[];
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
  whiteTimeSec: number;
  blackTimeSec: number;
  timeControlSec: number;
}

export interface BoardRoomSeat {
  slot: number;
  userId: string | null;
  name: string;
  avatarUrl?: string;
  isBot: boolean;
  team: number;
  connected: boolean;
}

export interface BoardRoomSnapshot {
  id: string;
  code: string;
  hostUserId: string;
  gameKind: BoardGameKind;
  maxPlayers: number;
  fillBots: boolean;
  difficulty: GameDifficulty;
  chessTimeSec: number;
  status: 'lobby' | 'playing' | 'finished';
  winnerLabel: string;
  seats: BoardRoomSeat[];
  voiceUserIds?: string[];
  chess?: ChessClientState;
}

export interface ChessTournamentWinner {
  rank: 1 | 2 | 3;
  userId: string;
  points: number;
  rewardLabel: string;
}

export interface ChessTournament {
  id: string;
  title: string;
  description: string;
  prizeFirst: string;
  prizeSecond: string;
  prizeThird: string;
  status: 'open' | 'completed';
  participantIds: string[];
  scoresByUser: Record<string, number>;
  winners?: ChessTournamentWinner[];
  creatorId: string;
  createdAt: number;
  completedAt?: number;
}

export interface ChessChallengeItem {
  id: string;
  title: string;
  description: string;
  kind: 'open_1v1' | 'ai_skill';
  difficulty: GameDifficulty;
  timeControlSec: number;
  rewardPoints: number;
  rewardSnaps: number;
  creatorId: string;
  acceptedByUserId?: string;
  completedByUserIds: string[];
  roomId?: string;
  roomCode?: string;
  status: 'open' | 'active' | 'completed';
  winnerUserId?: string;
  createdAt: number;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  targetUserId: string;
  kind: 'report' | 'block';
  reason: string;
  contextType: 'user' | 'post' | 'chat';
  contextId?: string;
  conversationId?: string;
  status: 'pending' | 'resolved' | 'dismissed';
  adminAction?: 'suspended' | 'deleted' | 'dismissed' | 'note';
  adminNote?: string;
  createdAt: number;
  resolvedAt?: number;
}

export type OmanNewsCategory =
  | 'all'
  | 'holidays'
  | 'economy'
  | 'social'
  | 'cultural'
  | 'political'
  | 'sports';

export interface OmanNewsItem {
  id: string;
  title: string;
  summary: string;
  category: Exclude<OmanNewsCategory, 'all'>;
  dateLabel: string;
  publishedAt?: number;
  fetchedAt?: number;
  publishedDateText?: string;
  sourceName: string;
  sourceUrl?: string;
}

export interface OmanNewsSource {
  title: string;
  url: string;
}

export interface OmanNewsBulletin {
  id: string;
  authorId: string;
  title: string;
  summary: string;
  category: Exclude<OmanNewsCategory, 'all'>;
  sourceName: string;
  sourceUrl?: string;
  publishedAt?: number;
  fetchedAt?: number;
  publishedDateText?: string;
  createdAt: number;
}

export interface OmanNewsLiveResponse {
  category: OmanNewsCategory;
  briefing: string;
  items: OmanNewsItem[];
  sources: OmanNewsSource[];
  fetchedAt: number;
}

export interface OmanNewsAutoStatus {
  accountUserId: string;
  accountUsername: string;
  accountFullName: string;
  running: boolean;
  lastRunAt: number | null;
  lastSuccessAt: number | null;
  lastPublishedCount: number;
  lastHolidayPublishedCount: number;
  totalAutoPublished: number;
  lastError: string | null;
  intervalMinutes: number;
  channelRef: string;
}

export interface OmanNewsSyncResponse {
  publishedCount: number;
  holidayCount: number;
  newPosts: PostItem[];
  newBulletins: OmanNewsBulletin[];
  status: OmanNewsAutoStatus;
  message: string;
}

export type InnovationField =
  | 'all'
  | 'ai_tech'
  | 'energy'
  | 'medicine'
  | 'space'
  | 'environment'
  | 'engineering'
  | 'other';

export interface ScientificInnovation {
  id: string;
  authorId: string;
  authorName?: string;
  origin: 'ai' | 'user' | 'admin';
  title: string;
  summary: string;
  details: string;
  field: Exclude<InnovationField, 'all'>;
  sourceName: string;
  sourceUrl?: string;
  imageUrl?: string;
  publishedAt: number;
  fetchedAt: number;
  publishedDateText?: string;
  likes: string[];
  createdAt: number;
  updatedAt: number;
}

export interface InnovationsAutoStatus {
  running: boolean;
  lastRunAt: number | null;
  lastSuccessAt: number | null;
  lastAddedCount: number;
  totalAutoSynced: number;
  totalUserIdeas: number;
  totalAdminItems: number;
  lastError: string | null;
  intervalMinutes: number;
}

export interface InnovationsSyncResponse {
  addedCount: number;
  newInnovations: ScientificInnovation[];
  status: InnovationsAutoStatus;
  message: string;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  description?: string;
  avatarUrl: string;
  creatorId: string;
  adminIds: string[];
  memberIds: string[];
  createdAt: number;
  updatedAt: number;
  lastMessagePreview?: string;
  lastMessageAt?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  kind: 'text' | 'image' | 'video' | 'audio' | 'shared_post' | 'call_event';
  text: string;
  mediaUrl?: string;
  sharedPostId?: string;
  readBy: string[];
  createdAt: number;
}

export interface CallRecord {
  id: string;
  conversationId: string;
  callerId: string;
  targetUserIds: string[];
  callType: 'audio' | 'video';
  isGroup: boolean;
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'declined';
  startedAt: number;
  answeredAt?: number;
  endedAt?: number;
  durationSec?: number;
}

export interface AuthStatusResponse {
  adminNeedsClaim: boolean;
  hasEnvPasscode: boolean;
}

export interface AdminOverview {
  stats: {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    totalPosts: number;
    totalReels: number;
    totalStories: number;
    totalGroups: number;
    totalDirectChats: number;
    totalCalls: number;
    activeStreaks?: number;
    pendingReports?: number;
  };
  users: User[];
  conversations: Conversation[];
  streaks: FriendStreak[];
  reports: ModerationReport[];
}

export interface GrapAiMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: number;
}

export interface GrapAiSession {
  id: string;
  userId: string;
  title: string;
  messages: GrapAiMessage[];
  createdAt: number;
  updatedAt: number;
}

