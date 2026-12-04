import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bold,
  Check,
  CheckCheck,
  Code,
  Code2,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Italic,
  Lock,
  MapPin,
  Mic,
  Paperclip,
  Phone,
  Pin,
  PinOff,
  Plus,
  Radio,
  Reply,
  Search,
  Send,
  Shield,
  Smile,
  Square,
  Star,
  Strikethrough,
  Timer,
  Trash2,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import type {
  CallParticipant,
  DecryptedPayload,
  HydratedMessage,
  LocalAccount,
  ReplyReference,
  Room,
  UserProfile,
  WallpaperId,
} from '../types.ts';
import { compressImageToDataUrl, fileToDataUrl, formatBytes, formatCountdown, formatTimerLabel } from '../lib/media.ts';
import { renderFormattedText } from '../lib/formatting.tsx';
import { STICKER_PACK, StickerGraphic } from './Stickers.tsx';

interface ChatThreadProps {
  account: LocalAccount;
  room: Room;
  users: Record<string, UserProfile>;
  onlineUserIds: string[];
  messages: HydratedMessage[];
  typingUserIds: string[];
  liveCallParticipants: CallParticipant[];
  starredIds: string[];
  liteMode: boolean;
  wallpaper: WallpaperId;
  onBackMobile: () => void;
  onSendMessage: (
    room: Room,
    payload: DecryptedPayload,
    options?: { viewOnce?: boolean }
  ) => Promise<void>;
  onEditMessage: (room: Room, messageId: string, payload: DecryptedPayload) => Promise<void>;
  onDeleteMessage: (roomId: string, messageId: string) => void;
  onToggleReaction: (roomId: string, messageId: string, emoji: string) => void;
  onToggleStar: (messageId: string) => void;
  onPinMessage: (roomId: string, messageId: string | null) => void;
  onMarkRead: (roomId: string, messageIds: string[]) => void;
  onTyping: (roomId: string, isTyping: boolean) => void;
  onSetTimer: (roomId: string, seconds: number) => void;
  onStartCall: (roomId: string, withVideo: boolean) => void;
  onStartDmWithUser: (userId: string) => void;
  onOpenSecurity: () => void;
  onInspectCiphertext: (msg: HydratedMessage) => void;
  onOpenViewOnce: (msg: HydratedMessage) => void;
  onAskMetaAiInline: (prompt: string) => Promise<string>;
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '🔥', '🙏'];
const COMPOSER_EMOJIS = [
  '😀', '😂', '🥰', '😎', '🤔', '🙏', '👍', '❤️',
  '🔥', '🎉', '✨', '💯', '🚀', '☕', '✅', '👀',
];
const TIMER_OPTIONS = [
  { label: 'Off', seconds: 0 },
  { label: '10 seconds', seconds: 10 },
  { label: '5 minutes', seconds: 300 },
  { label: '1 hour', seconds: 3600 },
  { label: '24 hours', seconds: 86400 },
  { label: '7 days', seconds: 604800 },
];

const EDIT_WINDOW_MS = 15 * 60 * 1000;

export const ChatThread: React.FC<ChatThreadProps> = ({
  account,
  room,
  users,
  onlineUserIds,
  messages,
  typingUserIds,
  liveCallParticipants,
  starredIds,
  liteMode,
  wallpaper,
  onBackMobile,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
  onToggleStar,
  onPinMessage,
  onMarkRead,
  onTyping,
  onSetTimer,
  onStartCall,
  onStartDmWithUser,
  onOpenSecurity,
  onInspectCiphertext,
  onOpenViewOnce,
  onAskMetaAiInline,
}) => {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ReplyReference | null>(null);
  const [editingMsg, setEditingMsg] = useState<HydratedMessage | null>(null);
  const [viewOnceMode, setViewOnceMode] = useState(false);
  const [showTimerMenu, setShowTimerMenu] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showStickerPicker, setShowStickerPicker] = useState<'emoji' | 'sticker' | null>(null);
  const [showContactPicker, setShowContactPicker] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [locLat, setLocLat] = useState('37.7749');
  const [locLng, setLocLng] = useState('-122.4194');
  const [locLabel, setLocLabel] = useState('Current Location');
  const [locMinutes, setLocMinutes] = useState<number>(15);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [emojiMenuForId, setEmojiMenuForId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [aiBusy, setAiBusy] = useState(false);

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const starredSet = useMemo(() => new Set(starredIds), [starredIds]);

  const peerUser = useMemo(() => {
    if (room.type !== 'dm') return undefined;
    const pid = room.memberIds.find((id) => id !== account.id);
    return pid ? users[pid] : undefined;
  }, [account.id, room.memberIds, room.type, users]);

  const title = room.type === 'dm' && peerUser ? peerUser.displayName : room.name;
  const avatarColor = room.type === 'dm' && peerUser ? peerUser.avatarColor : room.avatarColor;
  const peerOnline = peerUser ? onlineUserIds.includes(peerUser.id) : false;

  const pinnedMsg = useMemo(
    () => (room.pinnedMessageId ? messages.find((m) => m.id === room.pinnedMessageId) : undefined),
    [messages, room.pinnedMessageId]
  );

  const hasExpiring = useMemo(
    () => messages.some((m) => m.expiresAt !== null),
    [messages]
  );

  useEffect(() => {
    if (!hasExpiring) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasExpiring]);

  useEffect(() => {
    const unreadIds = messages
      .filter((m) => m.senderId !== account.id && !m.readBy.includes(account.id))
      .map((m) => m.id);
    if (unreadIds.length > 0) {
      onMarkRead(room.id, unreadIds);
    }
  }, [account.id, messages, onMarkRead, room.id]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: liteMode ? 'auto' : 'smooth' });
  }, [liteMode, messages.length, room.id]);

  const visibleMessages = useMemo(() => {
    const active = messages.filter((m) => m.expiresAt === null || m.expiresAt > nowMs);
    if (!searchQuery.trim()) return active;
    const q = searchQuery.toLowerCase();
    return active.filter((m) => m.decrypted?.text?.toLowerCase().includes(q));
  }, [messages, nowMs, searchQuery]);

  const applyFormat = (wrapper: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = draft.slice(start, end) || 'text';
    const next = draft.slice(0, start) + wrapper + selected + wrapper + draft.slice(end);
    setDraft(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + wrapper.length, start + wrapper.length + selected.length);
    }, 0);
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    onTyping(room.id, val.trim().length > 0);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      onTyping(room.id, false);
    }, 2000);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = draft.trim();
    if (!text) return;

    onTyping(room.id, false);
    if (editingMsg) {
      await onEditMessage(room, editingMsg.id, {
        kind: editingMsg.decrypted?.kind || 'text',
        text,
        attachment: editingMsg.decrypted?.attachment,
        replyTo: editingMsg.decrypted?.replyTo,
      });
      setEditingMsg(null);
      setDraft('');
      return;
    }

    await onSendMessage(
      room,
      {
        kind: 'text',
        text,
        replyTo: replyTo || undefined,
      },
      { viewOnce: viewOnceMode }
    );
    setDraft('');
    setReplyTo(null);
    setViewOnceMode(false);

    // Inline @ai or @MetaAI mention trigger
    if (/^@(ai|metaai)\s+/i.test(text)) {
      const prompt = text.replace(/^@(ai|metaai)\s+/i, '').trim();
      if (prompt) {
        setAiBusy(true);
        try {
          const answer = await onAskMetaAiInline(prompt);
          await onSendMessage(room, {
            kind: 'text',
            text: `*Meta AI:* ${answer}`,
          });
        } catch {
          // ignore if unavailable
        } finally {
          setAiBusy(false);
        }
      }
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachMenu(false);
    if (!file) return;
    const { dataUrl, sizeBytes } = await compressImageToDataUrl(file, liteMode);
    await onSendMessage(
      room,
      {
        kind: 'image',
        text: draft.trim(),
        attachment: { name: file.name, mimeType: 'image/jpeg', sizeBytes, dataUrl },
        replyTo: replyTo || undefined,
      },
      { viewOnce: viewOnceMode }
    );
    setDraft('');
    setReplyTo(null);
    setViewOnceMode(false);
  };

  const handleVideoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachMenu(false);
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('Max encrypted video size is 10 MB.');
      return;
    }
    const dataUrl = await fileToDataUrl(file);
    await onSendMessage(
      room,
      {
        kind: 'video',
        text: draft.trim(),
        attachment: { name: file.name, mimeType: file.type || 'video/mp4', sizeBytes: file.size, dataUrl },
        replyTo: replyTo || undefined,
      },
      { viewOnce: viewOnceMode }
    );
    setDraft('');
    setReplyTo(null);
    setViewOnceMode(false);
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachMenu(false);
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      alert('Max encrypted document size is 8 MB.');
      return;
    }
    const dataUrl = await fileToDataUrl(file);
    await onSendMessage(
      room,
      {
        kind: 'file',
        text: draft.trim(),
        attachment: {
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          dataUrl,
        },
      },
      { viewOnce: viewOnceMode }
    );
    setDraft('');
    setViewOnceMode(false);
  };

  const openLiveLocationPicker = () => {
    setShowAttachMenu(false);
    setShowLocationModal(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocLat(pos.coords.latitude.toFixed(5));
          setLocLng(pos.coords.longitude.toFixed(5));
        },
        () => {
          // Keep default coordinates editable
        },
        { timeout: 5000 }
      );
    }
  };

  const sendLocationMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(locLat);
    const lng = Number(locLng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return;
    await onSendMessage(room, {
      kind: 'location',
      text: locLabel.trim() || 'Live Location',
      location: {
        lat,
        lng,
        label: locLabel.trim() || 'Live Location',
        liveMinutes: locMinutes > 0 ? locMinutes : undefined,
        sharedAt: Date.now(),
      },
    });
    setShowLocationModal(false);
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        for (const t of stream.getTracks()) t.stop();
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (blob.size < 200) return;
        const reader = new FileReader();
        reader.onload = async () => {
          await onSendMessage(
            room,
            {
              kind: 'voice',
              text: '',
              attachment: {
                name: 'voice-note.webm',
                mimeType: 'audio/webm',
                sizeBytes: blob.size,
                dataUrl: String(reader.result),
                durationSec: recordSeconds,
              },
            },
            { viewOnce: viewOnceMode }
          );
          setViewOnceMode(false);
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      // Mic permission unavailable
    }
  };

  const stopVoiceRecording = (cancel = false) => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec) {
      if (cancel) {
        rec.ondataavailable = null;
        rec.onstop = () => {
          for (const t of rec.stream.getTracks()) t.stop();
        };
      }
      if (rec.state !== 'inactive') rec.stop();
    }
    setRecording(false);
  };

  const activeTypers = typingUserIds.filter((id) => id !== account.id);
  const canSendInRoom =
    room.type !== 'group' || !room.adminOnlyMessaging || room.adminIds.includes(account.id);

  return (
    <div className="flex flex-col h-full relative">
      {/* Top Chat Header */}
      <header className="h-16 px-4 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to chats"
            className="md:hidden w-10 h-10 -ml-2 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenSecurity}
            className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-semibold shrink-0"
              style={{ backgroundColor: avatarColor }}
            >
              {room.type === 'broadcast' ? (
                <Radio className="w-4.5 h-4.5" />
              ) : (
                title.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {title}
                </h2>
                <Lock className="w-3.5 h-3.5 text-[#00A884] shrink-0" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {aiBusy ? (
                  <span className="text-[#00A884] font-medium">Meta AI is replying...</span>
                ) : activeTypers.length > 0 ? (
                  <span className="text-[#00A884] font-medium">
                    {users[activeTypers[0]]?.displayName || 'Peer'} is typing...
                  </span>
                ) : room.type === 'self' ? (
                  'Personal encrypted vault'
                ) : room.type === 'broadcast' ? (
                  `Broadcast to ${room.memberIds.length - 1} recipients`
                ) : room.type === 'dm' ? (
                  `${peerOnline ? 'Online' : peerUser?.lastSeen ? `Last seen ${new Date(peerUser.lastSeen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Last seen hidden'} · @${peerUser?.handle || 'peer'}`
                ) : (
                  `${room.memberIds.length} members${room.adminOnlyMessaging ? ' · Admins only' : ''}`
                )}
                {room.disappearingSeconds > 0 && ` · Timer ${formatTimerLabel(room.disappearingSeconds)}`}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTimerMenu((s) => !s)}
              title="Disappearing messages timer"
              className={`h-10 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                room.disappearingSeconds > 0
                  ? 'bg-[#D9FDD3] dark:bg-[#005C4B] text-[#008069] dark:text-[#25D366]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Timer className="w-4 h-4" />
              <span className="hidden sm:inline tabular-nums">
                {room.disappearingSeconds > 0 ? formatTimerLabel(room.disappearingSeconds) : 'Timer'}
              </span>
            </button>

            {showTimerMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-30">
                <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400">
                  Disappearing messages
                </div>
                {TIMER_OPTIONS.map((opt) => (
                  <button
                    key={opt.seconds}
                    type="button"
                    onClick={() => {
                      onSetTimer(room.id, opt.seconds);
                      setShowTimerMenu(false);
                    }}
                    className="w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span>{opt.label}</span>
                    {room.disappearingSeconds === opt.seconds && (
                      <Check className="w-3.5 h-3.5 text-[#00A884]" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {room.type !== 'self' && room.type !== 'broadcast' && (
            <>
              <button
                type="button"
                onClick={() => onStartCall(room.id, false)}
                title="Voice call"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Phone className="w-4.5 h-4.5" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall(room.id, true)}
                title="Group video call (up to 8 participants)"
                className={`h-10 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                  liveCallParticipants.length > 0
                    ? 'bg-[#00A884] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Video className="w-4.5 h-4.5" />
                {liveCallParticipants.length > 0 && (
                  <span className="tabular-nums">Join ({liveCallParticipants.length}/8)</span>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setShowSearchBar((s) => !s);
              setSearchQuery('');
            }}
            title="Search in chat"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Search className="w-4.5 h-4.5" />
          </button>

          <button
            type="button"
            onClick={onOpenSecurity}
            title="Chat Info, Privacy & Security"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Shield className="w-4.5 h-4.5" />
          </button>
        </div>
      </header>

      {/* Pinned Message Banner */}
      {pinnedMsg && !pinnedMsg.deletedForEveryone && (
        <div className="px-4 py-2 bg-white/95 dark:bg-[#182229] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs shrink-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-[#00A884] shrink-0" />
            <div className="min-w-0">
              <span className="font-semibold text-[#008069] dark:text-[#25D366] mr-1.5">
                Pinned:
              </span>
              <span className="text-slate-700 dark:text-slate-200 truncate">
                {pinnedMsg.decrypted?.text || `[${pinnedMsg.decrypted?.kind || 'Encrypted media'}]`}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onPinMessage(room.id, null)}
            title="Unpin message"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
          >
            <PinOff className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search Bar */}
      {showSearchBar && (
        <div className="px-4 py-2 bg-white dark:bg-[#111B21] border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search decrypted messages..."
            autoFocus
            className="flex-1 text-sm bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setShowSearchBar(false);
              setSearchQuery('');
            }}
            className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            Close
          </button>
        </div>
      )}

      {/* Messages Feed */}
      <div
        className={`flex-1 overflow-y-auto wallpaper-${wallpaper} slim-scroll px-4 sm:px-8 py-6 space-y-2`}
        onClick={() => {
          if (emojiMenuForId) setEmojiMenuForId(null);
          if (showTimerMenu) setShowTimerMenu(false);
          if (showAttachMenu) setShowAttachMenu(false);
          if (showStickerPicker) setShowStickerPicker(null);
        }}
      >
        <div className="max-w-lg mx-auto mb-6 py-2 px-4 rounded-xl bg-[#FFEECD]/90 dark:bg-[#182229]/90 border border-amber-200/60 dark:border-slate-800 text-center text-xs text-slate-700 dark:text-slate-300">
          Messages and calls are end-to-end encrypted. Type <span className="font-mono">@ai</span> to invoke Meta AI inline.{' '}
          <button
            type="button"
            onClick={onOpenSecurity}
            className="text-[#008069] dark:text-[#25D366] font-medium hover:underline cursor-pointer"
          >
            Security details
          </button>
        </div>

        {visibleMessages.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
            {searchQuery ? 'No messages match your search.' : 'Send an encrypted message below.'}
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = msg.senderId === account.id;
            const sender = users[msg.senderId];
            const readByOthers = msg.readBy.some((id) => id !== account.id);
            const remainingMs = msg.expiresAt ? msg.expiresAt - nowMs : null;
            const canEdit =
              isMine &&
              !msg.deletedForEveryone &&
              !msg.viewOnce &&
              msg.decrypted?.kind === 'text' &&
              nowMs - msg.createdAt <= EDIT_WINDOW_MS;
            const isStarred = starredSet.has(msg.id);
            const isPinned = room.pinnedMessageId === msg.id;

            const viewOnceBurned =
              msg.viewOnce &&
              (!msg.ciphertextB64 ||
                (msg.viewedBy.includes(account.id) && !isMine) ||
                (isMine && msg.viewedBy.some((id) => id !== account.id)));

            const reactionEntries = Object.entries(msg.reactions).filter(([, arr]) => arr.length > 0);

            return (
              <div
                key={msg.id}
                className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`relative max-w-[86%] sm:max-w-[68%] rounded-xl px-3.5 py-2 shadow-xs ${
                    msg.decrypted?.kind === 'sticker'
                      ? 'bg-transparent shadow-none p-1'
                      : isMine
                        ? 'bg-[#D9FDD3] dark:bg-[#005C4B] text-slate-900 dark:text-slate-50 rounded-tr-none'
                        : 'bg-white dark:bg-[#202C33] text-slate-900 dark:text-slate-100 rounded-tl-none'
                  }`}
                >
                  {!isMine && room.type === 'group' && (
                    <div
                      className="text-xs font-semibold mb-1"
                      style={{ color: sender?.avatarColor || '#00A884' }}
                    >
                      {sender?.displayName || 'Member'}
                    </div>
                  )}

                  {msg.decrypted?.replyTo && !msg.deletedForEveryone && (
                    <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/10 text-xs">
                      <div className="font-semibold text-[#008069] dark:text-[#25D366]">
                        {msg.decrypted.replyTo.senderName}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 truncate max-w-xs">
                        {msg.decrypted.replyTo.snippet}
                      </div>
                    </div>
                  )}

                  {msg.deletedForEveryone ? (
                    <p className="text-xs italic text-slate-500 dark:text-slate-400">
                      This message was deleted
                    </p>
                  ) : msg.viewOnce ? (
                    viewOnceBurned ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-0.5">
                        <EyeOff className="w-4 h-4 shrink-0" />
                        <span>
                          View-once {msg.decrypted?.kind === 'voice' ? 'audio' : 'message'} opened &amp; burned
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenViewOnce(msg)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#00A884]/15 text-[#008069] dark:text-[#25D366] text-xs font-semibold hover:bg-[#00A884]/25 cursor-pointer"
                      >
                        <Eye className="w-4 h-4 shrink-0" />
                        <span>
                          Tap to {msg.decrypted?.kind === 'voice' ? 'play view-once audio' : 'open view-once message'}
                        </span>
                      </button>
                    )
                  ) : msg.decryptError ? (
                    <p className="text-xs text-amber-700 dark:text-amber-400">{msg.decryptError}</p>
                  ) : msg.decrypted ? (
                    <div className="space-y-2">
                      {msg.decrypted.kind === 'sticker' && msg.decrypted.stickerId && (
                        <StickerGraphic stickerId={msg.decrypted.stickerId} />
                      )}

                      {msg.decrypted.kind === 'image' && msg.decrypted.attachment && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(msg.decrypted!.attachment!.dataUrl)}
                          className="block rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-900 cursor-pointer"
                        >
                          <img
                            src={msg.decrypted.attachment.dataUrl}
                            alt={msg.decrypted.attachment.name}
                            referrerPolicy="no-referrer"
                            className="max-h-72 w-auto object-cover"
                          />
                        </button>
                      )}

                      {msg.decrypted.kind === 'video' && msg.decrypted.attachment && (
                        <video
                          controls
                          src={msg.decrypted.attachment.dataUrl}
                          className="max-h-72 w-full rounded-lg bg-black"
                        />
                      )}

                      {msg.decrypted.kind === 'file' && msg.decrypted.attachment && (
                        <a
                          href={msg.decrypted.attachment.dataUrl}
                          download={msg.decrypted.attachment.name}
                          className="flex items-center gap-3 p-2.5 rounded-lg bg-black/5 dark:bg-white/10 hover:bg-black/10"
                        >
                          <FileText className="w-5 h-5 text-[#008069] dark:text-[#25D366] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {msg.decrypted.attachment.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatBytes(msg.decrypted.attachment.sizeBytes)}
                            </div>
                          </div>
                        </a>
                      )}

                      {msg.decrypted.kind === 'voice' && msg.decrypted.attachment && (
                        <audio controls src={msg.decrypted.attachment.dataUrl} className="h-9 max-w-[260px]" />
                      )}

                      {msg.decrypted.kind === 'contact' && msg.decrypted.contact && (
                        <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/10 space-y-2 min-w-[210px]">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                              style={{ backgroundColor: msg.decrypted.contact.avatarColor }}
                            >
                              {msg.decrypted.contact.displayName.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {msg.decrypted.contact.displayName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                @{msg.decrypted.contact.handle}
                              </div>
                            </div>
                          </div>
                          {msg.decrypted.contact.userId !== account.id && (
                            <button
                              type="button"
                              onClick={() => onStartDmWithUser(msg.decrypted!.contact!.userId)}
                              className="w-full h-7 rounded-lg bg-[#00A884] text-white text-xs font-medium cursor-pointer"
                            >
                              Message
                            </button>
                          )}
                        </div>
                      )}

                      {msg.decrypted.kind === 'location' && msg.decrypted.location && (
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${msg.decrypted.location.lat}&mlon=${msg.decrypted.location.lng}#map=15/${msg.decrypted.location.lat}/${msg.decrypted.location.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block p-3 rounded-lg bg-black/5 dark:bg-white/10 hover:bg-black/10 space-y-1 min-w-[220px]"
                        >
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#008069] dark:text-[#25D366]">
                            <MapPin className="w-4 h-4 shrink-0" />
                            <span>{msg.decrypted.location.label}</span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            {msg.decrypted.location.lat.toFixed(5)}, {msg.decrypted.location.lng.toFixed(5)}
                          </div>
                          {msg.decrypted.location.liveMinutes && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Live share · {msg.decrypted.location.liveMinutes} min · Open map
                            </div>
                          )}
                        </a>
                      )}

                      {msg.decrypted.text && msg.decrypted.kind !== 'location' && (
                        <p className="text-[14.5px] leading-relaxed whitespace-pre-wrap break-words">
                          {renderFormattedText(msg.decrypted.text)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">Decrypting...</p>
                  )}

                  {/* Footer Metadata */}
                  <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {isPinned && <Pin className="w-3 h-3 text-[#00A884]" />}
                    {isStarred && <Star className="w-3 h-3 text-amber-500 fill-current" />}
                    {remainingMs !== null && remainingMs > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[#008069] dark:text-[#25D366] font-mono">
                        <Timer className="w-3 h-3" />
                        <span>{formatCountdown(remainingMs)}</span>
                      </span>
                    )}
                    {msg.editedAt && <span>Edited</span>}
                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {isMine &&
                      !msg.deletedForEveryone &&
                      (readByOthers && account.privacy?.readReceipts !== false ? (
                        <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      ))}
                  </div>

                  {/* Quick Hover Actions */}
                  {!msg.deletedForEveryone && (
                    <div
                      className={`absolute top-1 ${
                        isMine ? '-left-44' : '-right-44'
                      } opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 shadow-sm z-10`}
                    >
                      <button
                        type="button"
                        title="React"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEmojiMenuForId(emojiMenuForId === msg.id ? null : msg.id);
                        }}
                        className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Smile className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Reply"
                        onClick={() =>
                          setReplyTo({
                            messageId: msg.id,
                            senderName: isMine ? 'You' : sender?.displayName || 'Peer',
                            snippet: msg.decrypted?.text || msg.decrypted?.kind || 'Message',
                          })
                        }
                        className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title={isStarred ? 'Unstar' : 'Star message'}
                        onClick={() => onToggleStar(msg.id)}
                        className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Star className={`w-3.5 h-3.5 ${isStarred ? 'text-amber-500 fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        title={isPinned ? 'Unpin' : 'Pin message'}
                        onClick={() => onPinMessage(room.id, msg.id)}
                        className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Pin className={`w-3.5 h-3.5 ${isPinned ? 'text-[#00A884]' : ''}`} />
                      </button>
                      <button
                        type="button"
                        title="Inspect AES-GCM ciphertext"
                        onClick={() => onInspectCiphertext(msg)}
                        className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          title="Edit (within 15 min)"
                          onClick={() => {
                            setEditingMsg(msg);
                            setDraft(msg.decrypted?.text || '');
                          }}
                          className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isMine && (
                        <button
                          type="button"
                          title="Delete for everyone"
                          onClick={() => onDeleteMessage(room.id, msg.id)}
                          className="w-7 h-7 rounded-md flex items-center justify-center text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {emojiMenuForId === msg.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute -top-11 ${
                        isMine ? 'right-0' : 'left-0'
                      } bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1 shadow-md flex items-center gap-1 z-20`}
                    >
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            onToggleReaction(room.id, msg.id, em);
                            setEmojiMenuForId(null);
                          }}
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-base cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {reactionEntries.length > 0 && (
                  <div className="flex items-center gap-1 mt-1 px-1">
                    {reactionEntries.map(([emoji, uids]) => {
                      const iReacted = uids.includes(account.id);
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => onToggleReaction(room.id, msg.id, emoji)}
                          className={`px-2 py-0.5 rounded-lg text-xs border cursor-pointer tabular-nums ${
                            iReacted
                              ? 'bg-[#D9FDD3] dark:bg-[#005C4B] border-[#00A884]/50'
                              : 'bg-white dark:bg-[#202C33] border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {emoji} {uids.length}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Composer Context Bar */}
      {(replyTo || editingMsg || viewOnceMode) && (
        <div className="px-4 py-2 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs shrink-0">
          {editingMsg ? (
            <div className="min-w-0">
              <span className="font-semibold text-[#008069] dark:text-[#25D366]">
                Editing message (15-min window)
              </span>
              <p className="text-slate-500 truncate">{editingMsg.decrypted?.text}</p>
            </div>
          ) : replyTo ? (
            <div className="min-w-0">
              <span className="font-semibold text-[#008069] dark:text-[#25D366]">
                Replying to {replyTo.senderName}
              </span>
              <p className="text-slate-500 truncate">{replyTo.snippet}</p>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[#008069] dark:text-[#25D366] font-medium">
              <EyeOff className="w-4 h-4" />
              <span>View-once mode active — text, photo, or audio note burns after opening</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setReplyTo(null);
              setEditingMsg(null);
              setViewOnceMode(false);
            }}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Emoji & Sticker Popover */}
      {showStickerPicker && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-16 left-4 z-30 w-80 bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden"
        >
          <div className="flex border-b border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setShowStickerPicker('emoji')}
              className={`flex-1 py-2 text-xs font-semibold cursor-pointer ${
                showStickerPicker === 'emoji'
                  ? 'text-[#008069] dark:text-[#25D366] border-b-2 border-[#00A884]'
                  : 'text-slate-500'
              }`}
            >
              Emojis
            </button>
            <button
              type="button"
              onClick={() => setShowStickerPicker('sticker')}
              className={`flex-1 py-2 text-xs font-semibold cursor-pointer ${
                showStickerPicker === 'sticker'
                  ? 'text-[#008069] dark:text-[#25D366] border-b-2 border-[#00A884]'
                  : 'text-slate-500'
              }`}
            >
              Stickers
            </button>
          </div>
          {showStickerPicker === 'emoji' ? (
            <div className="p-3 grid grid-cols-8 gap-1">
              {COMPOSER_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setDraft((d) => d + em)}
                  className="h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-lg cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          ) : (
            <div className="p-3 grid grid-cols-3 gap-2">
              {STICKER_PACK.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={async () => {
                    await onSendMessage(room, { kind: 'sticker', text: st.label, stickerId: st.id });
                    setShowStickerPicker(null);
                  }}
                  className="flex items-center justify-center p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <StickerGraphic stickerId={st.id} size="sm" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rich Attachment Sheet */}
      {showAttachMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-16 left-14 z-30 w-56 bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl py-2"
        >
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="w-full px-4 py-2.5 text-left text-xs font-medium flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/60 cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-sky-600" />
            <span>Photo</span>
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="w-full px-4 py-2.5 text-left text-xs font-medium flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/60 cursor-pointer"
          >
            <Video className="w-4 h-4 text-purple-600" />
            <span>Video</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full px-4 py-2.5 text-left text-xs font-medium flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/60 cursor-pointer"
          >
            <Paperclip className="w-4 h-4 text-amber-600" />
            <span>Document</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAttachMenu(false);
              setShowContactPicker(true);
            }}
            className="w-full px-4 py-2.5 text-left text-xs font-medium flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/60 cursor-pointer"
          >
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>Contact</span>
          </button>
          <button
            type="button"
            onClick={openLiveLocationPicker}
            className="w-full px-4 py-2.5 text-left text-xs font-medium flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/60 cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-rose-600" />
            <span>Real-time Location</span>
          </button>
        </div>
      )}

      {/* Composer Bar */}
      {!canSendInRoom ? (
        <div className="px-4 py-4 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400 shrink-0">
          Only group admins can send messages in this group.
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="px-3 sm:px-4 py-2.5 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200 dark:border-slate-800 flex items-end gap-2 shrink-0"
        >
          <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
          <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={handleVideoPick} />
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleFilePick} />

          {recording ? (
            <div className="flex-1 h-11 px-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm text-red-700 dark:text-red-300 font-medium">
                <Mic className="w-4 h-4" />
                <span>{viewOnceMode ? 'View-once voice note' : 'Recording voice message'}</span>
                <span className="font-mono tabular-nums">
                  {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(true)}
                  className="px-3 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#00A884] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Send</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowStickerPicker((p) => (p ? null : 'emoji'));
                    setShowAttachMenu(false);
                  }}
                  title="Emojis & Stickers"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Smile className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAttachMenu((a) => !a);
                    setShowStickerPicker(null);
                  }}
                  title="Attach photo, video, document, contact, or location"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewOnceMode((v) => !v)}
                  title="Toggle View-Once mode (for text, photos, or audio)"
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    viewOnceMode
                      ? 'bg-[#00A884] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <EyeOff className="w-4.5 h-4.5" />
                </button>
              </div>

              <div className="flex-1 flex flex-col gap-1">
                {draft.length > 0 && (
                  <div className="flex items-center gap-1 px-1">
                    <button
                      type="button"
                      onClick={() => applyFormat('*')}
                      title="Bold (*text*)"
                      className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Bold className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormat('_')}
                      title="Italic (_text_)"
                      className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Italic className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormat('~')}
                      title="Strikethrough (~text~)"
                      className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Strikethrough className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormat('`')}
                      title="Monospace (`text`)"
                      className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Code className="w-3 h-3" />
                    </button>
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder={
                    viewOnceMode
                      ? 'Write a view-once secret or tap mic for view-once audio...'
                      : 'Type a message (*bold*, _italic_, ~strike~, @ai)...'
                  }
                  className="w-full min-h-[42px] max-h-32 py-2.5 px-3.5 rounded-xl bg-white dark:bg-[#2A3942] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none"
                />
              </div>

              {draft.trim() ? (
                <button
                  type="submit"
                  aria-label="Send message"
                  className="w-11 h-11 rounded-xl bg-[#00A884] hover:bg-[#008069] text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Send className="w-4.5 h-4.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  title={viewOnceMode ? 'Record view-once audio' : 'Record voice message'}
                  className="w-11 h-11 rounded-xl bg-white dark:bg-[#2A3942] hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Mic className="w-4.5 h-4.5" />
                </button>
              )}
            </>
          )}
        </form>
      )}

      {/* Contact Share Modal */}
      {showContactPicker && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#202C33] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-4 h-12 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-sm font-semibold">Share Contact</span>
              <button
                type="button"
                onClick={() => setShowContactPicker(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700 p-2">
              {Object.values(users).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={async () => {
                    await onSendMessage(room, {
                      kind: 'contact',
                      text: `Contact: ${u.displayName}`,
                      contact: {
                        userId: u.id,
                        displayName: u.displayName,
                        handle: u.handle,
                        bio: u.bio,
                        avatarColor: u.avatarColor,
                      },
                    });
                    setShowContactPicker(false);
                  }}
                  className="w-full p-2.5 rounded-xl flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/50 text-left cursor-pointer"
                >
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                    style={{ backgroundColor: u.avatarColor }}
                  >
                    {u.displayName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{u.displayName}</div>
                    <div className="text-[11px] text-slate-500 truncate">@{u.handle}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Real-time Location Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={sendLocationMessage}
            className="w-full max-w-sm bg-white dark:bg-[#202C33] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 overflow-hidden"
          >
            <div className="px-4 h-12 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-sm font-semibold">Share Real-time Location</span>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Place / Note</label>
                <input
                  type="text"
                  value={locLabel}
                  onChange={(e) => setLocLabel(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#111B21] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium mb-1">Latitude</label>
                  <input
                    type="text"
                    value={locLat}
                    onChange={(e) => setLocLat(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#111B21] font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Longitude</label>
                  <input
                    type="text"
                    value={locLng}
                    onChange={(e) => setLocLng(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#111B21] font-mono focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Share live duration</label>
                <select
                  value={locMinutes}
                  onChange={(e) => setLocMinutes(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#111B21] focus:outline-none"
                >
                  <option value={0}>Current location only</option>
                  <option value={15}>15 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={480}>8 hours</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-[#00A884] hover:bg-[#008069] text-white font-semibold cursor-pointer"
              >
                Send Encrypted Location
              </button>
            </div>
          </form>
        </div>
      )}

      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-6 cursor-pointer"
        >
          <img
            src={lightboxImage}
            alt="Preview"
            referrerPolicy="no-referrer"
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
