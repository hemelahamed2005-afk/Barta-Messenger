import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Users,
  Lock,
  Timer,
  Video,
  Feather,
  Bookmark,
  Radio,
  Check,
  CheckCheck,
} from 'lucide-react';
import type {
  CallParticipant,
  HydratedMessage,
  LocalAccount,
  Room,
  UserProfile,
} from '../types.ts';
import { MetaAiRingIcon } from './NavRail.tsx';
import { PWAInstallButton } from './PWAInstallModal.tsx';

interface SidebarProps {
  account: LocalAccount;
  connected: boolean;
  users: Record<string, UserProfile>;
  onlineUserIds: string[];
  rooms: Room[];
  messagesByRoom: Record<string, HydratedMessage[]>;
  typingByRoom: Record<string, string[]>;
  activeCalls: Record<string, CallParticipant[]>;
  lockedChats: Record<string, string>;
  showLockedOnly?: boolean;
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  onOpenMetaAi: () => void;
  onOpenNewDm: () => void;
  onOpenNewGroup: () => void;
  onJoinCall: (roomId: string, withVideo: boolean) => void;
  onOpenInstallGuide: () => void;
  liteMode: boolean;
}

type FilterTab = 'all' | 'unread' | 'groups' | 'calls';

function formatShortTime(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export const Sidebar: React.FC<SidebarProps> = ({
  account,
  connected,
  users,
  onlineUserIds,
  rooms,
  messagesByRoom,
  typingByRoom,
  activeCalls,
  lockedChats,
  showLockedOnly = false,
  selectedRoomId,
  onSelectRoom,
  onOpenMetaAi,
  onOpenNewDm,
  onOpenNewGroup,
  onJoinCall,
  onOpenInstallGuide,
  liteMode,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');

  const onlineSet = useMemo(() => new Set(onlineUserIds), [onlineUserIds]);

  const enrichedRooms = useMemo(() => {
    const q = query.trim().toLowerCase();

    return rooms
      .filter((r) => {
        const isLocked = Boolean(lockedChats[r.id]);
        return showLockedOnly ? isLocked : !isLocked;
      })
      .map((room) => {
        const msgs = messagesByRoom[room.id] || [];
        const lastMsg = msgs[msgs.length - 1];
        const unreadCount = msgs.filter(
          (m) => m.senderId !== account.id && !m.readBy.includes(account.id)
        ).length;

        let displayTitle = room.name;
        let avatarColor = room.avatarColor;
        let peerOnline = false;

        if (room.type === 'dm') {
          const peerId = room.memberIds.find((id) => id !== account.id);
          const peer = peerId ? users[peerId] : undefined;
          if (peer) {
            displayTitle = peer.displayName;
            avatarColor = peer.avatarColor;
            peerOnline = onlineSet.has(peer.id);
          }
        }

        const liveCallCount = (activeCalls[room.id] || []).length;
        const sortTime = lastMsg?.createdAt || room.createdAt;

        return {
          room,
          displayTitle,
          avatarColor,
          peerOnline,
          lastMsg,
          unreadCount,
          liveCallCount,
          sortTime,
          msgs,
        };
      })
      .filter((item) => {
        if (tab === 'groups' && item.room.type !== 'group' && item.room.type !== 'broadcast') return false;
        if (tab === 'unread' && item.unreadCount === 0) return false;
        if (tab === 'calls' && item.liveCallCount === 0) return false;

        if (!q) return true;
        if (item.displayTitle.toLowerCase().includes(q)) return true;
        return item.msgs.some(
          (m) => m.decrypted?.text && m.decrypted.text.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.liveCallCount > 0 && b.liveCallCount === 0) return -1;
        if (b.liveCallCount > 0 && a.liveCallCount === 0) return 1;
        return b.sortTime - a.sortTime;
      });
  }, [account.id, activeCalls, lockedChats, messagesByRoom, onlineSet, query, rooms, showLockedOnly, tab, users]);

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#111B21] border-r border-slate-200 dark:border-slate-800 select-none">
      {/* WhatsApp-style Header */}
      <div className="px-4 h-16 bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/aistudio/image_647ba41f.png"
            alt="Barta"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover shrink-0 md:hidden"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {showLockedOnly ? 'Locked Chats' : 'Barta'}
              </h1>
              {liteMode && (
                <Feather
                  className="w-3.5 h-3.5 text-[#00A884] shrink-0"
                  aria-label="Lite Mode active"
                />
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              @{account.handle} · {connected ? 'Connected' : 'Reconnecting'}
              {account.isCompanion ? ' · Companion' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <PWAInstallButton compact onOpenGuide={onOpenInstallGuide} className="md:hidden" />
          <button
            type="button"
            onClick={onOpenMetaAi}
            title="Ask Meta AI"
            aria-label="Ask Meta AI"
            className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <MetaAiRingIcon className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenNewDm}
            title="New chat or direct link"
            aria-label="New chat"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4.5 h-4.5" />
          </button>
          <button
            type="button"
            onClick={onOpenNewGroup}
            title="New group or broadcast list"
            aria-label="New group or broadcast list"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Users className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      {/* Search & Filter Tabs */}
      <div className="p-3 space-y-2.5 border-b border-slate-100 dark:border-slate-800/70 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or start new chat..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A884]/30"
          />
        </div>

        {!showLockedOnly && (
          <div className="grid grid-cols-4 gap-1 p-1 bg-[#F0F2F5] dark:bg-[#202C33] rounded-xl">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'unread', label: 'Unread' },
                { id: 'groups', label: 'Groups' },
                { id: 'calls', label: 'Calls' },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`h-7 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#111B21] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto slim-scroll">
        {!showLockedOnly && !query && tab === 'all' && (
          <button
            type="button"
            onClick={onOpenMetaAi}
            className="w-full px-4 py-3 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-[#202C33]/50 text-left cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-[#202C33] flex items-center justify-center shrink-0">
              <MetaAiRingIcon className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Meta AI
                </span>
                <span className="text-[11px] text-[#008069] dark:text-[#25D366] font-medium">
                  Assistant
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Ask questions, draft replies, or translate instantly
              </p>
            </div>
          </button>
        )}

        {enrichedRooms.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {showLockedOnly
                ? 'No locked chats yet'
                : query
                  ? 'No matching chats'
                  : 'No conversations here yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {showLockedOnly
                ? 'Lock any chat from its Security & Info panel to keep it behind a passcode.'
                : 'Start a direct encrypted chat, create a group, or launch a broadcast list.'}
            </p>
          </div>
        ) : (
          enrichedRooms.map((item) => {
            const { room, displayTitle, avatarColor, peerOnline, lastMsg, unreadCount, liveCallCount } = item;
            const isSelected = room.id === selectedRoomId;
            const typingIds = (typingByRoom[room.id] || []).filter((id) => id !== account.id);
            const readByPeer = lastMsg && lastMsg.readBy.some((id) => id !== account.id);

            let preview = 'Encrypted chat ready';
            if (typingIds.length > 0) {
              const typingName = users[typingIds[0]]?.displayName || 'Someone';
              preview = `${typingName} is typing...`;
            } else if (lastMsg) {
              if (lastMsg.deletedForEveryone) {
                preview = 'This message was deleted';
              } else if (lastMsg.viewOnce) {
                preview = 'View-once secret';
              } else if (lastMsg.decrypted) {
                if (lastMsg.decrypted.kind === 'image') preview = 'Photo';
                else if (lastMsg.decrypted.kind === 'video') preview = 'Video';
                else if (lastMsg.decrypted.kind === 'voice') preview = 'Voice message';
                else if (lastMsg.decrypted.kind === 'sticker') preview = 'Sticker';
                else if (lastMsg.decrypted.kind === 'contact') preview = `Contact · ${lastMsg.decrypted.contact?.displayName || ''}`;
                else if (lastMsg.decrypted.kind === 'location') preview = 'Location shared';
                else if (lastMsg.decrypted.kind === 'file') preview = `Document · ${lastMsg.decrypted.attachment?.name || ''}`;
                else preview = lastMsg.decrypted.text;
              } else if (lastMsg.decryptError) {
                preview = lastMsg.decryptError;
              }
            }

            return (
              <div
                key={room.id}
                className={`border-b border-slate-100 dark:border-slate-800/60 transition-colors ${
                  isSelected
                    ? 'bg-[#F0F2F5] dark:bg-[#2A3942]'
                    : 'hover:bg-slate-50 dark:hover:bg-[#202C33]/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectRoom(room.id)}
                  className="w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center text-white text-sm font-semibold"
                      style={{ backgroundColor: avatarColor }}
                    >
                      {room.type === 'self' ? (
                        <Bookmark className="w-4.5 h-4.5" />
                      ) : room.type === 'broadcast' ? (
                        <Radio className="w-4.5 h-4.5" />
                      ) : (
                        displayTitle.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    {room.type === 'dm' && peerOnline && (
                      <span
                        title="Online"
                        className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#25D366] ring-2 ring-white dark:ring-[#111B21]"
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {displayTitle}
                        </span>
                        {room.disappearingSeconds > 0 && (
                          <Timer className="w-3.5 h-3.5 text-[#00A884] shrink-0" />
                        )}
                        {lockedChats[room.id] && (
                          <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                        {formatShortTime(item.sortTime)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0">
                        {lastMsg &&
                          lastMsg.senderId === account.id &&
                          !lastMsg.deletedForEveryone &&
                          (readByPeer ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB] shrink-0" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ))}
                        <p
                          className={`text-xs truncate ${
                            typingIds.length > 0
                              ? 'text-[#00A884] font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {preview}
                        </p>
                      </div>
                      {unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#25D366] text-white text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {liveCallCount > 0 && (
                  <div className="px-4 pb-2.5 -mt-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-[#008069] dark:text-[#25D366] font-medium">
                      <Video className="w-3.5 h-3.5" />
                      <span>Live call · {liveCallCount}/8</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJoinCall(room.id, true)}
                      className="px-3 py-1 rounded-lg bg-[#00A884] hover:bg-[#008069] text-white text-xs font-medium cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-[#00A884]" />
          <span>End-to-end encrypted</span>
        </span>
        <span className="font-mono tabular-nums">{onlineUserIds.length} online</span>
      </div>
    </aside>
  );
};
