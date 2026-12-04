import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallParticipant } from '../types.ts';

interface UseGroupCallProps {
  myUserId: string | null;
  sendWs: (payload: Record<string, unknown>) => boolean;
  addSignalListener: (fn: (msg: Record<string, unknown>) => void) => () => void;
}

export interface RemotePeerStream {
  userId: string;
  stream: MediaStream;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function useGroupCall({ myUserId, sendWs, addSignalListener }: UseGroupCallProps) {
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [speakingUsers, setSpeakingUsers] = useState<Record<string, boolean>>({});
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const activeRoomRef = useRef<string | null>(null);

  activeRoomRef.current = activeRoomId;

  const closePeer = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peersRef.current.delete(peerId);
    }
    pendingIceRef.current.delete(peerId);
    setRemoteStreams((prev) => {
      if (!prev[peerId]) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const ensurePeerConnection = useCallback(
    (roomId: string, targetUserId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(targetUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);

      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'call:signal',
            roomId,
            targetUserId,
            signal: { kind: 'ice', candidate: event.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteStream) {
          setRemoteStreams((prev) => ({ ...prev, [targetUserId]: remoteStream }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(targetUserId);
        }
      };

      peersRef.current.set(targetUserId, pc);
      return pc;
    },
    [closePeer, sendWs]
  );

  const createAndSendOffer = useCallback(
    async (roomId: string, targetUserId: string) => {
      const pc = ensurePeerConnection(roomId, targetUserId);
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'call:signal',
          roomId,
          targetUserId,
          signal: { kind: 'offer', sdp: pc.localDescription },
        });
      } catch (err) {
        console.error('Offer creation failed:', err);
      }
    },
    [ensurePeerConnection, sendWs]
  );

  const leaveCall = useCallback(() => {
    const roomId = activeRoomRef.current;
    if (roomId) {
      sendWs({ type: 'call:leave', roomId });
    }
    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeer(peerId);
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) track.stop();
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      for (const track of screenStreamRef.current.getTracks()) track.stop();
      screenStreamRef.current = null;
    }
    cameraTrackRef.current = null;
    setLocalStream(null);
    setRemoteStreams({});
    setParticipants([]);
    setActiveRoomId(null);
    setScreenSharing(false);
    setHandRaised(false);
    setMediaWarning(null);
    setCallStartedAt(null);
  }, [closePeer, sendWs]);

  const joinCall = useCallback(
    async (roomId: string, withVideo: boolean) => {
      if (activeRoomRef.current && activeRoomRef.current !== roomId) {
        leaveCall();
      }

      setMediaWarning(null);
      let stream: MediaStream | null = null;
      let actualVideoMuted = !withVideo;
      let actualAudioMuted = false;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: withVideo ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
        });
      } catch {
        // Fallback to audio-only if camera missing or denied
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          actualVideoMuted = true;
          if (withVideo) {
            setMediaWarning('Camera unavailable — joined with audio only.');
          }
        } catch {
          actualAudioMuted = true;
          actualVideoMuted = true;
          setMediaWarning('Microphone & camera blocked — joined in listen-only mode.');
        }
      }

      localStreamRef.current = stream;
      cameraTrackRef.current = stream?.getVideoTracks()[0] || null;
      setLocalStream(stream);
      setAudioMuted(actualAudioMuted);
      setVideoMuted(actualVideoMuted);
      setActiveRoomId(roomId);
      setCallStartedAt(Date.now());

      sendWs({
        type: 'call:join',
        roomId,
        audioMuted: actualAudioMuted,
        videoMuted: actualVideoMuted,
      });
    },
    [leaveCall, sendWs]
  );

  // Signaling listener
  useEffect(() => {
    return addSignalListener(async (msg) => {
      const roomId = String(msg.roomId || '');
      if (!activeRoomRef.current || roomId !== activeRoomRef.current) return;
      const type = String(msg.type || '');

      if (type === 'call:participants') {
        const list = (msg.participants as CallParticipant[]) || [];
        setParticipants(list);
        for (const p of list) {
          if (p.userId !== myUserId) {
            // Existing peers get offers from the newcomer
            await createAndSendOffer(roomId, p.userId);
          }
        }
      }

      if (type === 'call:peer-joined') {
        const list = (msg.participants as CallParticipant[]) || [];
        setParticipants(list);
      }

      if (type === 'call:peer-left') {
        const leftId = String(msg.userId || '');
        const list = (msg.participants as CallParticipant[]) || [];
        setParticipants(list);
        closePeer(leftId);
      }

      if (type === 'call:media-state') {
        const list = (msg.participants as CallParticipant[]) || [];
        setParticipants(list);
      }

      if (type === 'call:signal') {
        const fromUserId = String(msg.fromUserId || '');
        const signal = msg.signal as {
          kind: 'offer' | 'answer' | 'ice';
          sdp?: RTCSessionDescriptionInit;
          candidate?: RTCIceCandidateInit;
        };
        if (!signal) return;

        const pc = ensurePeerConnection(roomId, fromUserId);

        if (signal.kind === 'offer' && signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          const pending = pendingIceRef.current.get(fromUserId) || [];
          for (const cand of pending) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingIceRef.current.delete(fromUserId);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWs({
            type: 'call:signal',
            roomId,
            targetUserId: fromUserId,
            signal: { kind: 'answer', sdp: pc.localDescription },
          });
        } else if (signal.kind === 'answer' && signal.sdp) {
          if (pc.signalingState !== 'stable') {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            const pending = pendingIceRef.current.get(fromUserId) || [];
            for (const cand of pending) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            pendingIceRef.current.delete(fromUserId);
          }
        } else if (signal.kind === 'ice' && signal.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
          } else {
            const list = pendingIceRef.current.get(fromUserId) || [];
            list.push(signal.candidate);
            pendingIceRef.current.set(fromUserId, list);
          }
        }
      }
    });
  }, [addSignalListener, closePeer, createAndSendOffer, ensurePeerConnection, myUserId, sendWs]);

  // Active speaker audio analyzer across local + remote streams
  useEffect(() => {
    if (!activeRoomId) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const analyzers: Array<{ userId: string; analyser: AnalyserNode; source: MediaStreamAudioSourceNode }> = [];

    const attachStream = (userId: string, stream: MediaStream) => {
      if (stream.getAudioTracks().length === 0) return;
      try {
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyzers.push({ userId, analyser, source });
      } catch {
        // Ignore if stream cannot be analyzed
      }
    };

    if (myUserId && localStream && !audioMuted) {
      attachStream(myUserId, localStream);
    }
    for (const [uid, stream] of Object.entries(remoteStreams)) {
      attachStream(uid, stream);
    }

    const buf = new Uint8Array(128);
    const interval = setInterval(() => {
      const next: Record<string, boolean> = {};
      for (const item of analyzers) {
        item.analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        const avg = sum / buf.length;
        next[item.userId] = avg > 16;
      }
      setSpeakingUsers(next);
    }, 180);

    return () => {
      clearInterval(interval);
      for (const a of analyzers) {
        try {
          a.source.disconnect();
        } catch {
          // ignore
        }
      }
      ctx.close().catch(() => {});
    };
  }, [activeRoomId, audioMuted, localStream, myUserId, remoteStreams]);

  const toggleAudio = useCallback(() => {
    if (!activeRoomRef.current) return;
    const stream = localStreamRef.current;
    const nextMuted = !audioMuted;
    if (stream) {
      for (const track of stream.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }
    setAudioMuted(nextMuted);
    sendWs({ type: 'call:media-state', roomId: activeRoomRef.current, audioMuted: nextMuted });
  }, [audioMuted, sendWs]);

  const toggleVideo = useCallback(async () => {
    if (!activeRoomRef.current) return;
    const roomId = activeRoomRef.current;
    const stream = localStreamRef.current;
    const nextMuted = !videoMuted;

    if (!nextMuted && (!stream || stream.getVideoTracks().length === 0)) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        const newTrack = camStream.getVideoTracks()[0];
        cameraTrackRef.current = newTrack;
        const targetStream = stream || new MediaStream();
        targetStream.addTrack(newTrack);
        localStreamRef.current = targetStream;
        setLocalStream(new MediaStream(targetStream.getTracks()));

        for (const pc of peersRef.current.values()) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) await sender.replaceTrack(newTrack);
          else pc.addTrack(newTrack, targetStream);
        }
        // Re-offer so peers receive new video track
        for (const peerId of peersRef.current.keys()) {
          await createAndSendOffer(roomId, peerId);
        }
      } catch {
        setMediaWarning('Unable to access camera device.');
        return;
      }
    } else if (stream) {
      for (const track of stream.getVideoTracks()) {
        track.enabled = !nextMuted;
      }
    }

    setVideoMuted(nextMuted);
    sendWs({ type: 'call:media-state', roomId, videoMuted: nextMuted });
  }, [createAndSendOffer, sendWs, videoMuted]);

  const toggleScreenShare = useCallback(async () => {
    if (!activeRoomRef.current) return;
    const roomId = activeRoomRef.current;

    if (screenSharing) {
      if (screenStreamRef.current) {
        for (const t of screenStreamRef.current.getTracks()) t.stop();
        screenStreamRef.current = null;
      }
      const camTrack = cameraTrackRef.current;
      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender && camTrack) await sender.replaceTrack(camTrack);
      }
      if (localStreamRef.current && camTrack) {
        const audioTracks = localStreamRef.current.getAudioTracks();
        const restored = new MediaStream([...audioTracks, camTrack]);
        localStreamRef.current = restored;
        setLocalStream(restored);
      }
      setScreenSharing(false);
      sendWs({ type: 'call:media-state', roomId, screenSharing: false });
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      screenStreamRef.current = displayStream;

      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(screenTrack);
        else pc.addTrack(screenTrack, displayStream);
      }

      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const combined = new MediaStream([...audioTracks, screenTrack]);
      localStreamRef.current = combined;
      setLocalStream(combined);
      setScreenSharing(true);
      sendWs({ type: 'call:media-state', roomId, screenSharing: true, videoMuted: false });

      screenTrack.onended = () => {
        setScreenSharing(false);
        const camTrack = cameraTrackRef.current;
        if (camTrack && localStreamRef.current) {
          const rest = new MediaStream([...localStreamRef.current.getAudioTracks(), camTrack]);
          localStreamRef.current = rest;
          setLocalStream(rest);
          for (const pc of peersRef.current.values()) {
            const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
            if (sender) sender.replaceTrack(camTrack).catch(() => {});
          }
        }
        if (activeRoomRef.current) {
          sendWs({ type: 'call:media-state', roomId: activeRoomRef.current, screenSharing: false });
        }
      };
    } catch {
      // User cancelled screen picker
    }
  }, [screenSharing, sendWs]);

  const toggleHandRaise = useCallback(() => {
    if (!activeRoomRef.current) return;
    const next = !handRaised;
    setHandRaised(next);
    sendWs({ type: 'call:media-state', roomId: activeRoomRef.current, handRaised: next });
  }, [handRaised, sendWs]);

  useEffect(() => {
    return () => {
      if (activeRoomRef.current) {
        sendWs({ type: 'call:leave', roomId: activeRoomRef.current });
      }
      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getTracks()) t.stop();
      }
    };
  }, [sendWs]);

  return {
    activeRoomId,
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
    joinCall,
    leaveCall,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    toggleHandRaise,
  };
}
