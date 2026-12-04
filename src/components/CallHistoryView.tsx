import React from 'react';
import { Phone, PhoneIncoming, PhoneOutgoing, Video } from 'lucide-react';
import type { CallLog, CallParticipant, LocalAccount, Room, UserProfile } from '../types.ts';

interface CallHistoryViewProps {
  account: LocalAccount;
  rooms: Record<string, Room>;
  users: Record<string, UserProfile>;
  callLogs: CallLog[];
  activeCalls: Record<string, CallParticipant[]>;
  onStartCall: (roomId: string, withVideo: boolean) => void;
}

export const CallHistoryView: React.FC<CallHistoryViewProps> = ({
  account,
  rooms,
  users,
  callLogs,
  activeCalls,
  onStartCall,
}) => {
  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111B21]">
      <div className="px-4 h-16 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Calls</h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">Up to 8 participants</span>
      </div>

      <div className="flex-1 overflow-y-auto slim-scroll divide-y divide-slate-100 dark:divide-slate-800/70">
        {Object.entries(activeCalls).map(([roomId, participants]) => {
          const room = rooms[roomId];
          if (!room) return null;
          return (
            <div key={`live_${roomId}`} className="p-4 bg-emerald-50/60 dark:bg-emerald-950/20 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#008069] dark:text-[#25D366] truncate">
                  {room.name} · Live call
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {participants.length} active participant{participants.length === 1 ? '' : 's'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onStartCall(roomId, true)}
                className="px-3.5 py-1.5 rounded-xl bg-[#00A884] text-white text-xs font-semibold cursor-pointer"
              >
                Join
              </button>
            </div>
          );
        })}

        {callLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No encrypted voice or video calls yet. Start a call from any DM or group chat.
          </div>
        ) : (
          callLogs.map((log) => {
            const room = rooms[log.roomId];
            const isOutgoing = log.callerId === account.id;
            const peerId =
              room?.type === 'dm'
                ? room.memberIds.find((id) => id !== account.id)
                : undefined;
            const title =
              peerId && users[peerId]
                ? users[peerId].displayName
                : room?.name || 'Encrypted Call';

            const durationSec = log.endedAt
              ? Math.max(1, Math.round((log.endedAt - log.startedAt) / 1000))
              : null;

            return (
              <div key={log.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#202C33] flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                    {isOutgoing ? (
                      <PhoneOutgoing className="w-4 h-4 text-[#00A884]" />
                    ) : (
                      <PhoneIncoming className="w-4 h-4 text-sky-600" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {isOutgoing ? 'Outgoing' : 'Incoming'} ·{' '}
                      {new Date(log.startedAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {durationSec !== null ? ` · ${durationSec}s` : ' · Live'}
                    </div>
                  </div>
                </div>

                {room && (
                  <button
                    type="button"
                    onClick={() => onStartCall(room.id, log.videoEnabled)}
                    title={log.videoEnabled ? 'Call back with video' : 'Call back with voice'}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-[#00A884] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    {log.videoEnabled ? <Video className="w-4.5 h-4.5" /> : <Phone className="w-4.5 h-4.5" />}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
