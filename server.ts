import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { ChatStore, verifyPassword, type StoredUser } from './server/store.ts';
import type { WsEvent } from './shared/types.ts';

const PORT = Number(process.env.PORT ?? 3000);
const SESSION_COOKIE = 'orango_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const IS_PROD = process.env.NODE_ENV === 'production';

const SAFE_IMAGE_URL_REGEX =
  /^(https?:\/\/[^\s]+|data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+)$/i;

const optionalImageSchema = z
  .string()
  .max(600_000, 'Image is too large (max ~400KB).')
  .refine((val) => SAFE_IMAGE_URL_REGEX.test(val), {
    message: 'Image must be an HTTP(S) URL or a valid PNG/JPEG/WebP/GIF image.',
  })
  .nullable()
  .optional();

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(60),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters.')
    .max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  username: z.string().trim().min(3).max(30).optional(),
  bio: z.string().trim().max(180).optional(),
  avatarUrl: optionalImageSchema,
  showOnlineStatus: z.boolean().optional(),
  sendOnEnter: z.boolean().optional(),
  readReceipts: z.boolean().optional(),
  soundEnabled: z.boolean().optional(),
});

const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Group name must be at least 2 characters.').max(60),
  description: z.string().trim().max(240).optional(),
  photoUrl: optionalImageSchema,
  memberIds: z.array(z.string().uuid()).max(100),
});

const updateGroupSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  photoUrl: optionalImageSchema,
});

const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty.')
    .max(4000, 'Message is too long (max 4000 characters).'),
});

const store = new ChatStore();

// Active WebSocket connections per user ID
const userSockets = new Map<string, Set<WebSocket>>();

function getOnlineUserIds(): Set<string> {
  const set = new Set<string>();
  for (const [userId, sockets] of userSockets.entries()) {
    if (sockets.size > 0) {
      set.add(userId);
    }
  }
  return set;
}

function sendEventToUser(userId: string, event: WsEvent): void {
  const sockets = userSockets.get(userId);
  if (!sockets || sockets.size === 0) return;
  const payload = JSON.stringify(event);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function broadcastToUsers(userIds: string[], event: WsEvent): void {
  const unique = new Set(userIds);
  for (const userId of unique) {
    sendEventToUser(userId, event);
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function extractSessionToken(req: http.IncomingMessage): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE] ?? null;
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0`,
  );
}

function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid input.';
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  sessionToken?: string;
}

function verifyMutationOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'OrangoApp') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
    .toString()
    .split(',')[0]
    .trim();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // Invalid origin falls through to 403
    }
  }
  res.status(403).json({ error: 'Request origin could not be verified.' });
}

function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  const user = store.getUserBySessionToken(token);
  if (!user) {
    clearSessionCookie(res);
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return;
  }
  req.authUser = user;
  req.sessionToken = token;
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', verifyMutationOrigin);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Auth Routes ---
  app.post('/api/auth/signup', (req, res) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    try {
      const user = store.createUser(parsed.data);
      const { token } = store.createSession(user.id);
      setSessionCookie(res, token);
      res.status(201).json({
        user: store.toAuthUser(user, getOnlineUserIds()),
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'EMAIL_EXISTS') {
        res
          .status(409)
          .json({ error: 'An account with this email already exists.' });
        return;
      }
      console.error('Signup failed:', error);
      res.status(500).json({ error: 'Could not create your account. Please try again.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const user = store.findUserByEmail(parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const { token } = store.createSession(user.id);
    setSessionCookie(res, token);
    res.json({
      user: store.toAuthUser(user, getOnlineUserIds()),
    });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    const token = extractSessionToken(req);
    if (token) {
      const user = store.getUserBySessionToken(token);
      store.deleteSession(token);
      if (user) {
        const lastSeenAt = store.touchLastSeen(user.id);
        const sockets = userSockets.get(user.id);
        if (sockets) {
          for (const ws of sockets) {
            ws.close(4000, 'Logged out');
          }
          userSockets.delete(user.id);
        }
        broadcastToUsers(store.getAllUserIds(), {
          type: 'presence:update',
          userId: user.id,
          isOnline: false,
          lastSeenAt,
        });
      }
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    res.json({
      user: store.toAuthUser(user, getOnlineUserIds()),
    });
  });

  // --- Profile & Settings Routes ---
  app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    try {
      const updated = store.updateUserProfile(req.authUser!.id, parsed.data);
      const onlineIds = getOnlineUserIds();
      const publicUser = store.toPublicUser(updated, onlineIds);
      broadcastToUsers(store.getAllUserIds(), {
        type: 'user:updated',
        user: publicUser,
      });
      res.json({ user: store.toAuthUser(updated, onlineIds) });
    } catch (error) {
      if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
        res.status(409).json({ error: 'That username is already taken.' });
        return;
      }
      if (error instanceof Error && error.message === 'USERNAME_INVALID') {
        res
          .status(400)
          .json({ error: 'Username must contain at least 3 letters, numbers, or underscores.' });
        return;
      }
      console.error('Profile update failed:', error);
      res.status(500).json({ error: 'Could not update profile.' });
    }
  });

  // --- Contacts / Users Routes ---
  app.get('/api/users', requireAuth, (req: AuthedRequest, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const users = store.searchUsers(req.authUser!.id, q, getOnlineUserIds());
    res.json({ users });
  });

  app.get('/api/users/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = store.findUserById(req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: store.toPublicUser(user, getOnlineUserIds()) });
  });

  // --- Conversations Routes ---
  app.get('/api/conversations', requireAuth, (req: AuthedRequest, res) => {
    const conversations = store.getConversationsForUser(
      req.authUser!.id,
      getOnlineUserIds(),
    );
    res.json({ conversations });
  });

  app.post('/api/conversations/direct', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({ userId: z.string().uuid() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    try {
      const { conversation, created } = store.getOrCreateDirectConversation(
        req.authUser!.id,
        parsed.data.userId,
      );
      if (created) {
        broadcastToUsers(store.getMemberIds(conversation.id), {
          type: 'conversation:updated',
          conversationId: conversation.id,
        });
      }
      const summary = store.buildConversationSummary(
        conversation,
        req.authUser!.id,
        getOnlineUserIds(),
      );
      res.status(created ? 201 : 200).json({ conversation: summary });
    } catch (error) {
      if (error instanceof Error && error.message === 'CANNOT_CHAT_SELF') {
        res.status(400).json({ error: 'Choose another user to start a chat.' });
        return;
      }
      if (error instanceof Error && error.message === 'USER_NOT_FOUND') {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      console.error('Direct conversation failed:', error);
      res.status(500).json({ error: 'Could not start conversation.' });
    }
  });

  app.post('/api/conversations/group', requireAuth, (req: AuthedRequest, res) => {
    const parsed = createGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    try {
      const conversation = store.createGroupConversation({
        creatorId: req.authUser!.id,
        name: parsed.data.name,
        description: parsed.data.description,
        photoUrl: parsed.data.photoUrl ?? null,
        memberIds: parsed.data.memberIds,
      });
      const memberIds = store.getMemberIds(conversation.id);
      broadcastToUsers(memberIds, {
        type: 'conversation:updated',
        conversationId: conversation.id,
      });
      const summary = store.buildConversationSummary(
        conversation,
        req.authUser!.id,
        getOnlineUserIds(),
      );
      res.status(201).json({ conversation: summary });
    } catch (error) {
      console.error('Group creation failed:', error);
      res.status(500).json({ error: 'Could not create group.' });
    }
  });

  // Participant-only messages access (RLS equivalent)
  app.get(
    '/api/conversations/:id/messages',
    requireAuth,
    (req: AuthedRequest, res) => {
      const conversationId = req.params.id;
      const conv = store.getConversationById(conversationId);
      if (!conv) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      if (!store.isMember(conversationId, req.authUser!.id)) {
        res.status(403).json({ error: 'You do not have access to this conversation.' });
        return;
      }
      const messages = store.getMessagesForConversation(conversationId);
      res.json({ messages });
    },
  );

  app.post(
    '/api/conversations/:id/messages',
    requireAuth,
    (req: AuthedRequest, res) => {
      const conversationId = req.params.id;
      const parsed = sendMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      if (!store.getConversationById(conversationId)) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      if (!store.isMember(conversationId, req.authUser!.id)) {
        res.status(403).json({ error: 'You cannot send messages to this conversation.' });
        return;
      }
      try {
        const message = store.addMessage({
          conversationId,
          senderId: req.authUser!.id,
          content: parsed.data.content,
          onlineUserIds: getOnlineUserIds(),
        });
        const memberIds = store.getMemberIds(conversationId);
        broadcastToUsers(memberIds, {
          type: 'message:new',
          conversationId,
          message,
        });
        res.status(201).json({ message });
      } catch (error) {
        console.error('Send message failed:', error);
        res.status(500).json({ error: 'Failed to send message.' });
      }
    },
  );

  app.post(
    '/api/conversations/:id/read',
    requireAuth,
    (req: AuthedRequest, res) => {
      const conversationId = req.params.id;
      if (!store.isMember(conversationId, req.authUser!.id)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const { messageIds, status } = store.markConversationRead(
        conversationId,
        req.authUser!.id,
      );
      if (messageIds.length > 0) {
        const memberIds = store.getMemberIds(conversationId);
        broadcastToUsers(memberIds, {
          type: 'message:status',
          conversationId,
          messageIds,
          status,
          userId: req.authUser!.id,
        });
      }
      res.json({ ok: true, messageIds });
    },
  );

  // --- Group Management Routes (Admin-enforced) ---
  app.patch('/api/groups/:id', requireAuth, (req: AuthedRequest, res) => {
    const groupId = req.params.id;
    const conv = store.getConversationById(groupId);
    if (!conv || conv.type !== 'group') {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    if (store.getMemberRole(groupId, req.authUser!.id) !== 'admin') {
      res.status(403).json({ error: 'Only group admins can update group details.' });
      return;
    }
    const parsed = updateGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const updated = store.updateGroup(groupId, parsed.data);
    broadcastToUsers(store.getMemberIds(groupId), {
      type: 'conversation:updated',
      conversationId: groupId,
    });
    res.json({
      conversation: store.buildConversationSummary(
        updated,
        req.authUser!.id,
        getOnlineUserIds(),
      ),
    });
  });

  app.post('/api/groups/:id/members', requireAuth, (req: AuthedRequest, res) => {
    const groupId = req.params.id;
    const conv = store.getConversationById(groupId);
    if (!conv || conv.type !== 'group') {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    if (store.getMemberRole(groupId, req.authUser!.id) !== 'admin') {
      res.status(403).json({ error: 'Only group admins can add members.' });
      return;
    }
    const schema = z.object({ userIds: z.array(z.string().uuid()).min(1).max(50) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select at least one valid user to add.' });
      return;
    }
    const added = store.addGroupMembers(groupId, parsed.data.userIds);
    broadcastToUsers(store.getMemberIds(groupId), {
      type: 'conversation:updated',
      conversationId: groupId,
    });
    res.json({
      added,
      conversation: store.buildConversationSummary(
        conv,
        req.authUser!.id,
        getOnlineUserIds(),
      ),
    });
  });

  app.delete(
    '/api/groups/:id/members/:userId',
    requireAuth,
    (req: AuthedRequest, res) => {
      const groupId = req.params.id;
      const targetUserId = req.params.userId;
      const conv = store.getConversationById(groupId);
      if (!conv || conv.type !== 'group') {
        res.status(404).json({ error: 'Group not found.' });
        return;
      }
      const isSelf = targetUserId === req.authUser!.id;
      const myRole = store.getMemberRole(groupId, req.authUser!.id);
      if (!myRole) {
        res.status(403).json({ error: 'You are not a member of this group.' });
        return;
      }
      if (!isSelf && myRole !== 'admin') {
        res.status(403).json({ error: 'Only group admins can remove members.' });
        return;
      }
      const previousMembers = store.getMemberIds(groupId);
      const removed = store.removeGroupMember(groupId, targetUserId);
      if (!removed) {
        res.status(404).json({ error: 'Member not found in this group.' });
        return;
      }
      sendEventToUser(targetUserId, {
        type: 'conversation:removed',
        conversationId: groupId,
      });
      const remainingMembers = previousMembers.filter((id) => id !== targetUserId);
      broadcastToUsers(remainingMembers, {
        type: 'conversation:updated',
        conversationId: groupId,
      });
      res.json({ ok: true });
    },
  );

  app.patch(
    '/api/groups/:id/members/:userId/role',
    requireAuth,
    (req: AuthedRequest, res) => {
      const groupId = req.params.id;
      const targetUserId = req.params.userId;
      const conv = store.getConversationById(groupId);
      if (!conv || conv.type !== 'group') {
        res.status(404).json({ error: 'Group not found.' });
        return;
      }
      if (store.getMemberRole(groupId, req.authUser!.id) !== 'admin') {
        res.status(403).json({ error: 'Only group admins can change member roles.' });
        return;
      }
      const schema = z.object({ role: z.enum(['admin', 'member']) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid role.' });
        return;
      }
      try {
        store.setMemberRole(groupId, targetUserId, parsed.data.role);
        broadcastToUsers(store.getMemberIds(groupId), {
          type: 'conversation:updated',
          conversationId: groupId,
        });
        res.json({ ok: true });
      } catch (error) {
        if (error instanceof Error && error.message === 'LAST_ADMIN') {
          res
            .status(400)
            .json({ error: 'A group must keep at least one admin.' });
          return;
        }
        res.status(404).json({ error: 'Member not found.' });
      }
    },
  );

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  // Frontend middleware / static serving
  const httpServer = http.createServer(app);

  // Real-time WebSocket server attached to port 3000
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url ?? '').split('?')[0];
    if (urlPath !== '/ws') {
      return;
    }
    const token = extractSessionToken(req);
    const user = token ? store.getUserBySessionToken(token) : null;
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, user);
    });
  });

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, user: StoredUser) => {
    const userId = user.id;
    let sockets = userSockets.get(userId);
    const wasOffline = !sockets || sockets.size === 0;
    if (!sockets) {
      sockets = new Set();
      userSockets.set(userId, sockets);
    }
    sockets.add(ws);

    sendEventToUser(userId, { type: 'connected', userId });

    // Mark undelivered messages as delivered now that this user is online
    const deliveredUpdates = store.markUndeliveredForUser(userId);
    for (const update of deliveredUpdates) {
      broadcastToUsers(update.memberIds, {
        type: 'message:status',
        conversationId: update.conversationId,
        messageIds: update.messageIds,
        status: 'delivered',
        userId,
      });
    }

    if (wasOffline) {
      const freshUser = store.findUserById(userId);
      const lastSeenAt = store.touchLastSeen(userId);
      if (freshUser?.showOnlineStatus) {
        broadcastToUsers(store.getAllUserIds(), {
          type: 'presence:update',
          userId,
          isOnline: true,
          lastSeenAt,
        });
      }
    }

    ws.on('pong', () => {
      // Connection is alive
    });

    ws.on('close', () => {
      const current = userSockets.get(userId);
      if (current) {
        current.delete(ws);
        if (current.size === 0) {
          userSockets.delete(userId);
          const lastSeenAt = store.touchLastSeen(userId);
          broadcastToUsers(store.getAllUserIds(), {
            type: 'presence:update',
            userId,
            isOnline: false,
            lastSeenAt,
          });
        }
      }
    });
  });

  // Periodic WebSocket heartbeat
  const heartbeat = setInterval(() => {
    for (const sockets of userSockets.values()) {
      for (const ws of sockets) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      }
    }
  }, 30_000);

  httpServer.on('close', () => clearInterval(heartbeat));

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Orango server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Server failed to start:', error);
  process.exit(1);
});
