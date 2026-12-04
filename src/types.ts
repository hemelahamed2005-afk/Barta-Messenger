export type VisibilityLevel = 'everyone' | 'contacts' | 'nobody';

export interface PrivacySettings {
  lastSeen: VisibilityLevel;
  profilePhoto: VisibilityLevel;
  readReceipts: boolean;
}

export interface LinkedDevice {
  deviceId: string;
  label: string;
  linkedAt: number;
  lastActive: number;
}

export interface NotificationSettings {
  sounds: boolean;
  desktop: boolean;
  previews: boolean;
}

export type WallpaperId = 'doodle' | 'classic' | 'sage' | 'ocean' | 'midnight' | 'sunset';

export interface UserProfile {
  id: string;
  handle: string;
  displayName: string;
  publicKeyJwk: JsonWebKey;
  identityFingerprint: string;
  avatarColor: string;
  bio: string;
  privacy: PrivacySettings;
  linkedDevices: LinkedDevice[];
  createdAt: number;
  lastSeen: number;
}

export interface LocalAccount {
  id: string;
  handle: string;
  displayName: string;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  identityFingerprint: string;
  avatarColor: string;
  bio: string;
  twoFactorPin?: string;
  deviceId?: string;
  isCompanion?: boolean;
  privacy?: PrivacySettings;
}

export interface WrappedRoomKey {
  wrappedKeyB64: string;
  ivB64: string;
  senderPubKeyJwk: JsonWebKey;
}

export interface Room {
  id: string;
  type: 'dm' | 'group' | 'self' | 'broadcast';
  name: string;
  description: string;
  avatarColor: string;
  memberIds: string[];
  adminIds: string[];
  adminOnlyMessaging: boolean;
  pinnedMessageId: string | null;
  disappearingSeconds: number;
  wrappedKeys: Record<string, WrappedRoomKey>;
  inviteCode: string;
  createdAt: number;
}

export interface AttachmentPayload {
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  durationSec?: number;
}

export interface ContactCardPayload {
  userId: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarColor: string;
}

export interface LocationPayload {
  lat: number;
  lng: number;
  label: string;
  liveMinutes?: number;
  sharedAt: number;
}

export interface ReplyReference {
  messageId: string;
  senderName: string;
  snippet: string;
}

export interface DecryptedPayload {
  kind: 'text' | 'image' | 'video' | 'file' | 'voice' | 'sticker' | 'contact' | 'location';
  text: string;
  attachment?: AttachmentPayload;
  stickerId?: string;
  contact?: ContactCardPayload;
  location?: LocationPayload;
  replyTo?: ReplyReference;
}

export interface EncryptedMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderPubKeyJwk: JsonWebKey;
  ciphertextB64: string;
  ivB64: string;
  keyScheme: 'ecdh-dm' | 'room-aes' | 'self';
  createdAt: number;
  expiresAt: number | null;
  ttlSeconds: number | null;
  viewOnce: boolean;
  viewedBy: string[];
  reactions: Record<string, string[]>;
  editedAt: number | null;
  deletedForEveryone: boolean;
  readBy: string[];
}

export interface HydratedMessage extends EncryptedMessage {
  decrypted?: DecryptedPayload;
  decryptError?: string;
}

export interface StatusUpdate {
  id: string;
  userId: string;
  kind: 'text' | 'image' | 'video';
  text: string;
  bgColor: string;
  mediaUrl?: string;
  createdAt: number;
  expiresAt: number;
  viewedBy: string[];
}

export interface CallLog {
  id: string;
  roomId: string;
  callerId: string;
  videoEnabled: boolean;
  participantIds: string[];
  startedAt: number;
  endedAt: number | null;
}

export interface CallParticipant {
  userId: string;
  audioMuted: boolean;
  videoMuted: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  joinedAt: number;
}

export interface IncomingCallAlert {
  roomId: string;
  callerId: string;
  videoEnabled: boolean;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  error?: boolean;
}
