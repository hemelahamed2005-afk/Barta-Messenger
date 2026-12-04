import React, { useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Feather,
  Image as ImageIcon,
  KeyRound,
  Laptop,
  Link2,
  Lock,
  LogOut,
  Moon,
  Plus,
  Radio,
  Search,
  Shield,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  HydratedMessage,
  LinkedDevice,
  LocalAccount,
  NotificationSettings,
  PrivacySettings,
  UserProfile,
  VisibilityLevel,
  WallpaperId,
} from '../types.ts';

interface NewDmModalProps {
  account: LocalAccount;
  users: UserProfile[];
  onlineUserIds: string[];
  onStartDm: (userId: string) => void;
  onStartDmByHandle: (handle: string) => void;
  onJoinInvite: (code: string) => void;
  onClose: () => void;
}

export const NewDmModal: React.FC<NewDmModalProps> = ({
  account,
  users,
  onlineUserIds,
  onStartDm,
  onStartDmByHandle,
  onJoinInvite,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [directHandle, setDirectHandle] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [copiedMyLink, setCopiedMyLink] = useState(false);

  const onlineSet = new Set(onlineUserIds);
  const peers = users.filter(
    (u) =>
      u.id !== account.id &&
      (u.displayName.toLowerCase().includes(query.toLowerCase()) ||
        u.handle.toLowerCase().includes(query.toLowerCase()))
  );

  const myShareLink = `${window.location.origin}/?dm=${account.handle}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-5 h-14 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">New Chat &amp; Direct Link</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto slim-scroll">
          {/* Send without saving contact (WhatsApp API Link style) */}
          <div className="p-3.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#008069] dark:text-[#25D366]">
              <Link2 className="w-3.5 h-3.5" />
              <span>Message without saving contact</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={directHandle}
                onChange={(e) => setDirectHandle(e.target.value)}
                placeholder="@handle or wa.me/handle link..."
                className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-[#111B21] text-xs font-mono focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const extracted =
                    directHandle
                      .trim()
                      .split('dm=')
                      .pop()
                      ?.split('/')
                      .pop()
                      ?.replace(/^@/, '') || '';
                  if (extracted) {
                    onStartDmByHandle(extracted);
                    onClose();
                  }
                }}
                className="h-9 px-3.5 rounded-xl bg-[#00A884] text-white text-xs font-semibold cursor-pointer"
              >
                Open
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search contacts..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm focus:outline-none"
            />
          </div>

          <div className="max-h-44 overflow-y-auto slim-scroll divide-y divide-slate-100 dark:divide-slate-800">
            {peers.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500">
                No other contacts yet. Open a 2nd user tab below to test live chats and calls.
              </p>
            ) : (
              peers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    onStartDm(u.id);
                    onClose();
                  }}
                  className="w-full py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                      style={{ backgroundColor: u.avatarColor }}
                    >
                      {u.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{u.displayName}</div>
                      <div className="text-xs text-slate-500 truncate">
                        @{u.handle} · {onlineSet.has(u.id) ? 'Online' : 'Offline'}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#00A884] shrink-0">Chat</span>
                </button>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Join group by invite code
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Paste invite code or link..."
                className="flex-1 h-9 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-xs font-mono focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = inviteInput.trim().split('invite=').pop() || '';
                  if (clean) {
                    onJoinInvite(clean);
                    onClose();
                  }
                }}
                className="h-9 px-3.5 rounded-xl bg-[#00A884] text-white text-xs font-medium cursor-pointer"
              >
                Join
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(myShareLink).catch(() => {});
                setCopiedMyLink(true);
                setTimeout(() => setCopiedMyLink(false), 2000);
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {copiedMyLink ? <Check className="w-3.5 h-3.5 text-[#00A884]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedMyLink ? 'Copied API Link' : 'Copy My Chat Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                window.open(`${window.location.origin}/?session=new&dm=${account.handle}`, '_blank', 'noopener,noreferrer');
              }}
              className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open 2nd User Tab</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface NewGroupModalProps {
  account: LocalAccount;
  users: UserProfile[];
  onCreateGroup: (
    name: string,
    description: string,
    memberIds: string[],
    disappearingSeconds: number,
    roomType: 'group' | 'broadcast'
  ) => Promise<void>;
  onClose: () => void;
}

export const NewGroupModal: React.FC<NewGroupModalProps> = ({
  account,
  users,
  onCreateGroup,
  onClose,
}) => {
  const [roomType, setRoomType] = useState<'group' | 'broadcast'>('group');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [timerSec, setTimerSec] = useState(0);
  const [busy, setBusy] = useState(false);

  const otherUsers = users.filter((u) => u.id !== account.id);

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    await onCreateGroup(name.trim(), description.trim(), selectedIds, timerSec, roomType);
    setBusy(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-5 h-14 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {roomType === 'broadcast' ? (
              <Radio className="w-4 h-4 text-[#00A884]" />
            ) : (
              <Users className="w-4 h-4 text-[#00A884]" />
            )}
            <h3 className="text-sm font-semibold">
              {roomType === 'broadcast' ? 'New Broadcast List' : 'New Encrypted Group'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
            <button
              type="button"
              onClick={() => setRoomType('group')}
              className={`h-8 rounded-lg text-xs font-semibold cursor-pointer ${
                roomType === 'group' ? 'bg-white dark:bg-[#111B21] shadow-xs' : 'text-slate-500'
              }`}
            >
              Group Chat
            </button>
            <button
              type="button"
              onClick={() => setRoomType('broadcast')}
              className={`h-8 rounded-lg text-xs font-semibold cursor-pointer ${
                roomType === 'broadcast' ? 'bg-white dark:bg-[#111B21] shadow-xs' : 'text-slate-500'
              }`}
            >
              Broadcast List
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {roomType === 'broadcast' ? 'Broadcast list name' : 'Group subject'}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={roomType === 'broadcast' ? 'e.g. Client Updates' : 'e.g. Product Team'}
              className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Description (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Purpose or notes"
              className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Disappearing timer
            </label>
            <select
              value={timerSec}
              onChange={(e) => setTimerSec(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm focus:outline-none"
            >
              <option value={0}>Off</option>
              <option value={10}>10 seconds</option>
              <option value={300}>5 minutes</option>
              <option value={3600}>1 hour</option>
              <option value={86400}>24 hours</option>
              <option value={604800}>7 days</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Select {roomType === 'broadcast' ? 'recipients' : 'members'} ({selectedIds.length} selected)
            </label>
            <div className="max-h-36 overflow-y-auto slim-scroll border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {otherUsers.length === 0 ? (
                <p className="p-3 text-xs text-slate-500 text-center">
                  Create now and share the invite link after.
                </p>
              ) : (
                otherUsers.map((u) => {
                  const checked = selectedIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleMember(u.id)}
                      className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <span className="text-xs font-medium">
                        {u.displayName} <span className="text-slate-400">@{u.handle}</span>
                      </span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          checked
                            ? 'bg-[#00A884] border-[#00A884] text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="w-full h-11 rounded-xl bg-[#00A884] hover:bg-[#008069] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
          >
            {busy
              ? 'Encrypting keys...'
              : roomType === 'broadcast'
                ? 'Create Broadcast List'
                : 'Create Encrypted Group'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  account: LocalAccount;
  savedAccounts: LocalAccount[];
  liteMode: boolean;
  darkMode: boolean;
  wallpaper: WallpaperId;
  notifications: NotificationSettings;
  onToggleLite: () => void;
  onToggleDark: () => void;
  onChangeWallpaper: (w: WallpaperId) => void;
  onChangeNotifications: (n: NotificationSettings) => void;
  onUpdateProfile: (displayName: string, bio: string, privacy: PrivacySettings) => void;
  onSetTwoFactorPin: (pin: string | undefined) => void;
  onSwitchAccount: (accountId: string) => void;
  onAddSecondAccount: (displayName: string, handle: string) => Promise<unknown>;
  onOpenInstallGuide: () => void;
  onLogout: () => void;
  onClose: () => void;
}

const WALLPAPERS: Array<{ id: WallpaperId; label: string; swatch: string }> = [
  { id: 'doodle', label: 'Default', swatch: '#EFEAE2' },
  { id: 'classic', label: 'Sand', swatch: '#E5DDD5' },
  { id: 'sage', label: 'Sage', swatch: '#E4EFE9' },
  { id: 'ocean', label: 'Ocean', swatch: '#E3EDF4' },
  { id: 'midnight', label: 'Slate', swatch: '#E8EAEF' },
  { id: 'sunset', label: 'Warm', swatch: '#F4EBE4' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  account,
  savedAccounts,
  liteMode,
  darkMode,
  wallpaper,
  notifications,
  onToggleLite,
  onToggleDark,
  onChangeWallpaper,
  onChangeNotifications,
  onUpdateProfile,
  onSetTwoFactorPin,
  onSwitchAccount,
  onAddSecondAccount,
  onOpenInstallGuide,
  onLogout,
  onClose,
}) => {
  const [tab, setTab] = useState<'profile' | 'privacy' | 'appearance' | 'accounts'>('profile');
  const [displayName, setDisplayName] = useState(account.displayName);
  const [bio, setBio] = useState(account.bio);
  const [privacy, setPrivacy] = useState<PrivacySettings>(
    account.privacy || { lastSeen: 'everyone', profilePhoto: 'everyone', readReceipts: true }
  );
  const [twoFaPin, setTwoFaPin] = useState(account.twoFactorPin || '');
  const [newAccName, setNewAccName] = useState('');
  const [newAccHandle, setNewAccHandle] = useState('');
  const [saved, setSaved] = useState(false);

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(account, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barta-identity-${account.handle}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-5 h-14 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Settings &amp; Account Center</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-4 text-xs font-semibold">
          {(
            [
              { id: 'profile', label: 'Profile' },
              { id: 'privacy', label: 'Privacy & 2FA' },
              { id: 'appearance', label: 'Wallpaper & Alerts' },
              { id: 'accounts', label: 'Accounts' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-[#00A884] text-[#008069] dark:text-[#25D366]'
                  : 'border-transparent text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto slim-scroll">
          {tab === 'profile' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Display name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">About / Bio</label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateProfile(displayName, bio, privacy);
                  setSaved(true);
                  setTimeout(() => setSaved(false), 1800);
                }}
                className="h-9 px-4 rounded-xl bg-[#00A884] text-white text-xs font-semibold cursor-pointer"
              >
                {saved ? 'Saved' : 'Save Profile'}
              </button>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
                  <div>
                    <div className="text-xs font-semibold">Windows PC &amp; Play Store App</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Install as a standalone desktop/mobile app or build store packages.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenInstallGuide();
                    }}
                    className="h-8 px-3 rounded-lg bg-[#00A884] hover:bg-[#008069] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Install / Export
                  </button>
                </div>
                <div className="text-[11px] font-medium text-slate-500 pt-1">
                  Identity Fingerprint
                </div>
                <div className="p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] font-mono text-[11px] leading-relaxed tabular-nums">
                  {account.identityFingerprint}
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={exportBackup}
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Key Backup</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="h-9 px-3 rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Remove Account</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-3">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Shield className="w-4 h-4 text-[#00A884]" />
                  <span>Privacy Controls</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span>Last seen &amp; online visibility</span>
                  <select
                    value={privacy.lastSeen}
                    onChange={(e) => {
                      const next = { ...privacy, lastSeen: e.target.value as VisibilityLevel };
                      setPrivacy(next);
                      onUpdateProfile(displayName, bio, next);
                    }}
                    className="h-9 px-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] focus:outline-none"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="contacts">Contacts</option>
                    <option value="nobody">Nobody</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span>Profile photo &amp; bio visibility</span>
                  <select
                    value={privacy.profilePhoto}
                    onChange={(e) => {
                      const next = { ...privacy, profilePhoto: e.target.value as VisibilityLevel };
                      setPrivacy(next);
                      onUpdateProfile(displayName, bio, next);
                    }}
                    className="h-9 px-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] focus:outline-none"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="contacts">Contacts</option>
                    <option value="nobody">Nobody</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = { ...privacy, readReceipts: !privacy.readReceipts };
                    setPrivacy(next);
                    onUpdateProfile(displayName, bio, next);
                  }}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-left">Read receipts</div>
                    <div className="text-[11px] text-slate-500">
                      Turn off to stop sending or viewing blue double-check receipts
                    </div>
                  </div>
                  <span className="font-semibold text-[#00A884]">
                    {privacy.readReceipts ? 'On' : 'Off'}
                  </span>
                </button>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <KeyRound className="w-4 h-4 text-[#00A884]" />
                  <span>Two-Step Verification (2FA PIN)</span>
                </div>
                <p className="text-slate-500">
                  Require a 6-digit PIN whenever opening this account on your device.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    maxLength={6}
                    value={twoFaPin}
                    onChange={(e) => setTwoFaPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit PIN"
                    className="flex-1 h-9 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] font-mono focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (twoFaPin.length === 6) onSetTwoFactorPin(twoFaPin);
                    }}
                    disabled={twoFaPin.length !== 6}
                    className="h-9 px-3 rounded-xl bg-[#00A884] disabled:opacity-50 text-white font-semibold cursor-pointer"
                  >
                    Save PIN
                  </button>
                  {account.twoFactorPin && (
                    <button
                      type="button"
                      onClick={() => {
                        setTwoFaPin('');
                        onSetTwoFactorPin(undefined);
                      }}
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-red-600 cursor-pointer"
                    >
                      Disable
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'appearance' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <ImageIcon className="w-4 h-4 text-[#00A884]" />
                  <span>Chat Wallpaper</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {WALLPAPERS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onChangeWallpaper(w.id)}
                      className={`p-2.5 rounded-xl border text-center cursor-pointer ${
                        wallpaper === w.id
                          ? 'border-[#00A884] ring-2 ring-[#00A884]/30'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div
                        className="w-full h-8 rounded-lg mb-1.5 border border-black/5"
                        style={{ backgroundColor: w.swatch }}
                      />
                      <span className="font-medium">{w.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Bell className="w-4 h-4 text-[#00A884]" />
                  <span>Notifications &amp; Lite Mode</span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onChangeNotifications({ ...notifications, sounds: !notifications.sounds })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span>Message chimes</span>
                  <span className="font-semibold text-[#00A884]">
                    {notifications.sounds ? 'On' : 'Muted'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!notifications.desktop && typeof Notification !== 'undefined') {
                      await Notification.requestPermission();
                    }
                    onChangeNotifications({ ...notifications, desktop: !notifications.desktop });
                  }}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span>Desktop alerts</span>
                  <span className="font-semibold text-[#00A884]">
                    {notifications.desktop ? 'On' : 'Off'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleLite}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Feather className="w-4 h-4 text-[#00A884]" />
                    <span>Lite Data Mode (720px photo compression)</span>
                  </span>
                  <span className="font-semibold text-[#00A884]">{liteMode ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleDark}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4" />}
                    <span>Theme</span>
                  </span>
                  <span className="font-semibold">{darkMode ? 'Dark' : 'Light'}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'accounts' && (
            <div className="space-y-4 text-xs">
              <p className="text-slate-500">
                Run multiple accounts (e.g. Personal + Work) on this device and switch instantaneously.
              </p>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {savedAccounts.map((acc) => {
                  const active = acc.id === account.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        if (!active) {
                          onSwitchAccount(acc.id);
                          onClose();
                        }
                      }}
                      className="w-full p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center text-white font-semibold"
                          style={{ backgroundColor: acc.avatarColor }}
                        >
                          {acc.displayName.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold">{acc.displayName}</div>
                          <div className="text-[11px] text-slate-500">@{acc.handle}</div>
                        </div>
                      </div>
                      {active ? (
                        <span className="text-[#00A884] font-semibold">Active</span>
                      ) : (
                        <span className="text-slate-400">Switch</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newAccName.trim() || !newAccHandle.trim()) return;
                  await onAddSecondAccount(newAccName.trim(), newAccHandle.trim());
                  setNewAccName('');
                  setNewAccHandle('');
                  onClose();
                }}
                className="p-3.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-2.5"
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[#00A884]" />
                  <span>Add second account (e.g. Work)</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newAccName}
                    onChange={(e) => setNewAccName(e.target.value)}
                    placeholder="Display name"
                    className="h-9 px-3 rounded-xl bg-white dark:bg-[#111B21] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newAccHandle}
                    onChange={(e) => setNewAccHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))}
                    placeholder="@work_handle"
                    className="h-9 px-3 rounded-xl bg-white dark:bg-[#111B21] font-mono focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full h-9 rounded-xl bg-[#00A884] text-white font-semibold cursor-pointer"
                >
                  Create &amp; Switch Account
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface LinkedDevicesPanelProps {
  linkedDevices: LinkedDevice[];
  linkCodeState: { code: string; expiresAt: number } | null;
  onGenerateCode: () => void;
  onUnlinkDevice: (deviceId: string) => void;
}

export const LinkedDevicesPanel: React.FC<LinkedDevicesPanelProps> = ({
  linkedDevices,
  linkCodeState,
  onGenerateCode,
  onUnlinkDevice,
}) => {
  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111B21]">
      <div className="px-4 h-16 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <h2 className="text-lg font-semibold">Linked Devices</h2>
        <span className="text-xs text-slate-500 tabular-nums">{linkedDevices.length}/4 linked</span>
      </div>

      <div className="flex-1 overflow-y-auto slim-scroll p-4 space-y-5">
        <div className="p-4 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-3">
          <div className="flex items-center gap-2.5">
            <Laptop className="w-5 h-5 text-[#00A884]" />
            <div className="text-sm font-semibold">Companion Mode (Up to 4 Devices)</div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Link another browser or device. Companion devices sync your E2EE keys securely and operate independently even when this primary device is offline.
          </p>

          {linkCodeState ? (
            <div className="p-4 rounded-xl bg-white dark:bg-[#111B21] border border-[#00A884]/40 text-center space-y-1.5">
              <div className="text-[11px] text-slate-500">Enter this 6-digit code on your companion device</div>
              <div className="text-2xl font-bold font-mono tracking-[0.35em] text-[#008069] dark:text-[#25D366]">
                {linkCodeState.code}
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onGenerateCode}
                className="flex-1 h-9 rounded-xl bg-[#00A884] hover:bg-[#008069] text-white text-xs font-semibold cursor-pointer"
              >
                Link a Device
              </button>
              <button
                type="button"
                onClick={() => window.open(`${window.location.origin}/?companion=1`, '_blank', 'noopener,noreferrer')}
                className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium cursor-pointer"
              >
                Open Companion Tab
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-500">Active Companion Sessions</div>
          {linkedDevices.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No companion devices linked yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {linkedDevices.map((d) => (
                <div key={d.deviceId} className="p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{d.label}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      Last active {new Date(d.lastActive).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnlinkDevice(d.deviceId)}
                    title="Unlink device"
                    className="h-8 px-2.5 rounded-lg text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Log out</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface CipherInspectorModalProps {
  message: HydratedMessage;
  onClose: () => void;
}

export const CipherInspectorModal: React.FC<CipherInspectorModalProps> = ({
  message,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-5 h-14 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#00A884]" />
            <h3 className="text-sm font-semibold">Zero-Knowledge Wire Payload</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <p className="text-slate-500 dark:text-slate-400">
            Exact AES-GCM-256 encrypted payload relayed through the server.
          </p>
          <div className="space-y-1">
            <div className="font-semibold">Key Scheme</div>
            <div className="p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] font-mono">
              {message.keyScheme} · AES-GCM-256
            </div>
          </div>
          <div className="space-y-1">
            <div className="font-semibold">96-bit IV (Base64)</div>
            <div className="p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] font-mono break-all">
              {message.ivB64 || 'burned / deleted'}
            </div>
          </div>
          <div className="space-y-1">
            <div className="font-semibold">Ciphertext (Base64)</div>
            <div className="p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] font-mono break-all max-h-40 overflow-y-auto slim-scroll">
              {message.ciphertextB64 || 'burned / deleted'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ViewOnceModalProps {
  message: HydratedMessage;
  onCloseAndBurn: () => void;
}

export const ViewOnceModal: React.FC<ViewOnceModalProps> = ({
  message,
  onCloseAndBurn,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111B21] text-white border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 h-14 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#25D366]">
            <Eye className="w-4 h-4" />
            <h3 className="text-sm font-semibold">
              View-Once {message.decrypted?.kind === 'voice' ? 'Audio' : 'Message'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCloseAndBurn}
            className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium cursor-pointer"
          >
            Close &amp; Burn
          </button>
        </div>

        <div className="p-6 space-y-4">
          {message.decrypted?.kind === 'image' && message.decrypted.attachment && (
            <img
              src={message.decrypted.attachment.dataUrl}
              alt="View-once secret"
              referrerPolicy="no-referrer"
              className="w-full max-h-80 object-contain rounded-xl bg-black"
            />
          )}
          {message.decrypted?.kind === 'voice' && message.decrypted.attachment && (
            <audio
              controls
              autoPlay
              onEnded={onCloseAndBurn}
              src={message.decrypted.attachment.dataUrl}
              className="w-full"
            />
          )}
          {message.decrypted?.text && (
            <p className="text-base leading-relaxed whitespace-pre-wrap break-words">
              {message.decrypted.text}
            </p>
          )}
          <p className="text-xs text-slate-400 pt-2 border-t border-slate-800">
            This {message.decrypted?.kind === 'voice' ? 'audio note' : 'message'} burns from both server and local storage immediately after playing/closing.
          </p>
        </div>
      </div>
    </div>
  );
};
