import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Hand,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
  ExternalLink,
} from 'lucide-react';
import type { CallParticipant, LocalAccount, Room, UserProfile } from '../types.ts';

interface VideoTileProps {
  stream: MediaStream | null;
  displayName: string;
  avatarColor: string;
  isLocal?: boolean;
  audioMuted: boolean;
  videoMuted: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  speaking: boolean;
}

const VideoTile: React.FC<VideoTileProps> = ({
  stream,
  displayName,
  avatarColor,
  isLocal,
  audioMuted,
  videoMuted,
  screenSharing,
  handRaised,
  speaking,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = stream || null;
  }, [stream]);

  const hasLiveVideo = Boolean(
    stream &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled) &&
      (!videoMuted || screenSharing)
  );

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-[#141D22] border transition-colors flex items-center justify-center min-h-[200px] ${
        speaking
          ? 'border-emerald-500 ring-2 ring-emerald-500/40'
          : 'border-slate-800'
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={Boolean(isLocal)}
        className={`w-full h-full object-cover ${
          isLocal && !screenSharing ? 'scale-x-[-1]' : ''
        } ${hasLiveVideo ? 'block' : 'hidden'}`}
      />

      {!hasLiveVideo && (
        <div className="flex flex-col items-center justify-center gap-3 p-6">
          <div
            className={`w-20 h-20 rounded-full flex items-center justify-center text-white text-xl font-semibold transition-transform ${
              speaking ? 'scale-105 ring-4 ring-emerald-500/40' : ''
            }`}
            style={{ backgroundColor: avatarColor }}
          >
            {displayName.slice(0, 2).toUpperCase()}
          </div>
          <span className="text-xs text-slate-400">
            {videoMuted ? 'Camera off' : 'Connecting media...'}
          </span>
        </div>
      )}

      {/* Subtle Bottom Scrim Overlay */}
      <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-white truncate">
            {displayName}
            {isLocal ? ' (You)' : ''}
          </span>
          {screenSharing && (
            <span className="text-[11px] text-emerald-300 font-medium shrink-0">
              · Sharing screen
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 text-white">
          {handRaised && (
            <span
              title="Hand raised"
              className="w-6 h-6 rounded-md bg-amber-500/90 text-slate-950 flex items-center justify-center"
            >
              <Hand className="w-3.5 h-3.5" />
            </span>
          )}
          {audioMuted && (
            <span
              title="Microphone muted"
              className="w-6 h-6 rounded-md bg-red-600/90 flex items-center justify-center"
            >
              <MicOff className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

interface GroupVideoCallStageProps {
  account: LocalAccount;
  room: Room;
  users: Record<string, UserProfile>;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  participants: CallParticipant[];
  audioMuted: boolean;
  videoMuted: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  mediaWarning: string | null;
  speakingUsers: Record<string, boolean>;
  callStartedAt: number | null;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onToggleHandRaise: () => void;
  onLeaveCall: () => void;
}

export const GroupVideoCallStage: React.FC<GroupVideoCallStageProps> = ({
  account,
  room,
  users,
  localStream,
  remoteStreams,
  participants,
  audioMuted,
  videoMuted,
  screenSharing,
  handRaised,
  mediaWarning,
  speakingUsers,
  callStartedAt,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onToggleHandRaise,
  onLeaveCall,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!callStartedAt) return;
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - callStartedAt) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [callStartedAt]);

  const remoteParticipants = participants.filter((p) => p.userId !== account.id);
  const totalCount = 1 + remoteParticipants.length;

  const gridClass =
    totalCount === 1
      ? 'grid-cols-1 max-w-3xl mx-auto'
      : totalCount === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : totalCount <= 4
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const copyCallLink = () => {
    const url = room.inviteCode
      ? `${window.location.origin}/?invite=${room.inviteCode}`
      : `${window.location.origin}/?dm=${account.handle}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  const openSecondSession = () => {
    const url = room.inviteCode
      ? `${window.location.origin}/?session=new&invite=${room.inviteCode}`
      : `${window.location.origin}/?session=new&dm=${account.handle}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const durationStr = `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, '0')}`;

  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 bg-[#111B21] text-white border border-slate-700 rounded-2xl shadow-xl px-4 py-3 flex items-center gap-4">
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate max-w-[160px]">{room.name}</div>
          <div className="text-[11px] text-emerald-400 font-mono tabular-nums">
            DTLS-SRTP · {durationStr} · {totalCount} in call
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label="Toggle microphone"
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
              audioMuted ? 'bg-red-600' : 'bg-slate-800 hover:bg-slate-700'
            }`}
          >
            {audioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Expand video call"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onLeaveCall}
            aria-label="End call"
            className="w-9 h-9 rounded-xl bg-red-600 hover:bg-red-700 flex items-center justify-center cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1114] text-white flex flex-col">
      {/* Top Call Bar */}
      <header className="h-16 px-4 sm:px-6 border-b border-slate-800/80 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate">{room.name}</h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums truncate">
              End-to-end encrypted WebRTC · {totalCount}{' '}
              {totalCount === 1 ? 'participant' : 'participants'} · {durationStr}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={copyCallLink}
            className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedInvite ? 'Copied' : 'Copy Invite'}</span>
          </button>
          <button
            type="button"
            onClick={openSecondSession}
            title="Open a separate identity tab to test group video calling locally"
            className="hidden sm:flex h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open 2nd Test Tab</span>
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Minimize to keep chatting"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {mediaWarning && (
        <div className="px-4 py-2 bg-amber-950/60 border-b border-amber-800/60 text-xs text-amber-200 text-center">
          {mediaWarning}
        </div>
      )}

      {/* Adaptive Video Grid */}
      <main className="flex-1 p-4 sm:p-6 overflow-y-auto flex items-center justify-center">
        <div className={`w-full h-full max-h-[78vh] grid gap-4 ${gridClass}`}>
          <VideoTile
            stream={localStream}
            displayName={account.displayName}
            avatarColor={account.avatarColor}
            isLocal
            audioMuted={audioMuted}
            videoMuted={videoMuted}
            screenSharing={screenSharing}
            handRaised={handRaised}
            speaking={Boolean(speakingUsers[account.id])}
          />

          {remoteParticipants.map((p) => {
            const u = users[p.userId];
            return (
              <VideoTile
                key={p.userId}
                stream={remoteStreams[p.userId] || null}
                displayName={u?.displayName || 'Participant'}
                avatarColor={u?.avatarColor || '#0284C7'}
                audioMuted={p.audioMuted}
                videoMuted={p.videoMuted}
                screenSharing={p.screenSharing}
                handRaised={p.handRaised}
                speaking={Boolean(speakingUsers[p.userId])}
              />
            );
          })}
        </div>
      </main>

      {/* Bottom Controls Dock */}
      <footer className="h-20 px-4 border-t border-slate-800/80 flex items-center justify-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleAudio}
          className={`h-12 px-4 rounded-xl flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            audioMuted
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
        >
          {audioMuted ? <MicOff className="w-4.5 h-4.5" /> : <Mic className="w-4.5 h-4.5" />}
          <span className="hidden sm:inline">{audioMuted ? 'Unmute' : 'Mute'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleVideo}
          className={`h-12 px-4 rounded-xl flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            videoMuted
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
        >
          {videoMuted ? <VideoOff className="w-4.5 h-4.5" /> : <Video className="w-4.5 h-4.5" />}
          <span className="hidden sm:inline">{videoMuted ? 'Camera Off' : 'Camera On'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleScreenShare}
          className={`h-12 px-4 rounded-xl flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            screenSharing
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
        >
          <MonitorUp className="w-4.5 h-4.5" />
          <span className="hidden sm:inline">{screenSharing ? 'Stop Share' : 'Share Screen'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleHandRaise}
          className={`h-12 px-4 rounded-xl flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            handRaised
              ? 'bg-amber-500 text-slate-950'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
        >
          <Hand className="w-4.5 h-4.5" />
          <span className="hidden sm:inline">{handRaised ? 'Lower Hand' : 'Raise Hand'}</span>
        </button>

        <button
          type="button"
          onClick={onLeaveCall}
          className="h-12 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
        >
          <PhoneOff className="w-4.5 h-4.5" />
          <span>Leave</span>
        </button>
      </footer>
    </div>
  );
};
