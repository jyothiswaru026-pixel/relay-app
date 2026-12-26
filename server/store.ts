import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuthUser,
  ConversationMemberInfo,
  ConversationSummary,
  ConversationType,
  MemberRole,
  MessageItem,
  MessageStatus,
  PublicUser,
} from '../shared/types.ts';

export interface StoredUser {
  id: string;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  avatarUrl: string | null;
  bio: string;
  showOnlineStatus: boolean;
  sendOnEnter: boolean;
  readReceipts: boolean;
  soundEnabled: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredConversation {
  id: string;
  type: ConversationType;
  name: string;
  photoUrl: string | null;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredMember {
  conversationId: string;
  userId: string;
  role: MemberRole;
  joinedAt: string;
  lastReadAt: string | null;
}

export interface StoredMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  deliveredTo: string[];
  readBy: string[];
  createdAt: string;
}

interface StoreData {
  users: StoredUser[];
  sessions: StoredSession[];
  conversations: StoredConversation[];
  members: StoredMember[];
  messages: StoredMessage[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'orango-store.json');

const EMPTY_STORE: StoreData = {
  users: [],
  sessions: [],
  conversations: [],
  members: [],
  messages: [],
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export class ChatStore {
  private data: StoreData;

  constructor() {
    this.data = this.load();
    this.pruneExpiredSessions();
  }

  private load(): StoreData {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(DATA_FILE)) {
        return structuredClone(EMPTY_STORE);
      }
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
        members: Array.isArray(parsed.members) ? parsed.members : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      };
    } catch (error) {
      console.error('Failed to read store file, starting fresh:', error);
      return structuredClone(EMPTY_STORE);
    }
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tempPath = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tempPath, DATA_FILE);
    } catch (error) {
      console.error('Failed to persist store file:', error);
      throw new Error('Failed to save data. Please try again.');
    }
  }

  private pruneExpiredSessions(): void {
    const now = Date.now();
    const before = this.data.sessions.length;
    this.data.sessions = this.data.sessions.filter(
      (session) => Date.parse(session.expiresAt) > now,
    );
    if (this.data.sessions.length !== before) {
      this.persist();
    }
  }

  public toPublicUser(user: StoredUser, onlineUserIds: Set<string>): PublicUser {
    const visibleOnline = user.showOnlineStatus && onlineUserIds.has(user.id);
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      isOnline: visibleOnline,
      showOnlineStatus: user.showOnlineStatus,
      lastSeenAt: user.lastSeenAt,
      createdAt: user.createdAt,
    };
  }

  public toAuthUser(user: StoredUser, onlineUserIds: Set<string>): AuthUser {
    return {
      ...this.toPublicUser(user, onlineUserIds),
      email: user.email,
      sendOnEnter: user.sendOnEnter,
      readReceipts: user.readReceipts,
      soundEnabled: user.soundEnabled,
    };
  }

  public computeMessageStatus(
    msg: StoredMessage,
    memberIds: string[],
  ): MessageStatus {
    const recipients = memberIds.filter((id) => id !== msg.senderId);
    if (recipients.length === 0) return 'sent';
    const allRead = recipients.every((id) => msg.readBy.includes(id));
    if (allRead) return 'read';
    const anyRead = recipients.some((id) => msg.readBy.includes(id));
    if (anyRead && recipients.length === 1) return 'read';
    const anyDelivered = recipients.some(
      (id) => msg.deliveredTo.includes(id) || msg.readBy.includes(id),
    );
    if (anyDelivered) return 'delivered';
    return 'sent';
  }

  public toMessageItem(msg: StoredMessage, memberIds: string[]): MessageItem {
    const sender = this.data.users.find((u) => u.id === msg.senderId);
    return {
      id: msg.id,
      conversationId: msg.conversationId,
      senderId: msg.senderId,
      senderName: sender?.name ?? 'Deleted user',
      senderAvatarUrl: sender?.avatarUrl ?? null,
      content: msg.content,
      status: this.computeMessageStatus(msg, memberIds),
      deliveredTo: [...msg.deliveredTo],
      readBy: [...msg.readBy],
      createdAt: msg.createdAt,
    };
  }

  private generateUniqueUsername(name: string, email: string): string {
    const baseSource = name.trim() || email.split('@')[0] || 'user';
    const base = baseSource
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 18) || 'user';
    let candidate = base;
    let suffix = 1;
    while (
      this.data.users.some((u) => u.username.toLowerCase() === candidate.toLowerCase())
    ) {
      suffix += 1;
      candidate = `${base}${suffix}`;
    }
    return candidate;
  }

  public createUser(params: {
    name: string;
    email: string;
    password: string;
  }): StoredUser {
    const normalizedEmail = params.email.trim().toLowerCase();
    if (this.data.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('EMAIL_EXISTS');
    }
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: crypto.randomUUID(),
      name: params.name.trim(),
      username: this.generateUniqueUsername(params.name, normalizedEmail),
      email: normalizedEmail,
      passwordHash: hashPassword(params.password),
      avatarUrl: null,
      bio: 'Available on Orango',
      showOnlineStatus: true,
      sendOnEnter: true,
      readReceipts: true,
      soundEnabled: true,
      lastSeenAt: now,
      createdAt: now,
    };
    this.data.users.push(user);
    this.persist();
    return user;
  }

  public findUserByEmail(email: string): StoredUser | undefined {
    const normalizedEmail = email.trim().toLowerCase();
    return this.data.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  }

  public findUserById(userId: string): StoredUser | undefined {
    return this.data.users.find((u) => u.id === userId);
  }

  public createSession(userId: string): { token: string; expiresAt: string } {
    this.pruneExpiredSessions();
    const token = createSessionToken();
    const tokenHash = hashSessionToken(token);
    const now = Date.now();
    const expiresAt = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
    this.data.sessions.push({
      tokenHash,
      userId,
      createdAt: new Date(now).toISOString(),
      expiresAt,
    });
    this.persist();
    return { token, expiresAt };
  }

  public getUserBySessionToken(token: string): StoredUser | null {
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const now = Date.now();
    const session = this.data.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return null;
    if (Date.parse(session.expiresAt) <= now) {
      this.data.sessions = this.data.sessions.filter((s) => s.tokenHash !== tokenHash);
      this.persist();
      return null;
    }
    return this.findUserById(session.userId) ?? null;
  }

  public deleteSession(token: string): void {
    const tokenHash = hashSessionToken(token);
    const before = this.data.sessions.length;
    this.data.sessions = this.data.sessions.filter((s) => s.tokenHash !== tokenHash);
    if (this.data.sessions.length !== before) {
      this.persist();
    }
  }

  public touchLastSeen(userId: string): string {
    const user = this.findUserById(userId);
    const now = new Date().toISOString();
    if (user) {
      user.lastSeenAt = now;
      this.persist();
    }
    return now;
  }

  public updateUserProfile(
    userId: string,
    patch: {
      name?: string;
      username?: string;
      bio?: string;
      avatarUrl?: string | null;
      showOnlineStatus?: boolean;
      sendOnEnter?: boolean;
      readReceipts?: boolean;
      soundEnabled?: boolean;
    },
  ): StoredUser {
    const user = this.findUserById(userId);
    if (!user) throw new Error('NOT_FOUND');

    if (patch.username !== undefined) {
      const cleaned = patch.username
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '');
      if (cleaned.length < 3) {
        throw new Error('USERNAME_INVALID');
      }
      const conflict = this.data.users.find(
        (u) => u.id !== userId && u.username.toLowerCase() === cleaned,
      );
      if (conflict) {
        throw new Error('USERNAME_TAKEN');
      }
      user.username = cleaned;
    }
    if (patch.name !== undefined) user.name = patch.name.trim();
    if (patch.bio !== undefined) user.bio = patch.bio.trim();
    if (patch.avatarUrl !== undefined) user.avatarUrl = patch.avatarUrl;
    if (patch.showOnlineStatus !== undefined)
      user.showOnlineStatus = patch.showOnlineStatus;
    if (patch.sendOnEnter !== undefined) user.sendOnEnter = patch.sendOnEnter;
    if (patch.readReceipts !== undefined) user.readReceipts = patch.readReceipts;
    if (patch.soundEnabled !== undefined) user.soundEnabled = patch.soundEnabled;

    this.persist();
    return user;
  }

  public searchUsers(
    currentUserId: string,
    query: string,
    onlineUserIds: Set<string>,
  ): PublicUser[] {
    const q = query.trim().toLowerCase();
    return this.data.users
      .filter((user) => {
        if (user.id === currentUserId) return false;
        if (!q) return true;
        return (
          user.name.toLowerCase().includes(q) ||
          user.username.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((user) => this.toPublicUser(user, onlineUserIds));
  }

  public isMember(conversationId: string, userId: string): boolean {
    return this.data.members.some(
      (m) => m.conversationId === conversationId && m.userId === userId,
    );
  }

  public getMemberRole(
    conversationId: string,
    userId: string,
  ): MemberRole | null {
    const member = this.data.members.find(
      (m) => m.conversationId === conversationId && m.userId === userId,
    );
    return member?.role ?? null;
  }

  public getMemberIds(conversationId: string): string[] {
    return this.data.members
      .filter((m) => m.conversationId === conversationId)
      .map((m) => m.userId);
  }

  public getConversationById(conversationId: string): StoredConversation | undefined {
    return this.data.conversations.find((c) => c.id === conversationId);
  }

  public getOrCreateDirectConversation(
    userAId: string,
    userBId: string,
  ): { conversation: StoredConversation; created: boolean } {
    if (userAId === userBId) throw new Error('CANNOT_CHAT_SELF');
    const target = this.findUserById(userBId);
    if (!target) throw new Error('USER_NOT_FOUND');

    const existing = this.data.conversations.find((conv) => {
      if (conv.type !== 'direct') return false;
      const memberIds = this.getMemberIds(conv.id);
      return (
        memberIds.length === 2 &&
        memberIds.includes(userAId) &&
        memberIds.includes(userBId)
      );
    });

    if (existing) {
      return { conversation: existing, created: false };
    }

    const now = new Date().toISOString();
    const conversation: StoredConversation = {
      id: crypto.randomUUID(),
      type: 'direct',
      name: '',
      photoUrl: null,
      description: '',
      createdBy: userAId,
      createdAt: now,
      updatedAt: now,
    };
    this.data.conversations.push(conversation);
    this.data.members.push(
      {
        conversationId: conversation.id,
        userId: userAId,
        role: 'member',
        joinedAt: now,
        lastReadAt: now,
      },
      {
        conversationId: conversation.id,
        userId: userBId,
        role: 'member',
        joinedAt: now,
        lastReadAt: null,
      },
    );
    this.persist();
    return { conversation, created: true };
  }

  public createGroupConversation(params: {
    creatorId: string;
    name: string;
    description?: string;
    photoUrl?: string | null;
    memberIds: string[];
  }): StoredConversation {
    const now = new Date().toISOString();
    const uniqueMemberIds = Array.from(
      new Set([params.creatorId, ...params.memberIds]),
    ).filter((id) => Boolean(this.findUserById(id)));

    const conversation: StoredConversation = {
      id: crypto.randomUUID(),
      type: 'group',
      name: params.name.trim(),
      photoUrl: params.photoUrl ?? null,
      description: params.description?.trim() ?? '',
      createdBy: params.creatorId,
      createdAt: now,
      updatedAt: now,
    };
    this.data.conversations.push(conversation);
    for (const userId of uniqueMemberIds) {
      this.data.members.push({
        conversationId: conversation.id,
        userId,
        role: userId === params.creatorId ? 'admin' : 'member',
        joinedAt: now,
        lastReadAt: userId === params.creatorId ? now : null,
      });
    }
    this.persist();
    return conversation;
  }

  public updateGroup(
    conversationId: string,
    patch: { name?: string; description?: string; photoUrl?: string | null },
  ): StoredConversation {
    const conv = this.getConversationById(conversationId);
    if (!conv || conv.type !== 'group') throw new Error('NOT_FOUND');
    if (patch.name !== undefined) conv.name = patch.name.trim();
    if (patch.description !== undefined) conv.description = patch.description.trim();
    if (patch.photoUrl !== undefined) conv.photoUrl = patch.photoUrl;
    conv.updatedAt = new Date().toISOString();
    this.persist();
    return conv;
  }

  public addGroupMembers(conversationId: string, userIds: string[]): string[] {
    const conv = this.getConversationById(conversationId);
    if (!conv || conv.type !== 'group') throw new Error('NOT_FOUND');
    const now = new Date().toISOString();
    const added: string[] = [];
    for (const userId of new Set(userIds)) {
      if (!this.findUserById(userId)) continue;
      if (this.isMember(conversationId, userId)) continue;
      this.data.members.push({
        conversationId,
        userId,
        role: 'member',
        joinedAt: now,
        lastReadAt: null,
      });
      added.push(userId);
    }
    if (added.length > 0) {
      conv.updatedAt = now;
      this.persist();
    }
    return added;
  }

  public removeGroupMember(conversationId: string, targetUserId: string): boolean {
    const conv = this.getConversationById(conversationId);
    if (!conv || conv.type !== 'group') throw new Error('NOT_FOUND');
    const existing = this.data.members.find(
      (m) => m.conversationId === conversationId && m.userId === targetUserId,
    );
    if (!existing) return false;

    this.data.members = this.data.members.filter(
      (m) => !(m.conversationId === conversationId && m.userId === targetUserId),
    );

    const remaining = this.data.members.filter(
      (m) => m.conversationId === conversationId,
    );
    if (remaining.length === 0) {
      this.data.conversations = this.data.conversations.filter(
        (c) => c.id !== conversationId,
      );
      this.data.messages = this.data.messages.filter(
        (m) => m.conversationId !== conversationId,
      );
    } else if (!remaining.some((m) => m.role === 'admin')) {
      remaining[0].role = 'admin';
    }
    conv.updatedAt = new Date().toISOString();
    this.persist();
    return true;
  }

  public setMemberRole(
    conversationId: string,
    targetUserId: string,
    role: MemberRole,
  ): void {
    const member = this.data.members.find(
      (m) => m.conversationId === conversationId && m.userId === targetUserId,
    );
    if (!member) throw new Error('MEMBER_NOT_FOUND');
    if (role === 'member') {
      const admins = this.data.members.filter(
        (m) => m.conversationId === conversationId && m.role === 'admin',
      );
      if (admins.length <= 1 && admins[0]?.userId === targetUserId) {
        throw new Error('LAST_ADMIN');
      }
    }
    member.role = role;
    this.persist();
  }

  public buildConversationSummary(
    conv: StoredConversation,
    viewerUserId: string,
    onlineUserIds: Set<string>,
  ): ConversationSummary {
    const rawMembers = this.data.members.filter((m) => m.conversationId === conv.id);
    const memberIds = rawMembers.map((m) => m.userId);
    const members: ConversationMemberInfo[] = rawMembers
      .map((m) => {
        const user = this.findUserById(m.userId);
        if (!user) return null;
        return {
          userId: m.userId,
          role: m.role,
          joinedAt: m.joinedAt,
          lastReadAt: m.lastReadAt,
          user: this.toPublicUser(user, onlineUserIds),
        };
      })
      .filter((item): item is ConversationMemberInfo => item !== null)
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
        return a.user.name.localeCompare(b.user.name);
      });

    const convMessages = this.data.messages.filter(
      (m) => m.conversationId === conv.id,
    );
    const lastRaw = convMessages[convMessages.length - 1] ?? null;
    const unreadCount = convMessages.filter(
      (m) => m.senderId !== viewerUserId && !m.readBy.includes(viewerUserId),
    ).length;

    const myMembership = rawMembers.find((m) => m.userId === viewerUserId);
    const otherMember =
      conv.type === 'direct'
        ? members.find((m) => m.userId !== viewerUserId)?.user ?? null
        : null;

    return {
      id: conv.id,
      type: conv.type,
      name: conv.type === 'direct' ? otherMember?.name ?? 'Direct Chat' : conv.name,
      photoUrl: conv.type === 'direct' ? otherMember?.avatarUrl ?? null : conv.photoUrl,
      description: conv.description,
      createdBy: conv.createdBy,
      createdAt: conv.createdAt,
      updatedAt: lastRaw?.createdAt ?? conv.updatedAt,
      members,
      lastMessage: lastRaw ? this.toMessageItem(lastRaw, memberIds) : null,
      unreadCount,
      otherUser: otherMember,
      myRole: myMembership?.role ?? 'member',
    };
  }

  public getConversationsForUser(
    userId: string,
    onlineUserIds: Set<string>,
  ): ConversationSummary[] {
    const memberConvIds = new Set(
      this.data.members
        .filter((m) => m.userId === userId)
        .map((m) => m.conversationId),
    );
    return this.data.conversations
      .filter((c) => memberConvIds.has(c.id))
      .map((c) => this.buildConversationSummary(c, userId, onlineUserIds))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  public getMessagesForConversation(conversationId: string): MessageItem[] {
    const memberIds = this.getMemberIds(conversationId);
    return this.data.messages
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((m) => this.toMessageItem(m, memberIds));
  }

  public addMessage(params: {
    conversationId: string;
    senderId: string;
    content: string;
    onlineUserIds: Set<string>;
  }): MessageItem {
    const conv = this.getConversationById(params.conversationId);
    if (!conv) throw new Error('NOT_FOUND');
    const memberIds = this.getMemberIds(params.conversationId);
    if (!memberIds.includes(params.senderId)) throw new Error('FORBIDDEN');

    const now = new Date().toISOString();
    const deliveredTo = memberIds.filter(
      (id) => id !== params.senderId && params.onlineUserIds.has(id),
    );

    const msg: StoredMessage = {
      id: crypto.randomUUID(),
      conversationId: params.conversationId,
      senderId: params.senderId,
      content: params.content.trim(),
      deliveredTo,
      readBy: [],
      createdAt: now,
    };
    this.data.messages.push(msg);
    conv.updatedAt = now;
    this.persist();
    return this.toMessageItem(msg, memberIds);
  }

  public markUndeliveredForUser(userId: string): Array<{
    conversationId: string;
    messageIds: string[];
    memberIds: string[];
  }> {
    const memberConvIds = new Set(
      this.data.members
        .filter((m) => m.userId === userId)
        .map((m) => m.conversationId),
    );
    const updatesByConv = new Map<string, string[]>();
    let changed = false;

    for (const msg of this.data.messages) {
      if (!memberConvIds.has(msg.conversationId)) continue;
      if (msg.senderId === userId) continue;
      if (!msg.deliveredTo.includes(userId)) {
        msg.deliveredTo.push(userId);
        changed = true;
        const list = updatesByConv.get(msg.conversationId) ?? [];
        list.push(msg.id);
        updatesByConv.set(msg.conversationId, list);
      }
    }

    if (changed) {
      this.persist();
    }
    return Array.from(updatesByConv.entries()).map(
      ([conversationId, messageIds]) => ({
        conversationId,
        messageIds,
        memberIds: this.getMemberIds(conversationId),
      }),
    );
  }

  public markConversationRead(
    conversationId: string,
    userId: string,
  ): { messageIds: string[]; status: MessageStatus } {
    const user = this.findUserById(userId);
    const member = this.data.members.find(
      (m) => m.conversationId === conversationId && m.userId === userId,
    );
    if (!member) throw new Error('FORBIDDEN');
    const now = new Date().toISOString();
    member.lastReadAt = now;

    const sendReceipt = user?.readReceipts !== false;
    const messageIds: string[] = [];
    let changed = true;

    for (const msg of this.data.messages) {
      if (msg.conversationId !== conversationId) continue;
      if (msg.senderId === userId) continue;
      if (!msg.deliveredTo.includes(userId)) {
        msg.deliveredTo.push(userId);
      }
      if (sendReceipt && !msg.readBy.includes(userId)) {
        msg.readBy.push(userId);
        messageIds.push(msg.id);
      }
    }

    if (changed) {
      this.persist();
    }
    return { messageIds, status: sendReceipt ? 'read' : 'delivered' };
  }

  public getSharedPeerIds(userId: string): string[] {
    const convIds = new Set(
      this.data.members
        .filter((m) => m.userId === userId)
        .map((m) => m.conversationId),
    );
    const peers = new Set<string>();
    for (const m of this.data.members) {
      if (convIds.has(m.conversationId) && m.userId !== userId) {
        peers.add(m.userId);
      }
    }
    return Array.from(peers);
  }

  public getAllUserIds(): string[] {
    return this.data.users.map((u) => u.id);
  }
}
