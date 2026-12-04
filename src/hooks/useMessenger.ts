import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CallLog,
  CallParticipant,
  DecryptedPayload,
  EncryptedMessage,
  HydratedMessage,
  IncomingCallAlert,
  LocalAccount,
  NotificationSettings,
  PrivacySettings,
  Room,
  StatusUpdate,
  UserProfile,
  WrappedRoomKey,
} from '../types.ts';
import {
  decryptAccountBundleFromCompanion,
  decryptPayload,
  deriveSharedAesKey,
  encryptAccountBundleForCompanion,
  encryptPayload,
  exportRoomAesKeyB64,
  generateIdentityKeyPair,
  generateRoomAesKey,
  importRoomAesKey,
  unwrapRoomKey,
  wrapRoomKeyForMember,
} from '../lib/crypto.ts';
import { playMessageChime } from '../lib/sound.ts';

const ACCOUNT_STORAGE_KEY = 'sable_active_account_v1';
const ACCOUNTS_LIST_KEY = 'sable_accounts_list_v1';

const AVATAR_PALETTE = [
  '#00A884',
  '#008069',
  '#0284C7',
  '#4F46E5',
  '#D97706',
  '#BE185D',
];

function loadSavedAccounts(): LocalAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_LIST_KEY);
    if (raw) return JSON.parse(raw) as LocalAccount[];
  } catch {
    // ignore
  }
  return [];
}

function persistAccountsList(list: LocalAccount[]) {
  window.localStorage.setItem(ACCOUNTS_LIST_KEY, JSON.stringify(list));
}

function loadInitialAccount(): LocalAccount | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const forceFresh = params.get('session') === 'new' || params.get('companion') === '1';

    const sessionRaw = window.sessionStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (sessionRaw) {
      return JSON.parse(sessionRaw) as LocalAccount;
    }
    if (!forceFresh) {
      const localRaw = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (localRaw) {
        window.sessionStorage.setItem(ACCOUNT_STORAGE_KEY, localRaw);
        return JSON.parse(localRaw) as LocalAccount;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function saveAccountToStorage(account: LocalAccount | null, persistLocal = true) {
  if (!account) {
    window.sessionStorage.removeItem(ACCOUNT_STORAGE_KEY);
    if (persistLocal) window.localStorage.removeItem(ACCOUNT_STORAGE_KEY);
    return;
  }
  const serialized = JSON.stringify(account);
  window.sessionStorage.setItem(ACCOUNT_STORAGE_KEY, serialized);
  const params = new URLSearchParams(window.location.search);
  if (persistLocal && params.get('session') !== 'new' && !account.isCompanion) {
    window.localStorage.setItem(ACCOUNT_STORAGE_KEY, serialized);
    const existing = loadSavedAccounts();
    const idx = existing.findIndex((a) => a.id === account.id);
    if (idx >= 0) existing[idx] = account;
    else existing.push(account);
    persistAccountsList(existing);
  }
}

export function useMessenger(notifications: NotificationSettings) {
  const [account, setAccount] = useState<LocalAccount | null>(() => loadInitialAccount());
  const [savedAccounts, setSavedAccounts] = useState<LocalAccount[]>(() => loadSavedAccounts());
  const [connected, setConnected] = useState(false);
  const [users, setUsers] = useState<Record<string, UserProfile>>({});
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [rooms, setRooms] = useState<Record<string, Room>>({});
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, HydratedMessage[]>>({});
  const [typingByRoom, setTypingByRoom] = useState<Record<string, string[]>>({});
  const [statuses, setStatuses] = useState<StatusUpdate[]>([]);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [activeCalls, setActiveCalls] = useState<Record<string, CallParticipant[]>>({});
  const [incomingCall, setIncomingCall] = useState<IncomingCallAlert | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);
  const [linkCodeState, setLinkCodeState] = useState<{ code: string; expiresAt: number } | null>(null);
  const [lastUpsertedRoomId, setLastUpsertedRoomId] = useState<string | null>(null);

  // Per-account starred message IDs & locked chats
  const [starredIds, setStarredIds] = useState<string[]>([]);
  const [lockedChats, setLockedChats] = useState<Record<string, string>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const accountRef = useRef<LocalAccount | null>(account);
  const usersRef = useRef<Record<string, UserProfile>>(users);
  const roomsRef = useRef<Record<string, Room>>(rooms);
  const notificationsRef = useRef(notifications);
  const roomKeyCache = useRef<Map<string, CryptoKey>>(new Map());
  const signalListeners = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());

  accountRef.current = account;
  usersRef.current = users;
  roomsRef.current = rooms;
  notificationsRef.current = notifications;

  useEffect(() => {
    if (!account) {
      setStarredIds([]);
      setLockedChats({});
      return;
    }
    try {
      const s = window.localStorage.getItem(`sable_starred_${account.id}`);
      setStarredIds(s ? (JSON.parse(s) as string[]) : []);
      const l = window.localStorage.getItem(`sable_locked_${account.id}`);
      setLockedChats(l ? (JSON.parse(l) as Record<string, string>) : {});
    } catch {
      setStarredIds([]);
      setLockedChats({});
    }
  }, [account]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const getRoomEncryptionKey = useCallback(
    async (room: Room, currentUsers?: Record<string, UserProfile>): Promise<CryptoKey | null> => {
      const acc = accountRef.current;
      if (!acc) return null;

      if (room.type === 'self' || room.type === 'broadcast') {
        return deriveSharedAesKey(acc.privateKeyJwk, acc.publicKeyJwk);
      }

      if (room.type === 'dm') {
        const peerId = room.memberIds.find((id) => id !== acc.id);
        const peer = peerId ? (currentUsers || usersRef.current)[peerId] : undefined;
        if (!peer) return null;
        return deriveSharedAesKey(acc.privateKeyJwk, peer.publicKeyJwk);
      }

      const cached = roomKeyCache.current.get(room.id);
      if (cached) return cached;

      const localKeyB64 = window.sessionStorage.getItem(`sable_rk_${acc.id}_${room.id}`);
      if (localKeyB64) {
        const imported = await importRoomAesKey(localKeyB64);
        roomKeyCache.current.set(room.id, imported);
        return imported;
      }

      const wrapped = room.wrappedKeys?.[acc.id];
      if (wrapped) {
        try {
          const unwrapped = await unwrapRoomKey(wrapped, acc.privateKeyJwk);
          roomKeyCache.current.set(room.id, unwrapped);
          const rawB64 = await exportRoomAesKeyB64(unwrapped);
          window.sessionStorage.setItem(`sable_rk_${acc.id}_${room.id}`, rawB64);
          return unwrapped;
        } catch {
          return null;
        }
      }

      return null;
    },
    []
  );

  const hydrateMessage = useCallback(
    async (
      rawMsg: EncryptedMessage,
      room: Room,
      currentUsers?: Record<string, UserProfile>
    ): Promise<HydratedMessage> => {
      if (rawMsg.deletedForEveryone) return { ...rawMsg };
      if (!rawMsg.ciphertextB64 || !rawMsg.ivB64) return { ...rawMsg };
      try {
        const key = await getRoomEncryptionKey(room, currentUsers);
        if (!key) {
          return { ...rawMsg, decryptError: 'Awaiting group key from an online member' };
        }
        const decrypted = await decryptPayload(key, rawMsg.ciphertextB64, rawMsg.ivB64);
        return { ...rawMsg, decrypted };
      } catch {
        return { ...rawMsg, decryptError: 'Unable to verify cryptographic envelope' };
      }
    },
    [getRoomEncryptionKey]
  );

  const rehydrateRoomMessages = useCallback(
    async (room: Room, rawList: EncryptedMessage[], currentUsers?: Record<string, UserProfile>) => {
      const hydrated = await Promise.all(
        rawList.map((m) => hydrateMessage(m, room, currentUsers))
      );
      setMessagesByRoom((prev) => ({ ...prev, [room.id]: hydrated }));
    },
    [hydrateMessage]
  );

  useEffect(() => {
    if (!account) return;
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        const acc = accountRef.current;
        if (acc) {
          ws.send(
            JSON.stringify({
              type: 'auth:hello',
              userId: acc.id,
              handle: acc.handle,
              displayName: acc.displayName,
              publicKeyJwk: acc.publicKeyJwk,
              identityFingerprint: acc.identityFingerprint,
              avatarColor: acc.avatarColor,
              bio: acc.bio,
              deviceId: acc.deviceId,
              isCompanion: acc.isCompanion,
            })
          );
        }
      };

      ws.onmessage = async (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data));
        } catch {
          return;
        }

        const type = String(data.type || '');

        if (type.startsWith('call:')) {
          for (const listener of signalListeners.current) {
            listener(data);
          }
        }

        if (type === 'device:revoked') {
          setToastError('This companion device was unlinked from your primary account.');
          saveAccountToStorage(null, false);
          setAccount(null);
          return;
        }

        if (type === 'device:link-created') {
          setLinkCodeState({
            code: String(data.code || ''),
            expiresAt: Number(data.expiresAt || Date.now() + 300000),
          });
          return;
        }

        if (type === 'device:link-request') {
          const acc = accountRef.current;
          const code = String(data.code || '');
          const deviceId = String(data.deviceId || '');
          const deviceLabel = String(data.deviceLabel || 'Companion Device');
          if (acc && code) {
            const companionBundle: LocalAccount = {
              ...acc,
              deviceId,
              isCompanion: true,
            };
            const encrypted = await encryptAccountBundleForCompanion(companionBundle, code);
            sendWs({
              type: 'device:transfer-bundle',
              code,
              deviceId,
              deviceLabel,
              ...encrypted,
            });
            setLinkCodeState(null);
          }
          return;
        }

        if (type === 'sync:state') {
          const userList = (data.users as UserProfile[]) || [];
          const userMap: Record<string, UserProfile> = {};
          for (const u of userList) userMap[u.id] = u;
          setUsers(userMap);
          setOnlineUserIds((data.onlineUserIds as string[]) || []);

          const roomList = (data.rooms as Room[]) || [];
          const roomMap: Record<string, Room> = {};
          for (const r of roomList) roomMap[r.id] = r;
          setRooms(roomMap);

          setStatuses((data.statuses as StatusUpdate[]) || []);
          setCallLogs((data.callLogs as CallLog[]) || []);
          setActiveCalls((data.activeCalls as Record<string, CallParticipant[]>) || {});

          const rawByRoom = (data.messagesByRoom as Record<string, EncryptedMessage[]>) || {};
          const nextHydrated: Record<string, HydratedMessage[]> = {};
          await Promise.all(
            roomList.map(async (room) => {
              const list = rawByRoom[room.id] || [];
              nextHydrated[room.id] = await Promise.all(
                list.map((m) => hydrateMessage(m, room, userMap))
              );
            })
          );
          setMessagesByRoom(nextHydrated);
          return;
        }

        if (type === 'presence:update') {
          const updatedUser = data.user as UserProfile | undefined;
          if (updatedUser) {
            setUsers((prev) => ({ ...prev, [updatedUser.id]: updatedUser }));
          }
          if (Array.isArray(data.onlineUserIds)) {
            setOnlineUserIds(data.onlineUserIds as string[]);
          }
          return;
        }

        if (type === 'room:upserted') {
          const room = data.room as Room;
          const rawMsgs = (data.messages as EncryptedMessage[]) || [];
          setRooms((prev) => ({ ...prev, [room.id]: room }));
          if (data.selectRoom) {
            setLastUpsertedRoomId(room.id);
          }
          await rehydrateRoomMessages(room, rawMsgs);
          return;
        }

        if (type === 'room:removed') {
          const roomId = String(data.roomId || '');
          setRooms((prev) => {
            const next = { ...prev };
            delete next[roomId];
            return next;
          });
          return;
        }

        if (type === 'room:key-needed') {
          const roomId = String(data.roomId || '');
          const targetUserId = String(data.targetUserId || '');
          const room = roomsRef.current[roomId];
          const targetUser = usersRef.current[targetUserId];
          const acc = accountRef.current;
          if (room && targetUser && acc) {
            const roomKey = await getRoomEncryptionKey(room);
            if (roomKey) {
              const wrappedKey = await wrapRoomKeyForMember(
                roomKey,
                acc.privateKeyJwk,
                acc.publicKeyJwk,
                targetUser.publicKeyJwk
              );
              sendWs({
                type: 'room:grant-key',
                roomId,
                targetUserId,
                wrappedKey,
              });
            }
          }
          return;
        }

        if (type === 'room:timer-updated') {
          const roomId = String(data.roomId || '');
          const seconds = Number(data.disappearingSeconds) || 0;
          setRooms((prev) => {
            const r = prev[roomId];
            if (!r) return prev;
            return { ...prev, [roomId]: { ...r, disappearingSeconds: seconds } };
          });
          return;
        }

        if (type === 'message:new') {
          const rawMsg = data.message as EncryptedMessage;
          const room = roomsRef.current[rawMsg.roomId];
          if (!room) return;
          const hydrated = await hydrateMessage(rawMsg, room);
          setMessagesByRoom((prev) => {
            const existing = prev[rawMsg.roomId] || [];
            if (existing.some((m) => m.id === rawMsg.id)) return prev;
            return { ...prev, [rawMsg.roomId]: [...existing, hydrated] };
          });

          if (rawMsg.senderId !== accountRef.current?.id) {
            if (notificationsRef.current.sounds) {
              playMessageChime('incoming');
            }
            if (
              notificationsRef.current.desktop &&
              document.hidden &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              const senderName = usersRef.current[rawMsg.senderId]?.displayName || 'New message';
              const body = notificationsRef.current.previews
                ? hydrated.decrypted?.text || 'Encrypted attachment'
                : 'New end-to-end encrypted message';
              new Notification(senderName, { body });
            }
          }
          return;
        }

        if (type === 'message:updated') {
          const rawMsg = data.message as EncryptedMessage;
          const room = roomsRef.current[rawMsg.roomId];
          if (!room) return;
          const hydrated = await hydrateMessage(rawMsg, room);
          setMessagesByRoom((prev) => {
            const existing = prev[rawMsg.roomId] || [];
            return {
              ...prev,
              [rawMsg.roomId]: existing.map((m) => (m.id === rawMsg.id ? hydrated : m)),
            };
          });
          return;
        }

        if (type === 'message:read') {
          const roomId = String(data.roomId || '');
          const uid = String(data.userId || '');
          const messageIds = (data.messageIds as string[]) || [];
          setMessagesByRoom((prev) => {
            const existing = prev[roomId] || [];
            return {
              ...prev,
              [roomId]: existing.map((m) =>
                messageIds.includes(m.id) && !m.readBy.includes(uid)
                  ? { ...m, readBy: [...m.readBy, uid] }
                  : m
              ),
            };
          });
          return;
        }

        if (type === 'message:expired') {
          const roomId = String(data.roomId || '');
          const expiredIds = new Set((data.messageIds as string[]) || []);
          setMessagesByRoom((prev) => {
            const existing = prev[roomId] || [];
            return {
              ...prev,
              [roomId]: existing.filter((m) => !expiredIds.has(m.id)),
            };
          });
          return;
        }

        if (type === 'typing:state') {
          const roomId = String(data.roomId || '');
          const uid = String(data.userId || '');
          const isTyping = Boolean(data.isTyping);
          setTypingByRoom((prev) => {
            const current = prev[roomId] || [];
            const next = isTyping
              ? Array.from(new Set([...current, uid]))
              : current.filter((x) => x !== uid);
            return { ...prev, [roomId]: next };
          });
          return;
        }

        if (type === 'status:new') {
          const status = data.status as StatusUpdate;
          setStatuses((prev) => (prev.some((s) => s.id === status.id) ? prev : [...prev, status]));
          return;
        }

        if (type === 'status:updated') {
          const status = data.status as StatusUpdate;
          setStatuses((prev) => prev.map((s) => (s.id === status.id ? status : s)));
          return;
        }

        if (type === 'status:expired') {
          const expiredIds = new Set((data.statusIds as string[]) || []);
          setStatuses((prev) => prev.filter((s) => !expiredIds.has(s.id)));
          return;
        }

        if (type === 'call:log-added') {
          const log = data.callLog as CallLog;
          setCallLogs((prev) => [log, ...prev]);
          return;
        }

        if (type === 'call:log-updated') {
          const log = data.callLog as CallLog;
          setCallLogs((prev) => prev.map((c) => (c.id === log.id ? log : c)));
          return;
        }

        if (
          type === 'call:participants' ||
          type === 'call:peer-joined' ||
          type === 'call:peer-left' ||
          type === 'call:media-state'
        ) {
          const roomId = String(data.roomId || '');
          const participants = (data.participants as CallParticipant[]) || [];
          setActiveCalls((prev) => {
            const next = { ...prev };
            if (participants.length === 0) delete next[roomId];
            else next[roomId] = participants;
            return next;
          });
          return;
        }

        if (type === 'call:incoming') {
          const roomId = String(data.roomId || '');
          const callerId = String(data.callerId || '');
          const videoEnabled = Boolean(data.videoEnabled);
          setIncomingCall({ roomId, callerId, videoEnabled });
          return;
        }

        if (type === 'error:toast') {
          setToastError(String(data.message || 'An error occurred'));
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!disposed) {
          attempt += 1;
          const delay = Math.min(4000, 500 * attempt);
          reconnectTimer = setTimeout(connect, delay);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [account, getRoomEncryptionKey, hydrateMessage, rehydrateRoomMessages, sendWs]);

  const registerAccount = useCallback(async (displayName: string, handle: string) => {
    const cleanHandle = handle
      .toLowerCase()
      .replace(/^@/, '')
      .replace(/[^a-z0-9_.-]/g, '')
      .slice(0, 24);
    if (!cleanHandle) throw new Error('Please choose a valid handle.');

    const keys = await generateIdentityKeyPair();
    const newAccount: LocalAccount = {
      id: `usr_${crypto.randomUUID()}`,
      handle: cleanHandle,
      displayName: displayName.trim() || cleanHandle,
      publicKeyJwk: keys.publicKeyJwk,
      privateKeyJwk: keys.privateKeyJwk,
      identityFingerprint: keys.identityFingerprint,
      avatarColor: AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)],
      bio: 'Hey there! I am using WhatsApp Lite.',
      privacy: { lastSeen: 'everyone', profilePhoto: 'everyone', readReceipts: true },
    };
    saveAccountToStorage(newAccount);
    setSavedAccounts(loadSavedAccounts());
    roomKeyCache.current.clear();
    setAccount(newAccount);
    return newAccount;
  }, []);

  const switchAccount = useCallback((targetId: string) => {
    const found = loadSavedAccounts().find((a) => a.id === targetId);
    if (!found) return;
    wsRef.current?.close();
    roomKeyCache.current.clear();
    setRooms({});
    setMessagesByRoom({});
    saveAccountToStorage(found);
    setAccount(found);
  }, []);

  const claimCompanionLink = useCallback(async (code: string, deviceLabel: string): Promise<void> => {
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Enter the 6-digit linking code from your primary device.');
    }

    return new Promise((resolve, reject) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const tempWs = new WebSocket(`${protocol}//${window.location.host}/ws`);
      const deviceId = `dev_${crypto.randomUUID()}`;
      const timeout = setTimeout(() => {
        tempWs.close();
        reject(new Error('Linking timed out. Make sure your primary device is online.'));
      }, 15000);

      tempWs.onopen = () => {
        tempWs.send(
          JSON.stringify({
            type: 'device:claim-link',
            code: cleanCode,
            deviceId,
            deviceLabel: deviceLabel.trim() || 'Companion Browser',
          })
        );
      };

      tempWs.onmessage = async (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          if (msg.type === 'device:link-error') {
            clearTimeout(timeout);
            tempWs.close();
            reject(new Error(String(msg.message || 'Linking failed.')));
            return;
          }
          if (msg.type === 'device:bundle-received') {
            clearTimeout(timeout);
            const decrypted = await decryptAccountBundleFromCompanion(
              String(msg.encryptedBundleB64),
              String(msg.ivB64),
              String(msg.saltB64),
              cleanCode
            );
            tempWs.close();
            saveAccountToStorage(decrypted, false);
            setAccount(decrypted);
            resolve();
          }
        } catch {
          clearTimeout(timeout);
          tempWs.close();
          reject(new Error('Failed to decrypt identity key bundle.'));
        }
      };

      tempWs.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('Connection error while linking companion device.'));
      };
    });
  }, []);

  const importAccountBackup = useCallback((jsonRaw: string) => {
    const parsed = JSON.parse(jsonRaw) as LocalAccount;
    if (!parsed?.id || !parsed?.privateKeyJwk || !parsed?.publicKeyJwk) {
      throw new Error('Invalid key backup file.');
    }
    saveAccountToStorage(parsed);
    setSavedAccounts(loadSavedAccounts());
    setAccount(parsed);
  }, []);

  const logout = useCallback(() => {
    const currentId = accountRef.current?.id;
    saveAccountToStorage(null);
    if (currentId) {
      const remaining = loadSavedAccounts().filter((a) => a.id !== currentId);
      persistAccountsList(remaining);
      setSavedAccounts(remaining);
    }
    wsRef.current?.close();
    setAccount(null);
    setRooms({});
    setMessagesByRoom({});
  }, []);

  const updateProfile = useCallback(
    (displayName: string, bio: string, privacy?: PrivacySettings) => {
      if (!account) return;
      const updated = { ...account, displayName, bio, privacy: privacy || account.privacy };
      saveAccountToStorage(updated);
      setAccount(updated);
      setSavedAccounts(loadSavedAccounts());
      sendWs({ type: 'user:update-profile', displayName, bio, privacy });
    },
    [account, sendWs]
  );

  const setTwoFactorPin = useCallback(
    (pin: string | undefined) => {
      if (!account) return;
      const updated = { ...account, twoFactorPin: pin || undefined };
      saveAccountToStorage(updated);
      setAccount(updated);
      setSavedAccounts(loadSavedAccounts());
    },
    [account]
  );

  const createDm = useCallback(
    (targetUserId: string) => {
      sendWs({ type: 'room:create-dm', targetUserId });
    },
    [sendWs]
  );

  const createDmByHandle = useCallback(
    (handle: string) => {
      sendWs({ type: 'room:create-dm-by-handle', handle });
    },
    [sendWs]
  );

  const createGroup = useCallback(
    async (
      name: string,
      description: string,
      memberIds: string[],
      disappearingSeconds: number,
      roomType: 'group' | 'broadcast' = 'group'
    ) => {
      const acc = accountRef.current;
      if (!acc) return;
      const { key: roomKey } = await generateRoomAesKey();
      const wrappedKeys: Record<string, WrappedRoomKey> = {};
      const allIds = Array.from(new Set([acc.id, ...memberIds]));

      if (roomType === 'group') {
        for (const mid of allIds) {
          const user = mid === acc.id ? acc : usersRef.current[mid];
          if (!user) continue;
          wrappedKeys[mid] = await wrapRoomKeyForMember(
            roomKey,
            acc.privateKeyJwk,
            acc.publicKeyJwk,
            user.publicKeyJwk
          );
        }
      }

      sendWs({
        type: 'room:create-group',
        name,
        description,
        memberIds: allIds,
        disappearingSeconds,
        wrappedKeys,
        roomType,
      });
    },
    [sendWs]
  );

  const joinByInviteCode = useCallback(
    (inviteCode: string) => {
      sendWs({ type: 'room:join-invite', inviteCode });
    },
    [sendWs]
  );

  const setDisappearingTimer = useCallback(
    (roomId: string, disappearingSeconds: number) => {
      sendWs({ type: 'room:set-timer', roomId, disappearingSeconds });
    },
    [sendWs]
  );

  const sendMessage = useCallback(
    async (
      room: Room,
      payload: DecryptedPayload,
      options?: { viewOnce?: boolean; ttlOverride?: number | null }
    ) => {
      const acc = accountRef.current;
      if (!acc) return;

      // Broadcast list fan-out: encrypt and send individually to each recipient's DM
      if (room.type === 'broadcast') {
        const recipients = room.memberIds.filter((id) => id !== acc.id);
        for (const rid of recipients) {
          const peer = usersRef.current[rid];
          if (!peer) continue;
          // Ensure DM exists or send directly if DM room exists
          const existingDm = Object.values(roomsRef.current).find(
            (r) => r.type === 'dm' && r.memberIds.includes(acc.id) && r.memberIds.includes(rid)
          );
          if (existingDm) {
            const key = await deriveSharedAesKey(acc.privateKeyJwk, peer.publicKeyJwk);
            const { ciphertextB64, ivB64 } = await encryptPayload(key, payload);
            sendWs({
              type: 'message:send',
              roomId: existingDm.id,
              id: `msg_${crypto.randomUUID()}`,
              ciphertextB64,
              ivB64,
              senderPubKeyJwk: acc.publicKeyJwk,
              keyScheme: 'ecdh-dm',
              ttlSeconds: room.disappearingSeconds > 0 ? room.disappearingSeconds : null,
              viewOnce: Boolean(options?.viewOnce),
            });
          } else {
            sendWs({ type: 'room:create-dm', targetUserId: rid });
          }
        }
      }

      const key = await getRoomEncryptionKey(room);
      if (!key) {
        setToastError('Encryption key for this group is still syncing from an online member.');
        return;
      }
      const { ciphertextB64, ivB64 } = await encryptPayload(key, payload);
      const id = `msg_${crypto.randomUUID()}`;
      const keyScheme =
        room.type === 'self' || room.type === 'broadcast'
          ? 'self'
          : room.type === 'dm'
            ? 'ecdh-dm'
            : 'room-aes';

      sendWs({
        type: 'message:send',
        roomId: room.id,
        id,
        ciphertextB64,
        ivB64,
        senderPubKeyJwk: acc.publicKeyJwk,
        keyScheme,
        ttlSeconds: options?.ttlOverride ?? (room.disappearingSeconds > 0 ? room.disappearingSeconds : null),
        viewOnce: Boolean(options?.viewOnce),
      });

      if (notificationsRef.current.sounds) {
        playMessageChime('outgoing');
      }
    },
    [getRoomEncryptionKey, sendWs]
  );

  const editMessage = useCallback(
    async (room: Room, messageId: string, updatedPayload: DecryptedPayload) => {
      const key = await getRoomEncryptionKey(room);
      if (!key) return;
      const { ciphertextB64, ivB64 } = await encryptPayload(key, updatedPayload);
      sendWs({
        type: 'message:edit',
        roomId: room.id,
        messageId,
        ciphertextB64,
        ivB64,
      });
    },
    [getRoomEncryptionKey, sendWs]
  );

  const deleteMessage = useCallback(
    (roomId: string, messageId: string) => {
      sendWs({ type: 'message:delete', roomId, messageId });
    },
    [sendWs]
  );

  const toggleReaction = useCallback(
    (roomId: string, messageId: string, emoji: string) => {
      sendWs({ type: 'message:react', roomId, messageId, emoji });
    },
    [sendWs]
  );

  const pinMessage = useCallback(
    (roomId: string, messageId: string | null) => {
      sendWs({ type: 'message:pin', roomId, messageId });
    },
    [sendWs]
  );

  const toggleStarMessage = useCallback(
    (messageId: string) => {
      if (!accountRef.current) return;
      const accId = accountRef.current.id;
      setStarredIds((prev) => {
        const next = prev.includes(messageId)
          ? prev.filter((id) => id !== messageId)
          : [...prev, messageId];
        window.localStorage.setItem(`sable_starred_${accId}`, JSON.stringify(next));
        return next;
      });
    },
    []
  );

  const lockChat = useCallback((roomId: string, pin: string) => {
    if (!accountRef.current) return;
    const accId = accountRef.current.id;
    setLockedChats((prev) => {
      const next = { ...prev, [roomId]: pin };
      window.localStorage.setItem(`sable_locked_${accId}`, JSON.stringify(next));
      return next;
    });
  }, []);

  const unlockChatPermanent = useCallback((roomId: string) => {
    if (!accountRef.current) return;
    const accId = accountRef.current.id;
    setLockedChats((prev) => {
      const next = { ...prev };
      delete next[roomId];
      window.localStorage.setItem(`sable_locked_${accId}`, JSON.stringify(next));
      return next;
    });
  }, []);

  const markMessagesRead = useCallback(
    (roomId: string, messageIds: string[]) => {
      if (messageIds.length === 0) return;
      if (accountRef.current?.privacy?.readReceipts === false) return;
      sendWs({ type: 'message:read', roomId, messageIds });
    },
    [sendWs]
  );

  const consumeViewOnce = useCallback(
    (roomId: string, messageId: string) => {
      sendWs({ type: 'message:consume-view-once', roomId, messageId });
    },
    [sendWs]
  );

  const sendTyping = useCallback(
    (roomId: string, isTyping: boolean) => {
      sendWs({ type: 'typing:state', roomId, isTyping });
    },
    [sendWs]
  );

  const updateGroupSettings = useCallback(
    (roomId: string, updates: { adminOnlyMessaging?: boolean; name?: string; description?: string }) => {
      sendWs({ type: 'group:update-settings', roomId, ...updates });
    },
    [sendWs]
  );

  const toggleGroupAdmin = useCallback(
    (roomId: string, targetUserId: string) => {
      sendWs({ type: 'group:toggle-admin', roomId, targetUserId });
    },
    [sendWs]
  );

  const removeGroupMember = useCallback(
    (roomId: string, targetUserId: string) => {
      sendWs({ type: 'group:remove-member', roomId, targetUserId });
    },
    [sendWs]
  );

  const createStatus = useCallback(
    (payload: { kind: 'text' | 'image' | 'video'; text: string; bgColor: string; mediaUrl?: string }) => {
      sendWs({ type: 'status:create', ...payload });
    },
    [sendWs]
  );

  const viewStatus = useCallback(
    (statusId: string) => {
      sendWs({ type: 'status:view', statusId });
    },
    [sendWs]
  );

  const createCompanionLinkCode = useCallback(() => {
    sendWs({ type: 'device:create-link' });
  }, [sendWs]);

  const unlinkCompanionDevice = useCallback(
    (deviceId: string) => {
      sendWs({ type: 'device:unlink', deviceId });
    },
    [sendWs]
  );

  const addSignalListener = useCallback((fn: (msg: Record<string, unknown>) => void) => {
    signalListeners.current.add(fn);
    return () => {
      signalListeners.current.delete(fn);
    };
  }, []);

  return {
    account,
    savedAccounts,
    connected,
    users,
    onlineUserIds,
    rooms,
    messagesByRoom,
    typingByRoom,
    statuses,
    callLogs,
    activeCalls,
    incomingCall,
    dismissIncomingCall: () => setIncomingCall(null),
    toastError,
    dismissToast: () => setToastError(null),
    starredIds,
    lockedChats,
    linkCodeState,
    clearLinkCode: () => setLinkCodeState(null),
    lastUpsertedRoomId,
    clearLastUpsertedRoomId: () => setLastUpsertedRoomId(null),
    registerAccount,
    switchAccount,
    claimCompanionLink,
    importAccountBackup,
    logout,
    updateProfile,
    setTwoFactorPin,
    createDm,
    createDmByHandle,
    createGroup,
    joinByInviteCode,
    setDisappearingTimer,
    sendMessage,
    editMessage,
    deleteMessage,
    toggleReaction,
    pinMessage,
    toggleStarMessage,
    lockChat,
    unlockChatPermanent,
    markMessagesRead,
    consumeViewOnce,
    sendTyping,
    updateGroupSettings,
    toggleGroupAdmin,
    removeGroupMember,
    createStatus,
    viewStatus,
    createCompanionLinkCode,
    unlinkCompanionDevice,
    sendWs,
    addSignalListener,
  };
}
