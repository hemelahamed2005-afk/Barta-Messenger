import React from 'react';
import { Star } from 'lucide-react';
import type { HydratedMessage, Room, UserProfile } from '../types.ts';

interface StarredMessagesViewProps {
  rooms: Record<string, Room>;
  users: Record<string, UserProfile>;
  messagesByRoom: Record<string, HydratedMessage[]>;
  starredIds: string[];
  onJumpToRoom: (roomId: string) => void;
  onUnstar: (messageId: string) => void;
}

export const StarredMessagesView: React.FC<StarredMessagesViewProps> = ({
  rooms,
  users,
  messagesByRoom,
  starredIds,
  onJumpToRoom,
  onUnstar,
}) => {
  const starredSet = new Set(starredIds);
  const items: Array<{ room: Room; msg: HydratedMessage }> = [];

  for (const [roomId, list] of Object.entries(messagesByRoom)) {
    const room = rooms[roomId];
    if (!room) continue;
    for (const msg of list) {
      if (starredSet.has(msg.id) && !msg.deletedForEveryone) {
        items.push({ room, msg });
      }
    }
  }
  items.sort((a, b) => b.msg.createdAt - a.msg.createdAt);

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111B21]">
      <div className="px-4 h-16 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Starred messages
        </h2>
        <span className="text-xs text-slate-500 tabular-nums">{items.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto slim-scroll divide-y divide-slate-100 dark:divide-slate-800/70">
        {items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Star important messages inside any chat for instant access here.
          </div>
        ) : (
          items.map(({ room, msg }) => {
            const sender = users[msg.senderId]?.displayName || 'Sender';
            return (
              <div key={msg.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                    {sender} · {room.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUnstar(msg.id)}
                    title="Remove star"
                    className="text-amber-500 hover:opacity-75 cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToRoom(room.id)}
                  className="w-full text-left text-sm text-slate-800 dark:text-slate-100 line-clamp-3 cursor-pointer"
                >
                  {msg.decrypted?.text || `[${msg.decrypted?.kind || 'Encrypted media'}]`}
                </button>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {new Date(msg.createdAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
