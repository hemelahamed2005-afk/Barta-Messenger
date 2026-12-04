import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

type VisibilityLevel = 'everyone' | 'contacts' | 'nobody';

interface PrivacySettings {
  lastSeen: VisibilityLevel;
  profilePhoto: VisibilityLevel;
  readReceipts: boolean;
}

interface LinkedDevice {
  deviceId: string;
  label: string;
  linkedAt: number;
  lastActive: number;
}

interface UserRecord {
  id: string;
  handle: string;
  displayName: string;
  publicKeyJwk: JsonWebKey;
  identityFingerprint: string;
  avatarColor: string;
  bio: string;
  privacy: PrivacySettings;
  linkedDevices: LinkedDevice[];
  createdAt: number;
  lastSeen: number;
}

interface WrappedRoomKey {
  wrappedKeyB64: string;
  ivB64: string;
  senderPubKeyJwk: JsonWebKey;
}

interface RoomRecord {
  id: string;
  type: 'dm' | 'group' | 'self' | 'broadcast';
  name: string;
  description: string;
  avatarColor: string;
  memberIds: string[];
  adminIds: string[];
  adminOnlyMessaging: boolean;
  pinnedMessageId: string | null;
  disappearingSeconds: number;
  wrappedKeys: Record<string, WrappedRoomKey>;
  inviteCode: string;
  createdAt: number;
}

interface EncryptedMessageRecord {
  id: string;
  roomId: string;
  senderId: string;
  senderPubKeyJwk: JsonWebKey;
  ciphertextB64: string;
  ivB64: string;
  keyScheme: 'ecdh-dm' | 'room-aes' | 'self';
  createdAt: number;
  expiresAt: number | null;
  ttlSeconds: number | null;
  viewOnce: boolean;
  viewedBy: string[];
  reactions: Record<string, string[]>;
  editedAt: number | null;
  deletedForEveryone: boolean;
  readBy: string[];
}

interface StatusRecord {
  id: string;
  userId: string;
  kind: 'text' | 'image' | 'video';
  text: string;
  bgColor: string;
  mediaUrl?: string;
  createdAt: number;
  expiresAt: number;
  viewedBy: string[];
}

interface CallLogRecord {
  id: string;
  roomId: string;
  callerId: string;
  videoEnabled: boolean;
  participantIds: string[];
  startedAt: number;
  endedAt: number | null;
}

interface StoreData {
  users: Record<string, UserRecord>;
  rooms: Record<string, RoomRecord>;
  messages: Record<string, EncryptedMessageRecord[]>;
  statuses: StatusRecord[];
  callLogs: CallLogRecord[];
}

interface CallParticipant {
  userId: string;
  audioMuted: boolean;
  videoMuted: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  joinedAt: number;
}

const EDIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_CALL_PARTICIPANTS = 8;
const MAX_COMPANION_DEVICES = 4;

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'sable-store.json');

function defaultPrivacy(): PrivacySettings {
  return {
    lastSeen: 'everyone',
    profilePhoto: 'everyone',
    readReceipts: true,
  };
}

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      const users = parsed.users || {};
      for (const u of Object.values(users)) {
        if (!u.privacy) u.privacy = defaultPrivacy();
        if (!u.linkedDevices) u.linkedDevices = [];
      }
      const rooms = parsed.rooms || {};
      for (const r of Object.values(rooms)) {
        if (typeof r.adminOnlyMessaging !== 'boolean') r.adminOnlyMessaging = false;
        if (typeof r.pinnedMessageId === 'undefined') r.pinnedMessageId = null;
      }
      return {
        users,
        rooms,
        messages: parsed.messages || {},
        statuses: parsed.statuses || [],
        callLogs: parsed.callLogs || [],
      };
    }
  } catch (err) {
    console.error('Failed to load store, starting fresh:', err);
  }
  return { users: {}, rooms: {}, messages: {}, statuses: [], callLogs: [] };
}

const store: StoreData = loadStore();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
      fs.renameSync(tmpPath, STORE_PATH);
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }, 150);
}

function purgeExpiredItems(): {
  expiredByRoom: Array<{ roomId: string; messageIds: string[] }>;
  expiredStatusIds: string[];
} {
  const now = Date.now();
  const expiredByRoom: Array<{ roomId: string; messageIds: string[] }> = [];
  for (const [roomId, msgs] of Object.entries(store.messages)) {
    const expiredIds: string[] = [];
    const kept: EncryptedMessageRecord[] = [];
    for (const msg of msgs) {
      if (msg.expiresAt !== null && msg.expiresAt <= now) {
        expiredIds.push(msg.id);
      } else {
        kept.push(msg);
      }
    }
    if (expiredIds.length > 0) {
      store.messages[roomId] = kept;
      expiredByRoom.push({ roomId, messageIds: expiredIds });
    }
  }

  const expiredStatusIds: string[] = [];
  store.statuses = store.statuses.filter((s) => {
    if (s.expiresAt <= now) {
      expiredStatusIds.push(s.id);
      return false;
    }
    return true;
  });

  if (expiredByRoom.length > 0 || expiredStatusIds.length > 0) {
    scheduleSave();
  }
  return { expiredByRoom, expiredStatusIds };
}

purgeExpiredItems();

const userSockets = new Map<string, Set<WebSocket>>();
const socketDeviceMap = new Map<WebSocket, { userId: string; deviceId?: string }>();
const activeCalls = new Map<string, Map<string, CallParticipant>>();
const activeCallLogIds = new Map<string, string>();
const pendingLinkSessions = new Map<
  string,
  { userId: string; createdAt: number; companionSocket?: WebSocket }
>();

function sendToSocket(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function sendToUser(userId: string, payload: unknown) {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const ws of sockets) {
    sendToSocket(ws, payload);
  }
}

function broadcastToRoom(roomId: string, payload: unknown, excludeUserId?: string) {
  const room = store.rooms[roomId];
  if (!room) return;
  for (const memberId of room.memberIds) {
    if (excludeUserId && memberId === excludeUserId) continue;
    sendToUser(memberId, payload);
  }
}

function broadcastToAll(payload: unknown) {
  for (const sockets of userSockets.values()) {
    for (const ws of sockets) {
      sendToSocket(ws, payload);
    }
  }
}

function getOnlineUserIds(): string[] {
  const online: string[] = [];
  for (const [uid, sockets] of userSockets.entries()) {
    if (sockets.size > 0) {
      const user = store.users[uid];
      if (!user || user.privacy?.lastSeen !== 'nobody') {
        online.push(uid);
      }
    }
  }
  return online;
}

function sanitizeUserForViewer(u: UserRecord, viewerId: string): UserRecord {
  if (u.id === viewerId) return u;
  const copy = { ...u };
  if (u.privacy?.lastSeen === 'nobody') {
    copy.lastSeen = 0;
  }
  if (u.privacy?.profilePhoto === 'nobody') {
    copy.bio = 'Private profile';
  }
  return copy;
}

function getCallSummariesForUser(userId: string): Record<string, CallParticipant[]> {
  const result: Record<string, CallParticipant[]> = {};
  for (const [roomId, participants] of activeCalls.entries()) {
    const room = store.rooms[roomId];
    if (room && room.memberIds.includes(userId) && participants.size > 0) {
      result[roomId] = Array.from(participants.values());
    }
  }
  return result;
}

function getUserStateSnapshot(userId: string) {
  const rooms = Object.values(store.rooms).filter((r) => r.memberIds.includes(userId));
  const messagesByRoom: Record<string, EncryptedMessageRecord[]> = {};
  const now = Date.now();

  for (const room of rooms) {
    const msgs = store.messages[room.id] || [];
    messagesByRoom[room.id] = msgs.filter((m) => m.expiresAt === null || m.expiresAt > now);
  }

  const sanitizedUsers = Object.values(store.users).map((u) => sanitizeUserForViewer(u, userId));
  const activeStatuses = store.statuses.filter((s) => s.expiresAt > now);
  const myRoomIds = new Set(rooms.map((r) => r.id));
  const myCallLogs = store.callLogs
    .filter((c) => myRoomIds.has(c.roomId) || c.participantIds.includes(userId))
    .slice(-40)
    .reverse();

  return {
    users: sanitizedUsers,
    onlineUserIds: getOnlineUserIds(),
    rooms,
    messagesByRoom,
    statuses: activeStatuses,
    callLogs: myCallLogs,
    activeCalls: getCallSummariesForUser(userId),
  };
}

function ensureSelfRoom(user: UserRecord) {
  const selfRoomId = `self_${user.id}`;
  if (!store.rooms[selfRoomId]) {
    store.rooms[selfRoomId] = {
      id: selfRoomId,
      type: 'self',
      name: 'Encrypted Notes',
      description: 'Personal end-to-end encrypted vault synced across your devices.',
      avatarColor: '#00A884',
      memberIds: [user.id],
      adminIds: [user.id],
      adminOnlyMessaging: false,
      pinnedMessageId: null,
      disappearingSeconds: 0,
      wrappedKeys: {},
      inviteCode: '',
      createdAt: Date.now(),
    };
    store.messages[selfRoomId] = [];
    scheduleSave();
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, users: Object.keys(store.users).length });
  });

  // Meta AI Assistant backed by Gemini API (@google/genai)
  app.post('/api/ai/chat', async (req, res) => {
    if (!aiClient) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable AI replies.',
      });
      return;
    }

    const { prompt, history } = req.body as {
      prompt?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    };

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    try {
      const formattedHistory = Array.isArray(history)
        ? history.slice(-10).map((item) => ({
            role: item.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: String(item.text || '') }],
          }))
        : [];

      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          ...formattedHistory,
          { role: 'user', parts: [{ text: prompt.trim() }] },
        ],
        config: {
          systemInstruction:
            'You are Meta AI inside an encrypted messaging workspace. Be crisp, helpful, conversational, and concise. Format lists cleanly without clutter.',
        },
      });

      res.json({ text: response.text || 'I could not generate a response.' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI generation failed.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/invite/:code', (req, res) => {
    const code = req.params.code;
    const room = Object.values(store.rooms).find((r) => r.inviteCode === code);
    if (!room) {
      res.status(404).json({ error: 'Invite link expired or invalid' });
      return;
    }
    res.json({
      id: room.id,
      name: room.name,
      description: room.description,
      memberCount: room.memberIds.length,
      avatarColor: room.avatarColor,
    });
  });

  app.get('/api/users/by-handle/:handle', (req, res) => {
    const clean = req.params.handle.toLowerCase().replace(/^@/, '');
    const user = Object.values(store.users).find((u) => u.handle.toLowerCase() === clean);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(user);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', (ws) => {
    let currentUserId: string | null = null;

    ws.on('message', (raw) => {
      let msg: { type: string; [key: string]: unknown };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      // Unauthenticated Companion Device Linking Claim
      if (msg.type === 'device:claim-link') {
        const code = String(msg.code || '').trim();
        const deviceId = String(msg.deviceId || crypto.randomUUID());
        const deviceLabel = String(msg.deviceLabel || 'Companion Browser').slice(0, 48);
        const session = pendingLinkSessions.get(code);

        if (!session || Date.now() - session.createdAt > 5 * 60 * 1000) {
          sendToSocket(ws, { type: 'device:link-error', message: 'Linking code is invalid or expired.' });
          return;
        }
        const user = store.users[session.userId];
        if (!user) {
          sendToSocket(ws, { type: 'device:link-error', message: 'Primary account no longer exists.' });
          return;
        }
        if (user.linkedDevices.length >= MAX_COMPANION_DEVICES) {
          sendToSocket(ws, {
            type: 'device:link-error',
            message: `Maximum of ${MAX_COMPANION_DEVICES} companion devices already linked.`,
          });
          return;
        }

        session.companionSocket = ws;
        sendToUser(session.userId, {
          type: 'device:link-request',
          code,
          deviceId,
          deviceLabel,
        });
        return;
      }

      if (msg.type === 'auth:hello') {
        const payload = msg as unknown as {
          type: string;
          userId: string;
          handle: string;
          displayName: string;
          publicKeyJwk: JsonWebKey;
          identityFingerprint: string;
          avatarColor: string;
          bio?: string;
          deviceId?: string;
          deviceLabel?: string;
          isCompanion?: boolean;
        };
        if (!payload.userId || !payload.handle || !payload.publicKeyJwk) return;

        const existing = store.users[payload.userId];

        // If this is a companion device connecting, verify it hasn't been remotely unlinked
        if (payload.isCompanion && payload.deviceId && existing) {
          const foundDevice = existing.linkedDevices.find((d) => d.deviceId === payload.deviceId);
          if (!foundDevice) {
            sendToSocket(ws, { type: 'device:revoked' });
            return;
          }
          foundDevice.lastActive = Date.now();
        }

        currentUserId = payload.userId;
        socketDeviceMap.set(ws, { userId: payload.userId, deviceId: payload.deviceId });

        const userRecord: UserRecord = {
          id: payload.userId,
          handle: payload.handle.toLowerCase().replace(/[^a-z0-9_.-]/g, ''),
          displayName: payload.displayName.trim() || payload.handle,
          publicKeyJwk: payload.publicKeyJwk,
          identityFingerprint: payload.identityFingerprint,
          avatarColor: payload.avatarColor || '#00A884',
          bio: payload.bio ?? existing?.bio ?? 'Hey there! I am using WhatsApp Lite.',
          privacy: existing?.privacy || defaultPrivacy(),
          linkedDevices: existing?.linkedDevices || [],
          createdAt: existing?.createdAt || Date.now(),
          lastSeen: Date.now(),
        };
        store.users[payload.userId] = userRecord;
        ensureSelfRoom(userRecord);
        scheduleSave();

        if (!userSockets.has(payload.userId)) {
          userSockets.set(payload.userId, new Set());
        }
        userSockets.get(payload.userId)!.add(ws);

        sendToSocket(ws, {
          type: 'sync:state',
          ...getUserStateSnapshot(payload.userId),
        });

        broadcastToAll({
          type: 'presence:update',
          user: userRecord,
          onlineUserIds: getOnlineUserIds(),
        });
        return;
      }

      if (!currentUserId) return;
      const uid = currentUserId;

      if (msg.type === 'device:create-link') {
        const user = store.users[uid];
        if (!user) return;
        if (user.linkedDevices.length >= MAX_COMPANION_DEVICES) {
          sendToSocket(ws, {
            type: 'error:toast',
            message: `You can link up to ${MAX_COMPANION_DEVICES} companion devices.`,
          });
          return;
        }
        const code = String(Math.floor(100000 + Math.random() * 900000));
        pendingLinkSessions.set(code, { userId: uid, createdAt: Date.now() });
        sendToSocket(ws, {
          type: 'device:link-created',
          code,
          expiresAt: Date.now() + 5 * 60 * 1000,
        });
        return;
      }

      if (msg.type === 'device:transfer-bundle') {
        const code = String(msg.code || '');
        const deviceId = String(msg.deviceId || '');
        const deviceLabel = String(msg.deviceLabel || 'Companion Device');
        const session = pendingLinkSessions.get(code);
        const user = store.users[uid];
        if (!session || session.userId !== uid || !session.companionSocket || !user) return;

        if (!user.linkedDevices.some((d) => d.deviceId === deviceId)) {
          user.linkedDevices.push({
            deviceId,
            label: deviceLabel,
            linkedAt: Date.now(),
            lastActive: Date.now(),
          });
          scheduleSave();
        }

        sendToSocket(session.companionSocket, {
          type: 'device:bundle-received',
          encryptedBundleB64: msg.encryptedBundleB64,
          ivB64: msg.ivB64,
          saltB64: msg.saltB64,
          deviceId,
        });
        pendingLinkSessions.delete(code);

        sendToUser(uid, {
          type: 'presence:update',
          user,
          onlineUserIds: getOnlineUserIds(),
        });
        return;
      }

      if (msg.type === 'device:unlink') {
        const targetDeviceId = String(msg.deviceId || '');
        const user = store.users[uid];
        if (!user) return;
        user.linkedDevices = user.linkedDevices.filter((d) => d.deviceId !== targetDeviceId);
        scheduleSave();

        const sockets = userSockets.get(uid);
        if (sockets) {
          for (const s of sockets) {
            const meta = socketDeviceMap.get(s);
            if (meta?.deviceId === targetDeviceId) {
              sendToSocket(s, { type: 'device:revoked' });
            }
          }
        }
        sendToUser(uid, {
          type: 'presence:update',
          user,
          onlineUserIds: getOnlineUserIds(),
        });
        return;
      }

      if (msg.type === 'user:update-profile') {
        const user = store.users[uid];
        if (!user) return;
        if (typeof msg.displayName === 'string' && msg.displayName.trim()) {
          user.displayName = msg.displayName.trim().slice(0, 48);
        }
        if (typeof msg.bio === 'string') {
          user.bio = msg.bio.trim().slice(0, 120);
        }
        if (msg.privacy && typeof msg.privacy === 'object') {
          const p = msg.privacy as Partial<PrivacySettings>;
          user.privacy = {
            lastSeen: p.lastSeen || user.privacy.lastSeen,
            profilePhoto: p.profilePhoto || user.privacy.profilePhoto,
            readReceipts: typeof p.readReceipts === 'boolean' ? p.readReceipts : user.privacy.readReceipts,
          };
        }
        scheduleSave();
        broadcastToAll({
          type: 'presence:update',
          user,
          onlineUserIds: getOnlineUserIds(),
        });
        return;
      }

      if (msg.type === 'room:create-dm') {
        const targetUserId = String(msg.targetUserId || '');
        const target = store.users[targetUserId];
        if (!target || targetUserId === uid) return;

        const existing = Object.values(store.rooms).find(
          (r) =>
            r.type === 'dm' &&
            r.memberIds.length === 2 &&
            r.memberIds.includes(uid) &&
            r.memberIds.includes(targetUserId)
        );
        if (existing) {
          sendToSocket(ws, {
            type: 'room:upserted',
            room: existing,
            messages: store.messages[existing.id] || [],
            selectRoom: true,
          });
          return;
        }

        const room: RoomRecord = {
          id: `dm_${crypto.randomUUID()}`,
          type: 'dm',
          name: target.displayName,
          description: '',
          avatarColor: target.avatarColor,
          memberIds: [uid, targetUserId],
          adminIds: [uid, targetUserId],
          adminOnlyMessaging: false,
          pinnedMessageId: null,
          disappearingSeconds: 0,
          wrappedKeys: {},
          inviteCode: '',
          createdAt: Date.now(),
        };
        store.rooms[room.id] = room;
        store.messages[room.id] = [];
        scheduleSave();

        sendToSocket(ws, { type: 'room:upserted', room, messages: [], selectRoom: true });
        sendToUser(targetUserId, { type: 'room:upserted', room, messages: [] });
        return;
      }

      if (msg.type === 'room:create-dm-by-handle') {
        const clean = String(msg.handle || '').toLowerCase().replace(/^@/, '').trim();
        const target = Object.values(store.users).find((u) => u.handle.toLowerCase() === clean);
        if (!target) {
          sendToSocket(ws, { type: 'error:toast', message: `No user found with handle @${clean}` });
          return;
        }
        if (target.id === uid) {
          sendToSocket(ws, { type: 'room:upserted', room: store.rooms[`self_${uid}`], messages: store.messages[`self_${uid}`] || [], selectRoom: true });
          return;
        }
        const existing = Object.values(store.rooms).find(
          (r) => r.type === 'dm' && r.memberIds.includes(uid) && r.memberIds.includes(target.id)
        );
        if (existing) {
          sendToSocket(ws, { type: 'room:upserted', room: existing, messages: store.messages[existing.id] || [], selectRoom: true });
          return;
        }
        const room: RoomRecord = {
          id: `dm_${crypto.randomUUID()}`,
          type: 'dm',
          name: target.displayName,
          description: '',
          avatarColor: target.avatarColor,
          memberIds: [uid, target.id],
          adminIds: [uid, target.id],
          adminOnlyMessaging: false,
          pinnedMessageId: null,
          disappearingSeconds: 0,
          wrappedKeys: {},
          inviteCode: '',
          createdAt: Date.now(),
        };
        store.rooms[room.id] = room;
        store.messages[room.id] = [];
        scheduleSave();
        sendToSocket(ws, { type: 'room:upserted', room, messages: [], selectRoom: true });
        sendToUser(target.id, { type: 'room:upserted', room, messages: [] });
        return;
      }

      if (msg.type === 'room:create-group') {
        const name = String(msg.name || '').trim().slice(0, 60);
        const description = String(msg.description || '').trim().slice(0, 140);
        const rawMembers = Array.isArray(msg.memberIds) ? msg.memberIds.map(String) : [];
        const memberIds = Array.from(new Set([uid, ...rawMembers])).filter((id) => Boolean(store.users[id]));
        const disappearingSeconds = typeof msg.disappearingSeconds === 'number' ? msg.disappearingSeconds : 0;
        const wrappedKeys = (msg.wrappedKeys && typeof msg.wrappedKeys === 'object'
          ? msg.wrappedKeys
          : {}) as Record<string, WrappedRoomKey>;
        const isBroadcast = msg.roomType === 'broadcast';

        if (!name) return;

        const palette = ['#00A884', '#0284C7', '#D97706', '#7C3AED', '#DB2777', '#0F766E'];
        const room: RoomRecord = {
          id: `${isBroadcast ? 'bc' : 'grp'}_${crypto.randomUUID()}`,
          type: isBroadcast ? 'broadcast' : 'group',
          name,
          description:
            description ||
            (isBroadcast ? 'Encrypted 1-to-many broadcast list' : 'End-to-end encrypted group chat'),
          avatarColor: palette[Math.floor(Math.random() * palette.length)],
          memberIds,
          adminIds: [uid],
          adminOnlyMessaging: false,
          pinnedMessageId: null,
          disappearingSeconds,
          wrappedKeys,
          inviteCode: isBroadcast ? '' : crypto.randomBytes(4).toString('hex'),
          createdAt: Date.now(),
        };
        store.rooms[room.id] = room;
        store.messages[room.id] = [];
        scheduleSave();

        if (isBroadcast) {
          sendToSocket(ws, { type: 'room:upserted', room, messages: [], selectRoom: true });
        } else {
          for (const memberId of room.memberIds) {
            sendToUser(memberId, {
              type: 'room:upserted',
              room,
              messages: [],
              selectRoom: memberId === uid,
            });
          }
        }
        return;
      }

      if (msg.type === 'group:update-settings') {
        const roomId = String(msg.roomId || '');
        const room = store.rooms[roomId];
        if (!room || room.type !== 'group' || !room.adminIds.includes(uid)) return;
        if (typeof msg.adminOnlyMessaging === 'boolean') {
          room.adminOnlyMessaging = msg.adminOnlyMessaging;
        }
        if (typeof msg.name === 'string' && msg.name.trim()) {
          room.name = msg.name.trim().slice(0, 60);
        }
        if (typeof msg.description === 'string') {
          room.description = msg.description.trim().slice(0, 140);
        }
        scheduleSave();
        broadcastToRoom(roomId, {
          type: 'room:upserted',
          room,
          messages: store.messages[roomId] || [],
        });
        return;
      }

      if (msg.type === 'group:toggle-admin') {
        const roomId = String(msg.roomId || '');
        const targetUserId = String(msg.targetUserId || '');
        const room = store.rooms[roomId];
        if (!room || room.type !== 'group' || !room.adminIds.includes(uid)) return;
        if (!room.memberIds.includes(targetUserId) || targetUserId === uid) return;

        if (room.adminIds.includes(targetUserId)) {
          room.adminIds = room.adminIds.filter((id) => id !== targetUserId);
        } else {
          room.adminIds.push(targetUserId);
        }
        scheduleSave();
        broadcastToRoom(roomId, {
          type: 'room:upserted',
          room,
          messages: store.messages[roomId] || [],
        });
        return;
      }

      if (msg.type === 'group:remove-member') {
        const roomId = String(msg.roomId || '');
        const targetUserId = String(msg.targetUserId || '');
        const room = store.rooms[roomId];
        if (!room || room.type !== 'group' || !room.adminIds.includes(uid)) return;
        if (targetUserId === uid) return;

        room.memberIds = room.memberIds.filter((id) => id !== targetUserId);
        room.adminIds = room.adminIds.filter((id) => id !== targetUserId);
        delete room.wrappedKeys[targetUserId];
        scheduleSave();

        sendToUser(targetUserId, { type: 'room:removed', roomId });
        broadcastToRoom(roomId, {
          type: 'room:upserted',
          room,
          messages: store.messages[roomId] || [],
        });
        return;
      }

      if (msg.type === 'room:join-invite') {
        const inviteCode = String(msg.inviteCode || '').trim();
        const room = Object.values(store.rooms).find((r) => r.inviteCode === inviteCode);
        if (!room) {
          sendToSocket(ws, { type: 'error:toast', message: 'Invite code is invalid or expired.' });
          return;
        }
        if (!room.memberIds.includes(uid)) {
          room.memberIds.push(uid);
          scheduleSave();
        }
        const msgs = store.messages[room.id] || [];
        broadcastToRoom(room.id, { type: 'room:upserted', room, messages: msgs });
        if (!room.wrappedKeys[uid]) {
          broadcastToRoom(
            room.id,
            { type: 'room:key-needed', roomId: room.id, targetUserId: uid },
            uid
          );
        }
        return;
      }

      if (msg.type === 'room:grant-key') {
        const roomId = String(msg.roomId || '');
        const targetUserId = String(msg.targetUserId || '');
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid) || !room.memberIds.includes(targetUserId)) return;
        const wrappedKey = msg.wrappedKey as WrappedRoomKey;
        if (!wrappedKey?.wrappedKeyB64 || !wrappedKey?.ivB64) return;
        room.wrappedKeys[targetUserId] = wrappedKey;
        scheduleSave();
        sendToUser(targetUserId, {
          type: 'room:upserted',
          room,
          messages: store.messages[room.id] || [],
        });
        return;
      }

      if (msg.type === 'room:set-timer') {
        const roomId = String(msg.roomId || '');
        const seconds = Number(msg.disappearingSeconds) || 0;
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid)) return;
        room.disappearingSeconds = Math.max(0, seconds);
        scheduleSave();
        broadcastToRoom(roomId, {
          type: 'room:timer-updated',
          roomId,
          disappearingSeconds: room.disappearingSeconds,
          updatedBy: uid,
        });
        return;
      }

      if (msg.type === 'message:pin') {
        const roomId = String(msg.roomId || '');
        const messageId = msg.messageId ? String(msg.messageId) : null;
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid)) return;
        room.pinnedMessageId = room.pinnedMessageId === messageId ? null : messageId;
        scheduleSave();
        broadcastToRoom(roomId, {
          type: 'room:upserted',
          room,
          messages: store.messages[roomId] || [],
        });
        return;
      }

      if (msg.type === 'message:send') {
        const roomId = String(msg.roomId || '');
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid)) return;

        if (room.type === 'group' && room.adminOnlyMessaging && !room.adminIds.includes(uid)) {
          sendToSocket(ws, {
            type: 'error:toast',
            message: 'Only group admins can send messages in this chat.',
          });
          return;
        }

        const id = String(msg.id || crypto.randomUUID());
        const existingMsgs = store.messages[roomId] || [];
        if (existingMsgs.some((m) => m.id === id)) return;

        const ttlSeconds =
          typeof msg.ttlSeconds === 'number' && msg.ttlSeconds > 0
            ? msg.ttlSeconds
            : room.disappearingSeconds > 0
              ? room.disappearingSeconds
              : null;

        const now = Date.now();
        const record: EncryptedMessageRecord = {
          id,
          roomId,
          senderId: uid,
          senderPubKeyJwk: msg.senderPubKeyJwk as JsonWebKey,
          ciphertextB64: String(msg.ciphertextB64 || ''),
          ivB64: String(msg.ivB64 || ''),
          keyScheme: (msg.keyScheme as EncryptedMessageRecord['keyScheme']) || 'ecdh-dm',
          createdAt: now,
          ttlSeconds,
          expiresAt: ttlSeconds ? now + ttlSeconds * 1000 : null,
          viewOnce: Boolean(msg.viewOnce),
          viewedBy: [],
          reactions: {},
          editedAt: null,
          deletedForEveryone: false,
          readBy: [uid],
        };

        if (!store.messages[roomId]) store.messages[roomId] = [];
        store.messages[roomId].push(record);
        scheduleSave();

        if (room.type === 'broadcast') {
          sendToUser(uid, { type: 'message:new', message: record });
        } else {
          broadcastToRoom(roomId, { type: 'message:new', message: record });
        }
        return;
      }

      if (msg.type === 'message:react') {
        const roomId = String(msg.roomId || '');
        const messageId = String(msg.messageId || '');
        const emoji = String(msg.emoji || '');
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid) || !emoji) return;
        const target = (store.messages[roomId] || []).find((m) => m.id === messageId);
        if (!target || target.deletedForEveryone) return;

        const list = target.reactions[emoji] || [];
        if (list.includes(uid)) {
          const filtered = list.filter((x) => x !== uid);
          if (filtered.length === 0) delete target.reactions[emoji];
          else target.reactions[emoji] = filtered;
        } else {
          target.reactions[emoji] = [...list, uid];
        }
        scheduleSave();
        broadcastToRoom(roomId, { type: 'message:updated', message: target });
        return;
      }

      if (msg.type === 'message:edit') {
        const roomId = String(msg.roomId || '');
        const messageId = String(msg.messageId || '');
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid)) return;
        const target = (store.messages[roomId] || []).find((m) => m.id === messageId);
        if (!target || target.senderId !== uid || target.deletedForEveryone) return;

        if (Date.now() - target.createdAt > EDIT_WINDOW_MS) {
          sendToSocket(ws, {
            type: 'error:toast',
            message: 'Messages can only be edited within 15 minutes of sending.',
          });
          return;
        }

        target.ciphertextB64 = String(msg.ciphertextB64 || '');
        target.ivB64 = String(msg.ivB64 || '');
        target.editedAt = Date.now();
        scheduleSave();
        broadcastToRoom(roomId, { type: 'message:updated', message: target });
        return;
      }

      if (msg.type === 'message:delete') {
        const roomId = String(msg.roomId || '');
        const messageId = String(msg.messageId || '');
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid)) return;
        const target = (store.messages[roomId] || []).find((m) => m.id === messageId);
        if (!target || target.senderId !== uid) return;

        target.deletedForEveryone = true;
        target.ciphertextB64 = '';
        target.ivB64 = '';
        target.reactions = {};
        if (room.pinnedMessageId === messageId) {
          room.pinnedMessageId = null;
        }
        scheduleSave();
        broadcastToRoom(roomId, { type: 'message:updated', message: target });
        return;
      }

      if (msg.type === 'message:read') {
        const user = store.users[uid];
        if (user?.privacy?.readReceipts === false) return;

        const roomId = String(msg.roomId || '');
        const messageIds = Array.isArray(msg.messageIds) ? msg.messageIds.map(String) : [];
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid)) return;
        let changed = false;
        const updatedIds: string[] = [];
        for (const m of store.messages[roomId] || []) {
          if (messageIds.includes(m.id) && !m.readBy.includes(uid)) {
            m.readBy.push(uid);
            changed = true;
            updatedIds.push(m.id);
          }
        }
        if (changed) {
          scheduleSave();
          broadcastToRoom(roomId, {
            type: 'message:read',
            roomId,
            userId: uid,
            messageIds: updatedIds,
          });
        }
        return;
      }

      if (msg.type === 'message:consume-view-once') {
        const roomId = String(msg.roomId || '');
        const messageId = String(msg.messageId || '');
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid)) return;
        const target = (store.messages[roomId] || []).find((m) => m.id === messageId);
        if (!target || !target.viewOnce) return;

        if (!target.viewedBy.includes(uid)) {
          target.viewedBy.push(uid);
        }
        if (uid !== target.senderId || room.type === 'self') {
          target.ciphertextB64 = '';
          target.ivB64 = '';
        }
        scheduleSave();
        broadcastToRoom(roomId, { type: 'message:updated', message: target });
        return;
      }

      if (msg.type === 'typing:state') {
        const roomId = String(msg.roomId || '');
        broadcastToRoom(
          roomId,
          { type: 'typing:state', roomId, userId: uid, isTyping: Boolean(msg.isTyping) },
          uid
        );
        return;
      }

      // Status Updates (Text, Photo, Video - 24h expiry)
      if (msg.type === 'status:create') {
        const kind = (msg.kind as StatusRecord['kind']) || 'text';
        const now = Date.now();
        const record: StatusRecord = {
          id: `st_${crypto.randomUUID()}`,
          userId: uid,
          kind,
          text: String(msg.text || '').slice(0, 300),
          bgColor: String(msg.bgColor || '#008069'),
          mediaUrl: typeof msg.mediaUrl === 'string' ? msg.mediaUrl : undefined,
          createdAt: now,
          expiresAt: now + 24 * 60 * 60 * 1000,
          viewedBy: [uid],
        };
        store.statuses.push(record);
        scheduleSave();
        broadcastToAll({ type: 'status:new', status: record });
        return;
      }

      if (msg.type === 'status:view') {
        const statusId = String(msg.statusId || '');
        const status = store.statuses.find((s) => s.id === statusId);
        if (status && !status.viewedBy.includes(uid)) {
          status.viewedBy.push(uid);
          scheduleSave();
          broadcastToAll({ type: 'status:updated', status });
        }
        return;
      }

      // WebRTC Group Video & Voice Call Signaling (up to 8 participants)
      if (msg.type === 'call:join') {
        const roomId = String(msg.roomId || '');
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid)) return;

        if (!activeCalls.has(roomId)) {
          activeCalls.set(roomId, new Map());
        }
        const callMap = activeCalls.get(roomId)!;

        if (callMap.size >= MAX_CALL_PARTICIPANTS && !callMap.has(uid)) {
          sendToSocket(ws, {
            type: 'error:toast',
            message: `Group calls support up to ${MAX_CALL_PARTICIPANTS} participants.`,
          });
          return;
        }

        const wasEmpty = callMap.size === 0;
        const participant: CallParticipant = {
          userId: uid,
          audioMuted: Boolean(msg.audioMuted),
          videoMuted: Boolean(msg.videoMuted),
          screenSharing: false,
          handRaised: false,
          joinedAt: Date.now(),
        };
        callMap.set(uid, participant);

        if (wasEmpty) {
          const log: CallLogRecord = {
            id: `call_${crypto.randomUUID()}`,
            roomId,
            callerId: uid,
            videoEnabled: !participant.videoMuted,
            participantIds: [uid],
            startedAt: Date.now(),
            endedAt: null,
          };
          store.callLogs.push(log);
          activeCallLogIds.set(roomId, log.id);
          scheduleSave();
          broadcastToRoom(roomId, { type: 'call:log-added', callLog: log });
        } else {
          const logId = activeCallLogIds.get(roomId);
          const log = store.callLogs.find((c) => c.id === logId);
          if (log && !log.participantIds.includes(uid)) {
            log.participantIds.push(uid);
            scheduleSave();
          }
        }

        const participants = Array.from(callMap.values());
        sendToSocket(ws, { type: 'call:participants', roomId, participants });
        broadcastToRoom(roomId, { type: 'call:peer-joined', roomId, participant, participants }, uid);

        if (wasEmpty) {
          broadcastToRoom(
            roomId,
            {
              type: 'call:incoming',
              roomId,
              callerId: uid,
              videoEnabled: !participant.videoMuted,
            },
            uid
          );
        }
        return;
      }

      if (msg.type === 'call:leave') {
        const roomId = String(msg.roomId || '');
        const callMap = activeCalls.get(roomId);
        if (!callMap) return;
        callMap.delete(uid);
        const participants = Array.from(callMap.values());
        if (callMap.size === 0) {
          activeCalls.delete(roomId);
          const logId = activeCallLogIds.get(roomId);
          const log = store.callLogs.find((c) => c.id === logId);
          if (log) {
            log.endedAt = Date.now();
            scheduleSave();
            broadcastToRoom(roomId, { type: 'call:log-updated', callLog: log });
          }
          activeCallLogIds.delete(roomId);
        }
        broadcastToRoom(roomId, { type: 'call:peer-left', roomId, userId: uid, participants });
        return;
      }

      if (msg.type === 'call:media-state') {
        const roomId = String(msg.roomId || '');
        const callMap = activeCalls.get(roomId);
        const participant = callMap?.get(uid);
        if (!participant) return;
        if (typeof msg.audioMuted === 'boolean') participant.audioMuted = msg.audioMuted;
        if (typeof msg.videoMuted === 'boolean') participant.videoMuted = msg.videoMuted;
        if (typeof msg.screenSharing === 'boolean') participant.screenSharing = msg.screenSharing;
        if (typeof msg.handRaised === 'boolean') participant.handRaised = msg.handRaised;

        broadcastToRoom(roomId, {
          type: 'call:media-state',
          roomId,
          participant,
          participants: Array.from(callMap!.values()),
        });
        return;
      }

      if (msg.type === 'call:signal') {
        const roomId = String(msg.roomId || '');
        const targetUserId = String(msg.targetUserId || '');
        const room = store.rooms[roomId];
        if (!room || !room.memberIds.includes(uid) || !room.memberIds.includes(targetUserId)) return;
        sendToUser(targetUserId, {
          type: 'call:signal',
          roomId,
          fromUserId: uid,
          signal: msg.signal,
        });
        return;
      }
    });

    ws.on('close', () => {
      socketDeviceMap.delete(ws);
      if (!currentUserId) return;
      const uid = currentUserId;
      const sockets = userSockets.get(uid);
      if (sockets) {
        sockets.delete(ws);
        if (sockets.size === 0) {
          userSockets.delete(uid);
          if (store.users[uid]) {
            store.users[uid].lastSeen = Date.now();
            scheduleSave();
          }
          for (const [roomId, callMap] of activeCalls.entries()) {
            if (callMap.has(uid)) {
              callMap.delete(uid);
              const participants = Array.from(callMap.values());
              if (callMap.size === 0) {
                activeCalls.delete(roomId);
                const logId = activeCallLogIds.get(roomId);
                const log = store.callLogs.find((c) => c.id === logId);
                if (log) {
                  log.endedAt = Date.now();
                  scheduleSave();
                  broadcastToRoom(roomId, { type: 'call:log-updated', callLog: log });
                }
                activeCallLogIds.delete(roomId);
              }
              broadcastToRoom(roomId, { type: 'call:peer-left', roomId, userId: uid, participants });
            }
          }
          broadcastToAll({
            type: 'presence:update',
            user: store.users[uid],
            onlineUserIds: getOnlineUserIds(),
          });
        }
      }
    });
  });

  // Authoritative disappearing-message and 24h status expiration sweep
  setInterval(() => {
    const { expiredByRoom, expiredStatusIds } = purgeExpiredItems();
    for (const item of expiredByRoom) {
      broadcastToRoom(item.roomId, {
        type: 'message:expired',
        roomId: item.roomId,
        messageIds: item.messageIds,
      });
    }
    if (expiredStatusIds.length > 0) {
      broadcastToAll({ type: 'status:expired', statusIds: expiredStatusIds });
    }
  }, 1000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr:
          process.env.DISABLE_HMR === 'true'
            ? false
            : { server, path: '/vite-hmr' },
        ws: { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { dotfiles: 'allow' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Barta server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
