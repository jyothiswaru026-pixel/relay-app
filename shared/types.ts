export type MessageStatus = 'sent' | 'delivered' | 'read';
export type ConversationType = 'direct' | 'group';
export type MemberRole = 'admin' | 'member';

export interface PublicUser {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  bio: string;
  isOnline: boolean;
  showOnlineStatus: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface AuthUser extends PublicUser {
  email: string;
  sendOnEnter: boolean;
  readReceipts: boolean;
  soundEnabled: boolean;
}

export interface ConversationMemberInfo {
  userId: string;
  role: MemberRole;
  joinedAt: string;
  lastReadAt: string | null;
  user: PublicUser;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  content: string;
  status: MessageStatus;
  deliveredTo: string[];
  readBy: string[];
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  type: ConversationType;
  name: string;
  photoUrl: string | null;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  members: ConversationMemberInfo[];
  lastMessage: MessageItem | null;
  unreadCount: number;
  otherUser: PublicUser | null;
  myRole: MemberRole;
}

export type WsEvent =
  | { type: 'connected'; userId: string }
  | { type: 'message:new'; conversationId: string; message: MessageItem }
  | {
      type: 'message:status';
      conversationId: string;
      messageIds: string[];
      status: MessageStatus;
      userId: string;
    }
  | { type: 'conversation:updated'; conversationId: string }
  | { type: 'conversation:removed'; conversationId: string }
  | {
      type: 'presence:update';
      userId: string;
      isOnline: boolean;
      lastSeenAt: string;
    }
  | { type: 'user:updated'; user: PublicUser };

export type NavSection = 'chats' | 'groups' | 'contacts' | 'profile' | 'settings';
