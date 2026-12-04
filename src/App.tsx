import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CircleDashed,
  KeyRound,
  Lock,
  MessageSquare,
  Phone,
  PhoneOff,
  Settings,
  Timer,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useMessenger } from './hooks/useMessenger.ts';
import { useGroupCall } from './hooks/useGroupCall.ts';
import { OnboardingView } from './components/OnboardingView.tsx';
import { MetaAiRingIcon, NavRail, type NavSection } from './components/NavRail.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { ChatThread } from './components/ChatThread.tsx';
import { MetaAiChat } from './components/MetaAiChat.tsx';
import { StatusView } from './components/StatusView.tsx';
import { CallHistoryView } from './components/CallHistoryView.tsx';
import { StarredMessagesView } from './components/StarredMessagesView.tsx';
import { GroupVideoCallStage } from './components/GroupVideoCallStage.tsx';
import { SecurityDrawer } from './components/SecurityDrawer.tsx';
import {
  CipherInspectorModal,
  LinkedDevicesPanel,
  NewDmModal,
  NewGroupModal,
  SettingsModal,
  ViewOnceModal,
} from './components/Modals.tsx';
import {
  InstallGuideModal,
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallModal.tsx';
import {
  cacheMessagesLocally,
  clearLocalDb,
  deleteLocalMessages,
  purgeExpiredLocalMessages,
} from './lib/localDb.ts';
import type {
  AiChatMessage,
  HydratedMessage,
  NotificationSettings,
  WallpaperId,
} from './types.ts';

export default function App() {
  const [darkMode, setDarkMode] = useState(
    () => window.localStorage.getItem('sable_theme') === 'dark'
  );
  const [liteMode, setLiteMode] = useState(
    () => window.localStorage.getItem('sable_lite_mode') !== 'false'
  );
  const [wallpaper, setWallpaper] = useState<WallpaperId>(
    () => (window.localStorage.getItem('sable_wallpaper') as WallpaperId) || 'doodle'
  );
  const [notifications, setNotifications] = useState<NotificationSettings>(() => {
    try {
      const raw = window.localStorage.getItem('sable_notifications');
      if (raw) return JSON.parse(raw) as NotificationSettings;
    } catch {
      // ignore
    }
    return { sounds: true, desktop: false, previews: true };
  });

  const messenger = useMessenger(notifications);
  const groupCall = useGroupCall({
    myUserId: messenger.account?.id || null,
    sendWs: messenger.sendWs,
    addSignalListener: messenger.addSignalListener,
  });

  const [navSection, setNavSection] = useState<NavSection>('chats');
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [showMetaAiPane, setShowMetaAiPane] = useState(false);
  const [showSecurityDrawer, setShowSecurityDrawer] = useState(false);
  const [showNewDm, setShowNewDm] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [inspectedMessage, setInspectedMessage] = useState<HydratedMessage | null>(null);
  const [viewOnceMessage, setViewOnceMessage] = useState<HydratedMessage | null>(null);

  // 2FA & Chat Lock states
  const [twoFaUnlocked, setTwoFaUnlocked] = useState(false);
  const [twoFaInput, setTwoFaInput] = useState('');
  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const [pendingLockedRoomId, setPendingLockedRoomId] = useState<string | null>(null);
  const [chatLockPinInput, setChatLockPinInput] = useState('');
  const [chatLockError, setChatLockError] = useState<string | null>(null);

  // Meta AI chat state
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiBusy, setAiBusy] = useState(false);

  const handledUrlParams = useRef(false);
  const initialInviteCode = useMemo(
    () => new URLSearchParams(window.location.search).get('invite'),
    []
  );

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    window.localStorage.setItem('sable_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    window.localStorage.setItem('sable_lite_mode', liteMode ? 'true' : 'false');
  }, [liteMode]);

  useEffect(() => {
    window.localStorage.setItem('sable_wallpaper', wallpaper);
  }, [wallpaper]);

  useEffect(() => {
    window.localStorage.setItem('sable_notifications', JSON.stringify(notifications));
  }, [notifications]);

  // Reset 2FA unlock when switching accounts
  useEffect(() => {
    setTwoFaUnlocked(false);
    setTwoFaInput('');
    setTwoFaError(null);
  }, [messenger.account?.id]);

  // Auto-select newly created room
  useEffect(() => {
    if (messenger.lastUpsertedRoomId) {
      setSelectedRoomId(messenger.lastUpsertedRoomId);
      setShowMetaAiPane(false);
      setNavSection('chats');
      messenger.clearLastUpsertedRoomId();
    }
  }, [messenger]);

  // Select self room by default when rooms load
  const roomList = useMemo(() => Object.values(messenger.rooms), [messenger.rooms]);
  useEffect(() => {
    if (!selectedRoomId && !showMetaAiPane && roomList.length > 0 && messenger.account) {
      const unlocked = roomList.filter((r) => !messenger.lockedChats[r.id]);
      const selfRoom = unlocked.find((r) => r.type === 'self') || unlocked[0];
      if (selfRoom) setSelectedRoomId(selfRoom.id);
    }
  }, [messenger.account, messenger.lockedChats, roomList, selectedRoomId, showMetaAiPane]);

  const { connected, account, users, joinByInviteCode, createDmByHandle } = messenger;
  useEffect(() => {
    if (!connected || !account || handledUrlParams.current) return;
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('invite');
    const dmHandle = params.get('dm') || params.get('send');

    if (invite) {
      handledUrlParams.current = true;
      joinByInviteCode(invite);
      return;
    }

    if (dmHandle) {
      handledUrlParams.current = true;
      createDmByHandle(dmHandle);
    }
  }, [account, connected, createDmByHandle, joinByInviteCode, users]);

  // Keep IndexedDB local cache synchronized and purge expired messages every 2s
  useEffect(() => {
    const allMsgs = Object.values(messenger.messagesByRoom).flat();
    if (allMsgs.length > 0) {
      cacheMessagesLocally(
        allMsgs.map(({ decrypted: _d, decryptError: _e, ...raw }) => raw)
      ).catch(() => {});
    }
  }, [messenger.messagesByRoom]);

  useEffect(() => {
    const id = setInterval(() => {
      purgeExpiredLocalMessages().catch(() => {});
    }, 2000);
    return () => clearInterval(id);
  }, []);

  const callMetaAi = useCallback(
    async (prompt: string): Promise<string> => {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          history: aiMessages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Meta AI request failed.');
      }
      return data.text || '';
    },
    [aiMessages]
  );

  const handleMetaAiSend = useCallback(
    async (prompt: string) => {
      const userMsg: AiChatMessage = {
        id: `ai_u_${Date.now()}`,
        role: 'user',
        text: prompt,
        createdAt: Date.now(),
      };
      setAiMessages((prev) => [...prev, userMsg]);
      setAiBusy(true);

      try {
        const reply = await callMetaAi(prompt);
        setAiMessages((prev) => [
          ...prev,
          { id: `ai_a_${Date.now()}`, role: 'assistant', text: reply, createdAt: Date.now() },
        ]);
      } catch (err) {
        setAiMessages((prev) => [
          ...prev,
          {
            id: `ai_e_${Date.now()}`,
            role: 'assistant',
            text: err instanceof Error ? err.message : 'Unable to reach Meta AI.',
            createdAt: Date.now(),
            error: true,
          },
        ]);
      } finally {
        setAiBusy(false);
      }
    },
    [callMetaAi]
  );

  const handleSelectRoom = (roomId: string) => {
    if (messenger.lockedChats[roomId]) {
      setPendingLockedRoomId(roomId);
      setChatLockPinInput('');
      setChatLockError(null);
      return;
    }
    setShowMetaAiPane(false);
    setSelectedRoomId(roomId);
    setShowSecurityDrawer(false);
  };

  if (!messenger.account) {
    return (
      <>
        <OfflineIndicator />
        <OnboardingView
          onRegister={messenger.registerAccount}
          onImportBackup={messenger.importAccountBackup}
          onClaimCompanion={messenger.claimCompanionLink}
          onOpenInstallGuide={() => setShowInstallGuide(true)}
          inviteCode={initialInviteCode}
        />
        {showInstallGuide && <InstallGuideModal onClose={() => setShowInstallGuide(false)} />}
      </>
    );
  }

  // Two-Step Verification (2FA PIN) Gate
  if (messenger.account.twoFactorPin && !twoFaUnlocked) {
    return (
      <div className="h-screen w-screen bg-[#F0F2F5] dark:bg-[#0B141A] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (twoFaInput === messenger.account?.twoFactorPin) {
              setTwoFaUnlocked(true);
              setTwoFaError(null);
            } else {
              setTwoFaError('Incorrect 2FA PIN.');
            }
          }}
          className="w-full max-w-sm bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 text-center"
        >
          <div className="w-12 h-12 mx-auto rounded-full bg-[#00A884]/15 text-[#00A884] flex items-center justify-center">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold">Two-Step Verification</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Enter the 6-digit PIN for @{messenger.account.handle}
            </p>
          </div>
          <input
            type="password"
            maxLength={6}
            autoFocus
            value={twoFaInput}
            onChange={(e) => setTwoFaInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••••"
            className="w-full h-11 px-4 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-center text-lg font-mono tracking-[0.4em] focus:outline-none"
          />
          {twoFaError && <p className="text-xs text-red-600">{twoFaError}</p>}
          <button
            type="submit"
            className="w-full h-10 rounded-xl bg-[#00A884] hover:bg-[#008069] text-white text-sm font-semibold cursor-pointer"
          >
            Unlock Account
          </button>
        </form>
      </div>
    );
  }

  const unreadTotal = Object.values(messenger.messagesByRoom)
    .flat()
    .filter(
      (m) => m.senderId !== messenger.account?.id && !m.readBy.includes(messenger.account?.id || '')
    ).length;

  const selectedRoom = selectedRoomId ? messenger.rooms[selectedRoomId] : undefined;
  const activeCallRoom = groupCall.activeRoomId
    ? messenger.rooms[groupCall.activeRoomId]
    : undefined;
  const currentUserRecord = messenger.users[messenger.account.id];
  const incomingCaller = messenger.incomingCall
    ? messenger.users[messenger.incomingCall.callerId]
    : undefined;
  const incomingRoom = messenger.incomingCall
    ? messenger.rooms[messenger.incomingCall.roomId]
    : undefined;

  const hasActiveRightPane = Boolean(selectedRoom || showMetaAiPane);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#F0F2F5] dark:bg-[#0B141A] text-slate-900 dark:text-slate-100 flex flex-col md:flex-row">
      <OfflineIndicator />
      {/* Desktop Left Navigation Rail */}
      <NavRail
        account={messenger.account}
        activeSection={navSection}
        onSelectSection={(sec) => {
          setNavSection(sec);
          if (sec === 'meta-ai') {
            setShowMetaAiPane(true);
            setSelectedRoomId(null);
          }
        }}
        unreadTotal={unreadTotal}
        statusCount={messenger.statuses.length}
        lockedCount={Object.keys(messenger.lockedChats).length}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenInstallGuide={() => setShowInstallGuide(true)}
      />

      {/* Middle Panel */}
      <div
        className={`w-full md:w-[340px] lg:w-[370px] shrink-0 h-full pb-14 md:pb-0 ${
          hasActiveRightPane ? 'hidden md:block' : 'block'
        }`}
      >
        {(navSection === 'chats' || navSection === 'locked' || navSection === 'meta-ai') && (
          <Sidebar
            account={messenger.account}
            connected={messenger.connected}
            users={messenger.users}
            onlineUserIds={messenger.onlineUserIds}
            rooms={roomList}
            messagesByRoom={messenger.messagesByRoom}
            typingByRoom={messenger.typingByRoom}
            activeCalls={messenger.activeCalls}
            lockedChats={messenger.lockedChats}
            showLockedOnly={navSection === 'locked'}
            selectedRoomId={selectedRoomId}
            onSelectRoom={handleSelectRoom}
            onOpenMetaAi={() => {
              setNavSection('meta-ai');
              setShowMetaAiPane(true);
              setSelectedRoomId(null);
            }}
            onOpenNewDm={() => setShowNewDm(true)}
            onOpenNewGroup={() => setShowNewGroup(true)}
            onJoinCall={(roomId, withVideo) => {
              setSelectedRoomId(roomId);
              setShowMetaAiPane(false);
              groupCall.joinCall(roomId, withVideo);
            }}
            onOpenInstallGuide={() => setShowInstallGuide(true)}
            liteMode={liteMode}
          />
        )}

        {navSection === 'status' && (
          <StatusView
            account={messenger.account}
            users={messenger.users}
            statuses={messenger.statuses}
            liteMode={liteMode}
            onCreateStatus={messenger.createStatus}
            onViewStatus={messenger.viewStatus}
            onReplyToStatus={(uid, text) => {
              messenger.createDm(uid);
              setNavSection('chats');
              void text;
            }}
          />
        )}

        {navSection === 'calls' && (
          <CallHistoryView
            account={messenger.account}
            rooms={messenger.rooms}
            users={messenger.users}
            callLogs={messenger.callLogs}
            activeCalls={messenger.activeCalls}
            onStartCall={(roomId, withVideo) => {
              setSelectedRoomId(roomId);
              groupCall.joinCall(roomId, withVideo);
            }}
          />
        )}

        {navSection === 'starred' && (
          <StarredMessagesView
            rooms={messenger.rooms}
            users={messenger.users}
            messagesByRoom={messenger.messagesByRoom}
            starredIds={messenger.starredIds}
            onJumpToRoom={(rid) => {
              handleSelectRoom(rid);
              setNavSection('chats');
            }}
            onUnstar={messenger.toggleStarMessage}
          />
        )}

        {navSection === 'devices' && (
          <LinkedDevicesPanel
            linkedDevices={currentUserRecord?.linkedDevices || []}
            linkCodeState={messenger.linkCodeState}
            onGenerateCode={messenger.createCompanionLinkCode}
            onUnlinkDevice={messenger.unlinkCompanionDevice}
          />
        )}
      </div>

      {/* Main Chat / Meta AI Viewport */}
      <main
        className={`flex-1 h-full min-w-0 flex ${
          hasActiveRightPane ? 'flex' : 'hidden md:flex'
        }`}
      >
        {showMetaAiPane ? (
          <div className="flex-1 min-w-0 h-full">
            <MetaAiChat
              messages={aiMessages}
              onSendPrompt={handleMetaAiSend}
              onClearHistory={() => setAiMessages([])}
              onBackMobile={() => {
                setShowMetaAiPane(false);
                setNavSection('chats');
              }}
              busy={aiBusy}
            />
          </div>
        ) : selectedRoom ? (
          <div className="flex-1 min-w-0 h-full">
            <ChatThread
              account={messenger.account}
              room={selectedRoom}
              users={messenger.users}
              onlineUserIds={messenger.onlineUserIds}
              messages={messenger.messagesByRoom[selectedRoom.id] || []}
              typingUserIds={messenger.typingByRoom[selectedRoom.id] || []}
              liveCallParticipants={messenger.activeCalls[selectedRoom.id] || []}
              starredIds={messenger.starredIds}
              liteMode={liteMode}
              wallpaper={wallpaper}
              onBackMobile={() => setSelectedRoomId(null)}
              onSendMessage={messenger.sendMessage}
              onEditMessage={messenger.editMessage}
              onDeleteMessage={(roomId, messageId) => {
                messenger.deleteMessage(roomId, messageId);
                deleteLocalMessages([messageId]).catch(() => {});
              }}
              onToggleReaction={messenger.toggleReaction}
              onToggleStar={messenger.toggleStarMessage}
              onPinMessage={messenger.pinMessage}
              onMarkRead={messenger.markMessagesRead}
              onTyping={messenger.sendTyping}
              onSetTimer={messenger.setDisappearingTimer}
              onStartCall={(roomId, withVideo) => groupCall.joinCall(roomId, withVideo)}
              onStartDmWithUser={(uid) => messenger.createDm(uid)}
              onOpenSecurity={() => setShowSecurityDrawer((s) => !s)}
              onInspectCiphertext={(msg) => setInspectedMessage(msg)}
              onOpenViewOnce={(msg) => setViewOnceMessage(msg)}
              onAskMetaAiInline={callMetaAi}
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#F0F2F5] dark:bg-[#222E35]">
            <div className="max-w-md space-y-5">
              <img
                src="/assets/aistudio/image_647ba41f.png"
                alt="Barta logo"
                referrerPolicy="no-referrer"
                className="w-20 h-20 mx-auto rounded-2xl object-cover shadow-md"
              />
              <div className="space-y-2">
                <h1 className="text-2xl font-bold tracking-tight">Barta for Web</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Send end-to-end encrypted messages, share 24-hour statuses, collaborate in 8-person video calls, or ask Meta AI.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewDm(true)}
                  className="h-10 px-4 rounded-xl bg-[#00A884] hover:bg-[#008069] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>New Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewGroup(true)}
                  className="h-10 px-4 rounded-xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Group / Broadcast</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNavSection('meta-ai');
                    setShowMetaAiPane(true);
                  }}
                  className="h-10 px-4 rounded-xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <MetaAiRingIcon className="w-4 h-4" />
                  <span>Meta AI</span>
                </button>
                {roomList.find((r) => r.type === 'self') && (
                  <button
                    type="button"
                    onClick={() => {
                      const self = roomList.find((r) => r.type === 'self');
                      if (self) handleSelectRoom(self.id);
                    }}
                    className="h-10 px-4 rounded-xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Bookmark className="w-4 h-4" />
                    <span>Notes</span>
                  </button>
                )}
                <PWAInstallButton onOpenGuide={() => setShowInstallGuide(true)} className="h-10 px-4" />
              </div>
              <div className="pt-4 flex items-center justify-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" /> ECDH P-256
                </span>
                <span className="inline-flex items-center gap-1">
                  <Timer className="w-3.5 h-3.5" /> Disappearing Timers
                </span>
                <span className="inline-flex items-center gap-1">
                  <Video className="w-3.5 h-3.5" /> 8-Person Calls
                </span>
              </div>
            </div>
          </div>
        )}

        {showSecurityDrawer && selectedRoom && !showMetaAiPane && (
          <SecurityDrawer
            account={messenger.account}
            room={selectedRoom}
            users={messenger.users}
            isChatLocked={Boolean(messenger.lockedChats[selectedRoom.id])}
            onLockChat={messenger.lockChat}
            onUnlockChatPermanent={messenger.unlockChatPermanent}
            onUpdateGroupSettings={messenger.updateGroupSettings}
            onToggleGroupAdmin={messenger.toggleGroupAdmin}
            onRemoveGroupMember={messenger.removeGroupMember}
            onClose={() => setShowSecurityDrawer(false)}
            onSetTimer={messenger.setDisappearingTimer}
          />
        )}
      </main>

      {/* Mobile Bottom Nav Bar (compact <= 15% cap, shown only on list screen) */}
      {!hasActiveRightPane && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center z-30">
          <button
            type="button"
            onClick={() => setNavSection('chats')}
            className={`flex flex-col items-center justify-center text-[10px] font-medium ${
              navSection === 'chats' ? 'text-[#00A884]' : 'text-slate-500'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span>Chats</span>
          </button>
          <button
            type="button"
            onClick={() => setNavSection('status')}
            className={`flex flex-col items-center justify-center text-[10px] font-medium ${
              navSection === 'status' ? 'text-[#00A884]' : 'text-slate-500'
            }`}
          >
            <CircleDashed className="w-5 h-5" />
            <span>Status</span>
          </button>
          <button
            type="button"
            onClick={() => setNavSection('calls')}
            className={`flex flex-col items-center justify-center text-[10px] font-medium ${
              navSection === 'calls' ? 'text-[#00A884]' : 'text-slate-500'
            }`}
          >
            <Phone className="w-5 h-5" />
            <span>Calls</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNavSection('meta-ai');
              setShowMetaAiPane(true);
            }}
            className={`flex flex-col items-center justify-center text-[10px] font-medium ${
              navSection === 'meta-ai' ? 'text-[#00A884]' : 'text-slate-500'
            }`}
          >
            <MetaAiRingIcon className="w-5 h-5" />
            <span>Meta AI</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="flex flex-col items-center justify-center text-[10px] font-medium text-slate-500"
          >
            <Settings className="w-5 h-5" />
            <span>Settings</span>
          </button>
        </nav>
      )}

      {/* Active WebRTC Group Video Call Overlay */}
      {activeCallRoom && (
        <GroupVideoCallStage
          account={messenger.account}
          room={activeCallRoom}
          users={messenger.users}
          localStream={groupCall.localStream}
          remoteStreams={groupCall.remoteStreams}
          participants={groupCall.participants}
          audioMuted={groupCall.audioMuted}
          videoMuted={groupCall.videoMuted}
          screenSharing={groupCall.screenSharing}
          handRaised={groupCall.handRaised}
          mediaWarning={groupCall.mediaWarning}
          speakingUsers={groupCall.speakingUsers}
          callStartedAt={groupCall.callStartedAt}
          onToggleAudio={groupCall.toggleAudio}
          onToggleVideo={groupCall.toggleVideo}
          onToggleScreenShare={groupCall.toggleScreenShare}
          onToggleHandRaise={groupCall.toggleHandRaise}
          onLeaveCall={groupCall.leaveCall}
        />
      )}

      {/* Incoming Call Banner */}
      {messenger.incomingCall && !groupCall.activeRoomId && (
        <div className="fixed top-4 right-4 z-50 w-80 bg-[#111B21] text-white border border-[#00A884]/50 rounded-2xl shadow-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#25D366]">
                Incoming encrypted {messenger.incomingCall.videoEnabled ? 'video' : 'voice'} call
              </div>
              <div className="text-sm font-semibold truncate">
                {incomingRoom?.name || incomingCaller?.displayName || 'Encrypted Room'}
              </div>
              <div className="text-xs text-slate-400 truncate">
                From {incomingCaller?.displayName || 'Participant'}
              </div>
            </div>
            <button
              type="button"
              onClick={messenger.dismissIncomingCall}
              className="w-7 h-7 rounded-lg hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const call = messenger.incomingCall!;
                messenger.dismissIncomingCall();
                setSelectedRoomId(call.roomId);
                setShowMetaAiPane(false);
                groupCall.joinCall(call.roomId, call.videoEnabled);
              }}
              className="flex-1 h-9 rounded-xl bg-[#00A884] hover:bg-[#008069] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {messenger.incomingCall.videoEnabled ? (
                <Video className="w-4 h-4" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
              <span>Join Call</span>
            </button>
            <button
              type="button"
              onClick={messenger.dismissIncomingCall}
              className="h-9 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-semibold flex items-center justify-center cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Chat Lock Passcode Prompt */}
      {pendingLockedRoomId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (chatLockPinInput === messenger.lockedChats[pendingLockedRoomId]) {
                const rid = pendingLockedRoomId;
                setPendingLockedRoomId(null);
                setShowMetaAiPane(false);
                setSelectedRoomId(rid);
                setShowSecurityDrawer(false);
              } else {
                setChatLockError('Incorrect 4-digit passcode.');
              }
            }}
            className="w-full max-w-xs bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4 text-center"
          >
            <div className="w-10 h-10 mx-auto rounded-full bg-[#00A884]/15 text-[#00A884] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Locked Chat</h3>
              <p className="text-xs text-slate-500 mt-0.5">Enter 4-digit passcode to open</p>
            </div>
            <input
              type="password"
              maxLength={4}
              autoFocus
              value={chatLockPinInput}
              onChange={(e) => setChatLockPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-center font-mono text-base tracking-[0.4em] focus:outline-none"
            />
            {chatLockError && <p className="text-xs text-red-600">{chatLockError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingLockedRoomId(null)}
                className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 h-9 rounded-xl bg-[#00A884] text-white text-xs font-semibold cursor-pointer"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}

      {messenger.toastError && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs flex items-center gap-3">
          <span>{messenger.toastError}</span>
          <button
            type="button"
            onClick={messenger.dismissToast}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {showNewDm && (
        <NewDmModal
          account={messenger.account}
          users={Object.values(messenger.users)}
          onlineUserIds={messenger.onlineUserIds}
          onStartDm={(uid) => messenger.createDm(uid)}
          onStartDmByHandle={(h) => messenger.createDmByHandle(h)}
          onJoinInvite={(code) => messenger.joinByInviteCode(code)}
          onClose={() => setShowNewDm(false)}
        />
      )}

      {showNewGroup && (
        <NewGroupModal
          account={messenger.account}
          users={Object.values(messenger.users)}
          onCreateGroup={messenger.createGroup}
          onClose={() => setShowNewGroup(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          account={messenger.account}
          savedAccounts={messenger.savedAccounts}
          liteMode={liteMode}
          darkMode={darkMode}
          wallpaper={wallpaper}
          notifications={notifications}
          onToggleLite={() => setLiteMode((l) => !l)}
          onToggleDark={() => setDarkMode((d) => !d)}
          onChangeWallpaper={setWallpaper}
          onChangeNotifications={setNotifications}
          onUpdateProfile={messenger.updateProfile}
          onSetTwoFactorPin={messenger.setTwoFactorPin}
          onSwitchAccount={messenger.switchAccount}
          onAddSecondAccount={messenger.registerAccount}
          onOpenInstallGuide={() => setShowInstallGuide(true)}
          onLogout={() => {
            clearLocalDb().catch(() => {});
            messenger.logout();
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showInstallGuide && <InstallGuideModal onClose={() => setShowInstallGuide(false)} />}

      {inspectedMessage && (
        <CipherInspectorModal
          message={inspectedMessage}
          onClose={() => setInspectedMessage(null)}
        />
      )}

      {viewOnceMessage && (
        <ViewOnceModal
          message={viewOnceMessage}
          onCloseAndBurn={() => {
            messenger.consumeViewOnce(viewOnceMessage.roomId, viewOnceMessage.id);
            setViewOnceMessage(null);
          }}
        />
      )}
    </div>
  );
}
