import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Lock,
  ShieldCheck,
  Timer,
  Unlock,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import type { LocalAccount, Room, UserProfile } from '../types.ts';
import { computeSafetyNumber } from '../lib/crypto.ts';
import { formatTimerLabel } from '../lib/media.ts';

interface SecurityDrawerProps {
  account: LocalAccount;
  room: Room;
  users: Record<string, UserProfile>;
  isChatLocked: boolean;
  onLockChat: (roomId: string, pin: string) => void;
  onUnlockChatPermanent: (roomId: string) => void;
  onUpdateGroupSettings: (
    roomId: string,
    updates: { adminOnlyMessaging?: boolean }
  ) => void;
  onToggleGroupAdmin: (roomId: string, targetUserId: string) => void;
  onRemoveGroupMember: (roomId: string, targetUserId: string) => void;
  onClose: () => void;
  onSetTimer: (roomId: string, seconds: number) => void;
}

const TIMER_PRESETS = [
  { label: 'Off', seconds: 0 },
  { label: '10 seconds', seconds: 10 },
  { label: '5 minutes', seconds: 300 },
  { label: '1 hour', seconds: 3600 },
  { label: '24 hours', seconds: 86400 },
  { label: '7 days', seconds: 604800 },
];

export const SecurityDrawer: React.FC<SecurityDrawerProps> = ({
  account,
  room,
  users,
  isChatLocked,
  onLockChat,
  onUnlockChatPermanent,
  onUpdateGroupSettings,
  onToggleGroupAdmin,
  onRemoveGroupMember,
  onClose,
  onSetTimer,
}) => {
  const [safetyNumber, setSafetyNumber] = useState<string>('Computing...');
  const [verified, setVerified] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [showLockInput, setShowLockInput] = useState(false);

  const peer =
    room.type === 'dm'
      ? users[room.memberIds.find((id) => id !== account.id) || '']
      : undefined;

  const amGroupAdmin = room.type === 'group' && room.adminIds.includes(account.id);

  useEffect(() => {
    let active = true;
    const targetPub = peer ? peer.publicKeyJwk : account.publicKeyJwk;
    computeSafetyNumber(account.publicKeyJwk, targetPub).then((num) => {
      if (active) setSafetyNumber(num);
    });
    return () => {
      active = false;
    };
  }, [account.publicKeyJwk, peer]);

  const inviteUrl = room.inviteCode
    ? `${window.location.origin}/?invite=${room.inviteCode}`
    : '';

  const copyInvite = () => {
    if (!inviteUrl) return;
    navigator.clipboard.writeText(inviteUrl).catch(() => {});
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  return (
    <aside className="w-full sm:w-96 bg-white dark:bg-[#111B21] border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shrink-0 z-30">
      <div className="h-16 px-4 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <h3 className="text-sm font-semibold">Chat Info &amp; Privacy</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4.5 h-4.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto slim-scroll p-5 space-y-6">
        <div className="flex items-center gap-3.5 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-white font-semibold shrink-0"
            style={{ backgroundColor: peer ? peer.avatarColor : room.avatarColor }}
          >
            {(peer ? peer.displayName : room.name).slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-base font-semibold truncate">
              {peer ? peer.displayName : room.name}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {peer ? `@${peer.handle} · ${peer.bio}` : room.description}
            </p>
          </div>
        </div>

        {/* Chat Lock */}
        <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              {isChatLocked ? (
                <Lock className="w-4 h-4 text-[#00A884]" />
              ) : (
                <Unlock className="w-4 h-4 text-slate-500" />
              )}
              <span>Chat Lock</span>
            </div>
            <span className="text-xs text-slate-500">{isChatLocked ? 'Locked' : 'Off'}</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Keep this chat hidden inside the Locked Chats folder behind a 4-digit passcode.
          </p>

          {isChatLocked ? (
            <button
              type="button"
              onClick={() => onUnlockChatPermanent(room.id)}
              className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Remove Chat Lock
            </button>
          ) : showLockInput ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (/^\d{4}$/.test(pinInput)) {
                  onLockChat(room.id, pinInput);
                  setPinInput('');
                  setShowLockInput(false);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="password"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4-digit PIN"
                className="flex-1 h-9 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] font-mono text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={pinInput.length !== 4}
                className="h-9 px-3 rounded-xl bg-[#00A884] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                Lock
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowLockInput(true)}
              className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Lock This Chat
            </button>
          )}
        </div>

        {/* Cryptographic Verification */}
        <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Lock className="w-4 h-4 text-[#00A884]" />
              <span>Encryption</span>
            </div>
            <span className="text-xs text-[#008069] dark:text-[#25D366] font-medium">
              {verified ? 'Verified' : 'Active'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-1.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              60-digit SHA-256 Safety Number
            </div>
            <div className="font-mono text-xs leading-relaxed tracking-wider tabular-nums">
              {safetyNumber}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setVerified((v) => !v)}
            className={`w-full h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
              verified
                ? 'bg-[#00A884] text-white'
                : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{verified ? 'Safety Number Verified' : 'Mark Verified'}</span>
          </button>
        </div>

        {/* Disappearing Messages */}
        <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Timer className="w-4 h-4 text-[#00A884]" />
              <span>Disappearing Messages</span>
            </div>
            <span className="text-xs text-slate-500">
              {formatTimerLabel(room.disappearingSeconds)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {TIMER_PRESETS.map((opt) => (
              <button
                key={opt.seconds}
                type="button"
                onClick={() => onSetTimer(room.id, opt.seconds)}
                className={`h-9 px-3 rounded-xl text-xs font-medium border cursor-pointer ${
                  room.disappearingSeconds === opt.seconds
                    ? 'bg-[#00A884] border-[#00A884] text-white'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Group Admin Controls & Members */}
        {(room.type === 'group' || room.type === 'broadcast') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Users className="w-4 h-4 text-[#00A884]" />
                <span>
                  {room.type === 'broadcast' ? 'Recipients' : 'Members'} ({room.memberIds.length})
                </span>
              </div>
              {room.inviteCode && (
                <button
                  type="button"
                  onClick={copyInvite}
                  className="text-xs font-medium text-[#008069] dark:text-[#25D366] flex items-center gap-1 hover:underline cursor-pointer"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedInvite ? 'Copied Link' : 'Copy Invite'}</span>
                </button>
              )}
            </div>

            {amGroupAdmin && (
              <button
                type="button"
                onClick={() =>
                  onUpdateGroupSettings(room.id, {
                    adminOnlyMessaging: !room.adminOnlyMessaging,
                  })
                }
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span className="font-medium">Only admins can send messages</span>
                <span className="font-semibold text-[#00A884]">
                  {room.adminOnlyMessaging ? 'On' : 'Off'}
                </span>
              </button>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {room.memberIds.map((mid) => {
                const member = users[mid];
                const isMe = mid === account.id;
                const isAdmin = room.adminIds.includes(mid);
                return (
                  <div key={mid} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                        style={{ backgroundColor: member?.avatarColor || '#00A884' }}
                      >
                        {(member?.displayName || 'U').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {member?.displayName || mid} {isMe ? '(You)' : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          @{member?.handle || 'member'}
                          {isAdmin && room.type === 'group' ? ' · Admin' : ''}
                        </div>
                      </div>
                    </div>

                    {amGroupAdmin && !isMe && room.type === 'group' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleGroupAdmin(room.id, mid)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {isAdmin ? 'Dismiss' : 'Make Admin'}
                        </button>
                        <button
                          type="button"
                          title="Remove from group"
                          onClick={() => onRemoveGroupMember(room.id, mid)}
                          className="w-7 h-7 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 flex items-center justify-center cursor-pointer"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
